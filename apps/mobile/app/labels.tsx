import { ArrowLeft, Printer } from 'lucide-react-native'
import { binLink } from '@web/lib/bindex/links'
import React from 'react'
import { SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { router } from 'expo-router'
import Svg, { Path, Rect } from 'react-native-svg'
import { formatCode } from '@web/lib/bindex/codes'
import { qrSvgPath } from '@web/lib/bindex/qr'
import { useInventory } from '@/lib/InventoryContext'
import { printContainerLabels } from '@/lib/printLabels'
import { useTheme } from '@/theme/ThemeProvider'

export default function Labels() {
  const { data } = useInventory()
  const { colors } = useTheme()

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <View style={{ flex: 1, padding: 20 }}>
        <TouchableOpacity onPress={() => router.back()}>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <ArrowLeft size={18} color={colors.accent} accessible={false} />
            <Text style={{ color: colors.accent }}>Back</Text>
          </View>
        </TouchableOpacity>
        <Text style={{ fontSize: 27, fontWeight: '700', color: colors.ink, marginVertical: 18 }}>
          Print labels
        </Text>
        <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
          {data.containers.map((b) => {
            const code = formatCode(b.code)
            const { viewBoxSize, path } = qrSvgPath(binLink(code), 4)
            const location = b.zoneLabel ? `${b.room} · ${b.zoneLabel}` : b.room
            return (
              <View
                key={b.id}
                style={{
                  padding: 16,
                  backgroundColor: 'white',
                  borderColor: '#b6beb8',
                  marginBottom: 10,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  flexDirection: 'row',
                  gap: 14,
                  alignItems: 'center',
                }}
              >
                <Svg width={72} height={72} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
                  <Rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
                  <Path d={path} fill="#17251e" />
                </Svg>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: 'monospace', color: '#17251e' }}>{code}</Text>
                  <Text style={{ fontWeight: '700', color: '#17251e', marginVertical: 2 }}>
                    {b.name}
                  </Text>
                  <Text style={{ color: '#56645f' }}>{location}</Text>
                </View>
              </View>
            )
          })}
        </ScrollView>
        <TouchableOpacity
          onPress={() => void printContainerLabels(data.containers)}
          style={{ padding: 15, backgroundColor: colors.accent, borderRadius: 9, marginTop: 12 }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          >
            <Printer size={18} color={colors.accentForeground} accessible={false} />
            <Text
              style={{ color: colors.accentForeground, textAlign: 'center', fontWeight: '700' }}
            >
              Print label sheet
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  )
}
