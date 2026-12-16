import React from 'react'
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router } from 'expo-router'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'

export default function CalendarScreen() {
  const { colors } = useTheme()
  const { garden, calendarRows } = useGarden()

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.kicker, { color: colors.dim, fontFamily: fonts.body }]}>
          {garden.locationLabel || 'Portland, OR'} · ZONE {garden.zone || '8b'}
        </Text>
        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Planting calendar
        </Text>
        <Text style={[styles.subtitle, { color: colors.dim, fontFamily: fonts.body }]}>
          Last frost: {garden.lastFrostDate || '2026-04-15'} · First fall frost:{' '}
          {garden.firstFrostDate || '2026-11-01'}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          {calendarRows.map((row) => (
            <TouchableOpacity
              key={row.slug}
              onPress={() => router.push(`/plant/${row.slug}`)}
              style={[styles.row, { borderBottomColor: colors.rule }]}
            >
              <View style={styles.cropCol}>
                <Text style={styles.icon}>{row.icon}</Text>
                <Text style={[styles.cropName, { color: colors.ink, fontFamily: fonts.body }]}>
                  {row.name}
                </Text>
              </View>
              <View style={styles.barWrap}>
                <View
                  style={[
                    styles.barPill,
                    {
                      backgroundColor: colors.hero,
                      marginLeft: `${Math.min(40, Math.round(row.offsetPct / 2))}%`,
                    },
                  ]}
                >
                  <Text style={styles.barText}>
                    {row.dayLabel}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 12 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontSize: 32, letterSpacing: -1 },
  subtitle: { fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, marginTop: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  cropCol: { flexDirection: 'row', alignItems: 'center', gap: 8, width: 105 },
  icon: { fontSize: 20 },
  cropName: { fontSize: 15, fontWeight: '700' },
  barWrap: { flex: 1 },
  barPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  barText: { color: '#16392b', fontSize: 13, fontWeight: '700' },
})
