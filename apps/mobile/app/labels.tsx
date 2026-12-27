import { formatCode } from '@web/lib/bindex/codes'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Printer, Share2 } from 'lucide-react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { airPrintPresets, type LabelBin } from '@web/lib/bindex/labels'
import { useLabelDesigner } from '@web/lib/bindex/useLabelDesigner'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  SafeAreaView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Svg, { SvgXml } from 'react-native-svg'
import { binIcon } from '@/lib/binIcon'
import { useInventory } from '@/lib/InventoryContext'
import { useSession } from '@/auth/AuthProvider'
import { pngPixelSize, printLabelJob, sharePngPages, sharePdf } from '@/lib/printLabels'
import { useTheme } from '@/theme/ThemeProvider'

// SvgXml treats XML entities as literal text. Decode only generated text nodes inside CDATA.
function nativeSvg(xml: string) {
  return xml.replace(/(<text [^>]*>)([^<]*)<\/text>/g, (_, tag: string, value: string) => {
    const text = value
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/]]>/g, ']]]]><![CDATA[>')
    return tag + '<![CDATA[' + text + ']]></text>'
  })
}

function RasterPage({
  xml,
  width,
  height,
  onData,
}: {
  xml: string
  width: number
  height: number
  onData: (base64: string) => void
}) {
  const ref = useRef<Svg>(null)
  useEffect(() => {
    const timer = setTimeout(() => {
      ref.current?.toDataURL((data) => onData(data), { width, height, format: 'png' })
    }, 40)
    return () => clearTimeout(timer)
  }, [height, onData, width, xml])
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: -10000 }}>
      <Svg ref={ref} width={width} height={height}>
        <SvgXml xml={nativeSvg(xml)} width={width} height={height} />
      </Svg>
    </View>
  )
}

