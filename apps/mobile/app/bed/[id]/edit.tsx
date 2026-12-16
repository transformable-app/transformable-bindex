import React, { useMemo, useState } from 'react'
import { Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'
import { checkBedCompanions } from '@web/lib/trellis/calendar'
import { PLANTS_SEED } from '@web/lib/trellis/plantCatalog'

export default function BedLayoutEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { colors } = useTheme()
  const { beds, plantings, plantsCatalog, addPlantingToBed } = useGarden()
  const [selectedSlot, setSelectedSlot] = useState(0)

  const bed = beds.find((b) => b.id === id) ?? beds[0]
  const totalSlots = (bed?.cols ?? 4) * (bed?.rows ?? 3)

  const bedPlantSpecs = useMemo(
    () =>
      plantings
        .filter((p) => !bed || p.bedId === bed.id)
        .map((p) => PLANTS_SEED.find((seed) => seed.slug === p.plantSlug))
        .filter((s): s is (typeof PLANTS_SEED)[number] => Boolean(s)),
    [plantings, bed],
  )

  async function assignCrop(slug: string) {
    if (!bed) return
    const candidate = PLANTS_SEED.find((p) => p.slug === slug)
    if (candidate) {
      const report = checkBedCompanions(candidate, bedPlantSpecs)
      if (report.conflicts.length > 0) {
        Alert.alert('Companion conflict', report.conflicts[0].reason)
      }
    }
    try {
      await addPlantingToBed(bed.id, slug, selectedSlot)
    } catch (err) {
      Alert.alert(
        'Free plan limit',
        err instanceof Error ? err.message : 'Upgrade to Trellis Pro to add more plants.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'View plans', onPress: () => router.push('/paywall') },
        ],
      )
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.ink} />
          <Text style={[styles.backText, { color: colors.ink }]}>Back to beds</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Edit {bed?.name || 'Kitchen bed'}
        </Text>
        <Text style={[styles.subtitle, { color: colors.dim }]}>
          Tap a plot square, then pick a crop below. Trellis checks companion compatibility
          automatically.
        </Text>

        <View style={styles.grid}>
          {Array.from({ length: totalSlots }, (_, idx) => {
            const match = plantings.find((p) => p.gridIndex === idx) ?? plantings[idx]
            return (
              <TouchableOpacity
                key={idx}
                onPress={() => setSelectedSlot(idx)}
                style={[
                  styles.cell,
                  {
                    backgroundColor: idx === selectedSlot ? colors.hero : colors.tile,
                    borderColor: idx === selectedSlot ? colors.ink : 'transparent',
                  },
                ]}
              >
                <Text style={styles.emoji}>{match?.plantIcon || '＋'}</Text>
              </TouchableOpacity>
            )
          })}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            Assign crop to plot #{selectedSlot + 1}
          </Text>
          <View style={styles.crops}>
            {plantsCatalog.slice(0, 12).map((plant) => (
              <TouchableOpacity
                key={plant.slug}
                onPress={() => void assignCrop(plant.slug)}
                style={[styles.cropPill, { backgroundColor: colors.tile }]}
              >
                <Text style={styles.cropPillText}>
                  {plant.icon} {plant.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '700' },
  title: { fontSize: 30, letterSpacing: -0.8 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: {
    width: '23%',
    height: 62,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 24 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  crops: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cropPill: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  cropPillText: { color: '#16392b', fontWeight: '700', fontSize: 13 },
})
