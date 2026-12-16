import React from 'react'
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'

export default function PlantReferenceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>()
  const { colors } = useTheme()
  const { plantsCatalog, beds, addPlantingToBed } = useGarden()

  const plant = plantsCatalog.find((p) => p.slug === slug) ?? plantsCatalog[0]

  async function addToFirstBed() {
    if (!plant || !beds[0]) return
    await addPlantingToBed(beds[0].id, plant.slug)
    router.replace('/(tabs)/garden')
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.ink} />
          <Text style={[styles.backText, { color: colors.ink }]}>Back</Text>
        </TouchableOpacity>

        <View style={[styles.hero, { backgroundColor: colors.hero }]}>
          <Text style={styles.icon}>{plant?.icon || '🌱'}</Text>
          <Text style={[styles.title, { fontFamily: fonts.display }]}>{plant?.name}</Text>
          <Text style={styles.botanical}>{plant?.botanicalName}</Text>
          <Text style={styles.summary}>{plant?.summary}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.specLine, { color: colors.ink }]}>
            Spacing: {plant?.spacingIn} in apart · {plant?.rowSpacingIn} in rows
          </Text>
          <Text style={[styles.specLine, { color: colors.ink }]}>
            Maturity: {plant?.daysToMaturityMin}–{plant?.daysToMaturityMax} days
          </Text>
          <Text style={[styles.specLine, { color: colors.ink }]}>
            Sunlight: {plant?.sunlight} · Watering every {plant?.wateringIntervalDays} days
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => void addToFirstBed()}
          style={[styles.primaryBtn, { backgroundColor: '#173f30' }]}
        >
          <Text style={styles.primaryBtnText}>Add to {beds[0]?.name || 'Kitchen bed'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '700' },
  hero: { borderRadius: 24, padding: 20, gap: 6 },
  icon: { fontSize: 44 },
  title: { fontSize: 34, color: '#16392b' },
  botanical: { fontSize: 13, fontStyle: 'italic', color: '#16392b' },
  summary: { fontSize: 15, color: '#16392b', lineHeight: 22, marginTop: 4 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  specLine: { fontSize: 15 },
  primaryBtn: { borderRadius: 40, paddingVertical: 15, alignItems: 'center' },
  primaryBtnText: { color: '#faf7e9', fontWeight: '700', fontSize: 16 },
})
