import React from 'react'
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { router } from 'expo-router'
import { Check, Moon, Sun } from 'lucide-react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'
import { useWeather } from '@/lib/useWeather'
import { TrellisMark } from '@/components/TrellisMark'
import { OfflineBanner } from '@/components/OfflineBanner'

export default function TodayScreen() {
  const { mode, colors, toggle } = useTheme()
  const { garden, tasks, toggleTask, refresh, isSyncing, plantings } = useGarden()
  const point: [number, number] | undefined =
    typeof garden.lng === 'number' && typeof garden.lat === 'number'
      ? [garden.lng, garden.lat]
      : undefined
  const { weather } = useWeather(point)

  const doneCount = tasks.filter((t) => t.completed).length
  const weatherTemp = weather ? `${weather.temp}°F` : '68°F'
  const weatherCondition = weather ? weather.kind : 'Sunny'

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={() => void refresh()}
            tintColor={colors.ink}
          />
        }
      >
        <View style={styles.mast}>
          <View style={styles.logoRow}>
            <TrellisMark size={30} color={colors.ink} />
            <Text style={[styles.logoText, { color: colors.ink, fontFamily: fonts.display }]}>
              Trellis
            </Text>
          </View>
          <TouchableOpacity onPress={toggle} style={[styles.themeBtn, { borderColor: colors.rule }]}>
            {mode === 'dark' ? (
              <Sun size={18} color={colors.accent} />
            ) : (
              <Moon size={18} color={colors.dim} />
            )}
          </TouchableOpacity>
        </View>

        <OfflineBanner />

        <View style={styles.headerBlock}>
          <Text style={[styles.kicker, { color: colors.dim, fontFamily: fonts.body }]}>
            {garden.locationLabel || 'Portland, OR'} · ZONE {garden.zone || '8b'}
          </Text>
          <Text style={[styles.heading, { color: colors.ink, fontFamily: fonts.display }]}>
            Good morning, {garden.name}.
          </Text>
        </View>

        <View style={[styles.weatherBanner, { backgroundColor: colors.hero }]}>
          <Text style={[styles.bannerTitle, { fontFamily: fonts.body }]}>
            ☀ {weatherTemp} · {weatherCondition}
          </Text>
          <Text style={[styles.bannerSub, { fontFamily: fonts.body }]}>
            {doneCount} of {tasks.length} tasks complete
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.sectionTitle, { color: colors.ink, fontFamily: fonts.display }]}>
              Today’s tasks
            </Text>
            <TouchableOpacity onPress={() => router.push('/reminders')}>
              <Text style={[styles.linkText, { color: colors.dim, fontFamily: fonts.body }]}>
                All reminders →
              </Text>
            </TouchableOpacity>
          </View>
          {tasks.map((task) => (
            <TouchableOpacity
              key={task.id}
              onPress={() => void toggleTask(task.id)}
              style={[styles.taskRow, { borderBottomColor: colors.rule }]}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: colors.ink,
                    backgroundColor: task.completed ? '#16392b' : 'transparent',
                  },
                ]}
              >
                {task.completed && <Check size={14} color="#faf7e9" />}
              </View>
              <Text
                style={[
                  styles.taskTitle,
                  {
                    color: colors.ink,
                    fontFamily: fonts.body,
                    textDecorationLine: task.completed ? 'line-through' : 'none',
                    opacity: task.completed ? 0.6 : 1,
                  },
                ]}
              >
                {task.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.sectionTitle, { color: colors.ink, fontFamily: fonts.display }]}>
            Active crops ({plantings.length})
          </Text>
          <Text style={[styles.forecastText, { color: colors.dim, fontFamily: fonts.body }]}>
            Frost window: {garden.lastFrostDate || '2026-04-15'} –{' '}
            {garden.firstFrostDate || '2026-11-01'}
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/(onboarding)')}
            style={[styles.secondaryBtn, { borderColor: colors.rule }]}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.ink, fontFamily: fonts.body }]}>
              Update location & zone
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 16 },
  mast: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoText: { fontSize: 26, fontWeight: '700', letterSpacing: -0.8 },
  themeBtn: { borderWidth: 1, borderRadius: 999, padding: 8 },
  headerBlock: { gap: 4 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  heading: { fontSize: 32, lineHeight: 36, letterSpacing: -1 },
  weatherBanner: { borderRadius: 18, padding: 18, gap: 4 },
  bannerTitle: { fontSize: 19, fontWeight: '700', color: '#16392b' },
  bannerSub: { fontSize: 14, color: '#16392b' },
  card: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 10 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 22 },
  linkText: { fontSize: 13, fontWeight: '700' },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: { fontSize: 15, flex: 1 },
  forecastText: { fontSize: 14 },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '700' },
})