export default function Labels() {
  const { data } = useInventory()
  const { session } = useSession()
  const { colors } = useTheme()
  const { code } = useLocalSearchParams<{ code?: string }>()
  const bins = useMemo<LabelBin[]>(
    () =>
      data.containers.map((bin) => ({
        code: bin.code,
        codePrefix: session?.codePrefix ?? 'BX',
        name: bin.name,
        room: bin.room,
        zoneLabel: bin.zoneLabel || undefined,
        icon: binIcon(bin),
        createdAt: bin.createdAt,
        color: bin.colorHex,
        items: bin.items.map((item) => item.name),
      })),
    [data.containers, session?.codePrefix],
  )
  const designer = useLabelDesigner(bins, typeof code === 'string' ? code : undefined, AsyncStorage)
  const { patch, controls, selection, profiles, save, load, remove, job, error, ready } = designer
  const [profileName, setProfileName] = useState('')
  const [page, setPage] = useState(0)
  const [image, setImage] = useState<{ xml: string; width: number; height: number } | null>(null)
  const [label, setLabel] = useState(0)
  const [labelPreviewWidth, setLabelPreviewWidth] = useState(0)
  const currentLabel = job?.labels.length ? Math.min(label, job.labels.length - 1) : 0
  const selectedCount = Object.values(selection.copies).reduce((sum, n) => sum + n, 0)
  const onRasterized = useCallback((base64: string) => {
    setImage(null)
    void sharePngPages([base64])
  }, [])
  useEffect(() => {
    setPage(0)
    setLabel(0)
  }, [designer.settings.count, job?.pages.length, job?.labels.length])
  function exportImage(single: boolean) {
    if (!job || image) return
    setImage({
      xml: single ? job.labels[currentLabel] : job.pages[page],
      width: pngPixelSize(single ? job.labelWidth : job.width, job.dpi),
      height: pngPixelSize(single ? job.labelHeight : job.height, job.dpi),
    })
  }

  const textColor = colors.ink
  const muted = colors.dim
  const outline = colors.rule
  const card = { backgroundColor: colors.surface, borderColor: outline }
  const button = (label: string, onPress: () => void, active = false) => (
    <TouchableOpacity
      key={label}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        borderRadius: 9,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: active ? colors.accent : outline,
        backgroundColor: active ? colors.accent : 'transparent',
      }}
    >
      <Text style={{ color: active ? colors.accentForeground : textColor, fontWeight: '600' }}>
        {label}
      </Text>
    </TouchableOpacity>
  )

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 18,
          paddingTop: 10,
          gap: 12,
        }}
      >
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Go back">
          <ArrowLeft size={20} color={colors.accent} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ color: textColor, fontWeight: '800', fontSize: 23 }}>Label designer</Text>
          <Text style={{ color: muted, marginTop: 2 }}>{selectedCount} labels selected</Text>
        </View>
        {ready ? null : <ActivityIndicator color={colors.accent} />}
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 34, gap: 16 }}>
        <View style={[card, { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 }]}>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>Preview</Text>
            <Text style={{ color: muted }}>
              {job ? `${job.width} × ${job.height} mm · ${job.dpi} DPI` : 'Preparing'}
            </Text>
          </View>
          <View
            style={{
              minHeight: 190,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#f2f0e9',
              borderRadius: 10,
              overflow: 'hidden',
              padding: 12,
            }}
          >
            {job?.pages.length ? (
              <SvgXml xml={nativeSvg(job.pages[page] ?? job.pages[0])} width="100%" height={190} />
            ) : (
              <Text style={{ color: muted }}>Select a container to preview labels.</Text>
            )}
          </View>
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <TouchableOpacity
              disabled={page <= 0}
              onPress={() => setPage((n) => n - 1)}
              style={{ padding: 8, opacity: page <= 0 ? 0.35 : 1 }}
            >
              <ChevronLeft color={textColor} />
            </TouchableOpacity>
            <Text style={{ color: muted }}>
              {job?.pages.length ? `Sheet ${page + 1} of ${job.pages.length}` : 'No sheets'}
            </Text>
            <TouchableOpacity
              disabled={page >= (job?.pages.length ?? 1) - 1}
              onPress={() => setPage((n) => n + 1)}
              style={{ padding: 8, opacity: page >= (job?.pages.length ?? 1) - 1 ? 0.35 : 1 }}
            >
              <ChevronRight color={textColor} />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              onPress={() => job && void printLabelJob(job)}
              style={{
                flex: 1,
                padding: 13,
                borderRadius: 9,
                backgroundColor: colors.accent,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Printer size={17} color={colors.accentForeground} />
              <Text style={{ color: colors.accentForeground, fontWeight: '700' }}>
                {Platform.OS === 'ios' ? 'AirPrint' : 'Print'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => exportImage(false)}
              style={{
                padding: 13,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: outline,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
              }}
            >
              <Share2 size={17} color={textColor} />
              <Text style={{ color: textColor, fontWeight: '700' }}>Sheet PNG</Text>
            </TouchableOpacity>
          </View>
          {job && (
            <>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {button('Share PDF', () => void sharePdf(job))}
                {button('Label PNG', () => exportImage(true))}
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                {button('‹', () => setLabel(Math.max(0, label - 1)))}
                <View
                  onLayout={(event) => {
                    const width = event.nativeEvent.layout.width
                    setLabelPreviewWidth((current) => (current === width ? current : width))
                  }}
                  style={{ flex: 1, alignItems: 'center' }}
                >
                  {(() => {
                    const aspect = job.labelHeight / job.labelWidth
                    const scale = Math.min(
                      labelPreviewWidth / job.labelWidth,
                      160 / job.labelHeight,
                    )
                    const width = job.labelWidth * scale
                    const height = job.labelHeight * scale
                    return (
                      <SvgXml
                        key={`${job.labelWidth}x${job.labelHeight}:${width}x${height}:${designer.settings.count}`}
                        xml={nativeSvg(job.labels[currentLabel] ?? job.labels[0])}
                        width={width || labelPreviewWidth}
                        height={height || labelPreviewWidth * aspect}
                        preserveAspectRatio="xMidYMid meet"
                      />
                    )
                  })()}
                  <Text style={{ color: muted }}>
                    Label {currentLabel + 1} of {job.labels.length}
                  </Text>
                </View>
                {button('›', () => setLabel(Math.min(job.labels.length - 1, label + 1)))}
              </View>
              <Text style={{ color: muted }}>Match paper size and print at 100% scale.</Text>
            </>
          )}
          {error ? <Text style={{ color: textColor }}>{error}</Text> : null}
        </View>

        <View style={[card, { borderWidth: 1, borderRadius: 14, padding: 14, gap: 11 }]}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>Containers</Text>
          <TextInput
            value={selection.search}
            onChangeText={selection.setSearch}
            placeholder="Search containers"
            placeholderTextColor={muted}
            style={{
              borderWidth: 1,
              borderColor: outline,
              borderRadius: 8,
              padding: 10,
              color: textColor,
            }}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {button('Every room', () => selection.setRoom(''))}
            {selection.rooms.map((room) =>
              button(room, () => selection.setRoom(room), selection.room === room),
            )}
          </ScrollView>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {button('All', () => selection.select('all'))}
            {button('None', () => selection.select('none'))}
            {button('Recent', () => selection.select('recent'))}
            {button('Visible', () => selection.select('visible'))}
          </ScrollView>
          {selection.visible.map((bin) => {
            const count = selection.copies[bin.code] ?? 0
            return (
              <View
                key={bin.code}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 9,
                  borderTopWidth: 1,
                  borderTopColor: outline,
                  gap: 10,
                }}
              >
                <TouchableOpacity
                  onPress={() =>
                    selection.setCopies(bin.code, count ? 0 : designer.settings.quantity)
                  }
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 7,
                    borderWidth: 1,
                    borderColor: count ? colors.accent : outline,
                    backgroundColor: count ? colors.accent : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {count ? <Check size={16} color={colors.accentForeground} /> : null}
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: textColor, fontWeight: '700' }}>
                    {bin.name}
                  </Text>
                  <Text numberOfLines={1} style={{ color: muted, fontSize: 12 }}>
                    {bin.room}
                    {bin.zoneLabel ? ` · ${bin.zoneLabel}` : ''} ·{' '}
                    {formatCode(bin.code, bin.codePrefix)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => selection.setCopies(bin.code, Math.max(0, count - 1))}
                  style={{ padding: 8 }}
                >
                  <Text style={{ color: textColor, fontSize: 18 }}>−</Text>
                </TouchableOpacity>
                <Text style={{ color: textColor, minWidth: 18, textAlign: 'center' }}>{count}</Text>
                <TouchableOpacity
                  onPress={() => selection.setCopies(bin.code, count + 1)}
                  style={{ padding: 8 }}
                >
                  <Text style={{ color: textColor, fontSize: 18 }}>+</Text>
                </TouchableOpacity>
              </View>
            )
          })}
        </View>

        <View style={[card, { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 }]}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>
            Design and calibration
          </Text>
          {Platform.OS === 'ios' ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: textColor, fontWeight: '600' }}>AirPrint stock</Text>
              <Text style={{ color: muted }}>
                Choose the matching stock, then select your actual printer on the same Wi-Fi in the
                iOS print sheet.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {airPrintPresets.map(({ name, paper, size }) =>
                  button(`${name} · ${size}`, () => patch('paper', paper)),
                )}
              </View>
            </View>
          ) : null}
          {controls.map((control) => (
            <View key={control.key} style={{ gap: 7 }}>
              <Text style={{ color: textColor, fontWeight: '600' }}>{control.label}</Text>
              {control.options ? (
                <ScrollView
                  horizontal
                  contentContainerStyle={{ gap: 8 }}
                  showsHorizontalScrollIndicator={false}
                >
                  {control.options.map((option) =>
                    button(
                      option.label,
                      () => patch(control.key, option.value),
                      String(control.value) === option.value,
                    ),
                  )}
                </ScrollView>
              ) : typeof control.value === 'boolean' ? (
                <Switch
                  value={control.value}
                  onValueChange={(value) => patch(control.key, value)}
                  trackColor={{ true: colors.accent }}
                />
              ) : typeof control.value === 'number' ? (
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <TouchableOpacity
                    onPress={() =>
                      patch(
                        control.key,
                        Math.max(
                          control.min ?? 0,
                          Number(
                            (
                              Number(control.value) - (['x', 'y'].includes(control.key) ? 0.1 : 1)
                            ).toFixed(1),
                          ),
                        ),
                      )
                    }
                  >
                    <Text style={{ color: colors.accent, fontSize: 20 }}>−</Text>
                  </TouchableOpacity>
                  <TextInput
                    key={String(control.value)}
                    accessibilityLabel={control.label}
                    defaultValue={String(control.value)}
                    keyboardType={
                      ['x', 'y'].includes(control.key) ? 'numbers-and-punctuation' : 'decimal-pad'
                    }
                    onEndEditing={({ nativeEvent: { text } }) => {
                      const value = Number(text.replace(',', '.'))
                      if (Number.isFinite(value) && text.trim()) {
                        const decimal = ['x', 'y', 'width', 'height'].includes(control.key)
                        patch(
                          control.key,
                          Math.min(
                            control.max ?? 400,
                            Math.max(
                              control.min ?? 0,
                              decimal ? Number(value.toFixed(1)) : Math.round(value),
                            ),
                          ),
                        )
                      }
                    }}
                    style={{
                      color: textColor,
                      borderWidth: 1,
                      borderColor: outline,
                      borderRadius: 6,
                      padding: 8,
                      minWidth: 72,
                      textAlign: 'center',
                    }}
                  />
                  <TouchableOpacity
                    onPress={() =>
                      patch(
                        control.key,
                        Math.min(
                          control.max ?? 1000,
                          Number(
                            (
                              Number(control.value) + (['x', 'y'].includes(control.key) ? 0.1 : 1)
                            ).toFixed(1),
                          ),
                        ),
                      )
                    }
                  >
                    <Text style={{ color: colors.accent, fontSize: 20 }}>+</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TextInput
                  value={String(control.value)}
                  onChangeText={(value) => patch(control.key, value)}
                  style={{
                    borderWidth: 1,
                    borderColor: outline,
                    borderRadius: 8,
                    padding: 10,
                    color: textColor,
                  }}
                />
              )}
            </View>
          ))}
          {job ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {button(
                'Print calibration',
                () => void printLabelJob({ ...job, pages: [job.calibration] }),
              )}
              {button('Print test page', () => void printLabelJob({ ...job, pages: [job.test] }))}
            </View>
          ) : null}
          {error ? <Text style={{ color: '#b34032' }}>{String(error)}</Text> : null}
        </View>

        <View style={[card, { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 }]}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: textColor }}>Saved profiles</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={profileName}
              onChangeText={setProfileName}
              placeholder="Profile name"
              placeholderTextColor={muted}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: outline,
                borderRadius: 8,
                paddingHorizontal: 10,
                color: textColor,
              }}
            />
            {button(
              'Save',
              () => {
                if (job && profileName.trim()) {
                  save(profileName.trim())
                  setProfileName('')
                }
              },
              true,
            )}
          </View>
          {profiles.map((name) => (
            <View
              key={name}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderTopWidth: 1,
                borderTopColor: outline,
                paddingTop: 9,
              }}
            >
              <Text numberOfLines={1} style={{ flex: 1, color: textColor }}>
                {name}
              </Text>
              {button('Load', () => load(name))}
              {button('Delete', () => remove(name))}
            </View>
          ))}
        </View>
      </ScrollView>
      {image && <RasterPage {...image} onData={onRasterized} />}
    </SafeAreaView>
  )
}
