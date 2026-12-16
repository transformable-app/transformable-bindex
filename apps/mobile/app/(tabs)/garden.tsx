import React, { useState } from 'react'
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router } from 'expo-router'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'

export default function GardenBedsScreen() {
  const { colors } = useTheme()
  const { beds, plantings, plantsCatalog } = useGarden()
  const [selectedSlot, setSelectedSlot] = useState(0)

  const activeBed = beds[0]
  const totalSlots = (activeBed?.cols ?? 4) * (activeBed?.rows ?? 3)
  const slots = Array.from({ length: totalSlots }, (_, idx) => {
    const match = plantings.find((p) => p.gridIndex === idx) ?? plantings[idx]
    const plant = match ? plantsCatalog.find((c) => c.slug === match.plantSlug) : undefined
    return { idx, planting: match, plant }
  })

  const selected = slots[selectedSlot] ?? slots[0]

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <View>
            <Text style={[styles.kicker, { color: colors.dim, fontFamily: fonts.body }]}>
              {activeBed?.widthFt ?? 4} FT × {activeBed?.lengthFt ?? 8} FT BED
            </Text>
            <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
              {activeBed?.name ?? 'Kitchen bed'}
            </Text>
          </View>
          {activeBed && (
            <TouchableOpacity
              onPress={() => router.push(`/bed/${activeBed.id}/edit`)}
              style={[styles.editBtn, { backgroundColor: '#173f30' }]}
            >
              <Text style={styles.editBtnText}>Edit layout</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <View style={styles.grid}>
            {slots.map((slot) => {
              const isSelected = slot.idx === selectedSlot
              return (
                <TouchableOpacity
                  key={slot.idx}
                  onPress={() => setSelectedSlot(slot.idx)}
                  style={[
                    styles.cell,
                    {
                      backgroundColor: isSelected ? colors.hero : colors.tile,
                      borderColor: isSelected ? colors.ink : 'transparent',
                    },
                  ]}
                >
                  <Text style={styles.cellEmoji}>{slot.plant?.icon || slot.planting?.plantIcon || '🌱'}</Text>
                </TouchableOpacity>
              )
            })}
          </View>

          {selected?.plant && (
            <TouchableOpacity
              onPress={() => router.push(`/plant/${selected.plant!.slug}`)}
              style={[styles.tipBanner, { backgroundColor: colors.hero }]}
            >
              <Text style={styles.tipTitle}>{selected.plant.name}</Text>
              <Text style={styles.tipBody}>
                {selected.plant.careTip || selected.plant.summary} · Tap for full guide →
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontSize: 32, letterSpacing: -1 },
  editBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 40 },
  editBtnText: { color: '#faf7e9', fontWeight: '700', fontSize: 13 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: {
    width: '23%',
    height: 68,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellEmoji: { fontSize: 28 },
  tipBanner: { borderRadius: 16, padding: 16, gap: 4 },
  tipTitle: { fontSize: 18, fontWeight: '700', color: '#16392b' },
  tipBody: { fontSize: 14, color: '#16392b', lineHeight: 20 },
})
