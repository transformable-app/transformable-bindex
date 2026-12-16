import React, { useState } from 'react'
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { router } from 'expo-router'
import * as Location from 'expo-location'
import { ArrowLeft, MapPin } from 'lucide-react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'
import { lookupZoneFromLocation } from '@web/lib/trellis/zones'

const GOALS = [
  { id: 'eat-more', label: 'Grow fresh produce' },
  { id: 'herbs', label: 'Kitchen herbs' },
  { id: 'flowers', label: 'Cut flowers' },
  { id: 'pollinators', label: 'Pollinator habitat' },
  { id: 'kids-education', label: 'Garden with kids' },
] as const

export default function OnboardingScreen() {
  const { colors } = useTheme()
  const { garden, completeOnboarding, isDemo } = useGarden()
  const [locationLabel, setLocationLabel] = useState(garden.locationLabel || 'Portland, OR')
  const [gardenName, setGardenName] = useState(garden.name || 'Kitchen garden')
  const [bedWidthFt, setBedWidthFt] = useState('4')
  const [bedLengthFt, setBedLengthFt] = useState('8')
  const [goals, setGoals] = useState<string[]>(['eat-more', 'herbs'])
  const [detectedZone, setDetectedZone] = useState(garden.zone || '8b')
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [busy, setBusy] = useState(false)

  async function detectLocation() {
    setBusy(true)
    try {
      const perm = await Location.requestForegroundPermissionsAsync()
      if (perm.status !== 'granted') return
      const pos = await Location.getCurrentPositionAsync({})
      const resolved = lookupZoneFromLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      })
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      setLocationLabel(resolved.locationLabel)
      setDetectedZone(resolved.zone)
    } finally {
      setBusy(false)
    }
  }

  function toggleGoal(id: string) {
    setGoals((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]))
  }

  async function save() {
    setBusy(true)
    try {
      const resolved = lookupZoneFromLocation({
        lat: coords?.lat,
        lng: coords?.lng,
        query: locationLabel,
      })
      setDetectedZone(resolved.zone)
      if (!isDemo) {
        await completeOnboarding({
          locationLabel: resolved.locationLabel,
          lat: resolved.lat,
          lng: resolved.lng,
          zone: resolved.zone,
          lastFrostDate: resolved.lastFrostDate,
          firstFrostDate: resolved.firstFrostDate,
          gardenName: gardenName.trim() || 'Kitchen garden',
          spaceProfile: {
            raisedBedsCount: 1,
            bedWidthFt: Number(bedWidthFt) || 4,
            bedLengthFt: Number(bedLengthFt) || 8,
            inGroundRows: 0,
            containersCount: 0,
            sunExposure: 'full-sun',
          },
          goals,
          plantSlugs: ['tomato', 'basil', 'carrot', 'lettuce'],
        })
      }
      router.replace('/(tabs)')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.ink} />
          <Text style={[styles.backText, { color: colors.ink }]}>Back</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Set up your garden
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.label, { color: colors.ink }]}>Location & USDA Zone</Text>
          <TextInput
            value={locationLabel}
            onChangeText={setLocationLabel}
            placeholder="City or USDA zone (e.g. Portland, OR)"
            placeholderTextColor={colors.dim}
            style={[styles.input, { color: colors.ink, borderColor: colors.rule }]}
          />
          <TouchableOpacity
            onPress={() => void detectLocation()}
            style={[styles.geoBtn, { backgroundColor: colors.hero }]}
          >
            <MapPin size={15} color="#16392b" />
            <Text style={styles.geoBtnText}>Detect my location (Zone {detectedZone})</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.label, { color: colors.ink }]}>Garden space</Text>
          <TextInput
            value={gardenName}
            onChangeText={setGardenName}
            placeholder="Garden name"
            placeholderTextColor={colors.dim}
            style={[styles.input, { color: colors.ink, borderColor: colors.rule }]}
          />
          <View style={styles.row}>
            <TextInput
              value={bedWidthFt}
              onChangeText={setBedWidthFt}
              keyboardType="numeric"
              placeholder="Width (ft)"
              style={[styles.input, styles.half, { color: colors.ink, borderColor: colors.rule }]}
            />
            <TextInput
              value={bedLengthFt}
              onChangeText={setBedLengthFt}
              keyboardType="numeric"
              placeholder="Length (ft)"
              style={[styles.input, styles.half, { color: colors.ink, borderColor: colors.rule }]}
            />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.label, { color: colors.ink }]}>Growing goals</Text>
          <View style={styles.chipRow}>
            {GOALS.map((g) => {
              const active = goals.includes(g.id)
              return (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => toggleGoal(g.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? '#173f30' : colors.tile,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#faf7e9' : '#16392b', fontWeight: '700', fontSize: 13 }}>
                    {g.label}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </View>

        <TouchableOpacity
          disabled={busy}
          onPress={() => void save()}
          style={[styles.primaryBtn, { backgroundColor: '#173f30' }]}
        >
          <Text style={styles.primaryBtnText}>{busy ? 'Saving…' : 'Generate my planting plan'}</Text>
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
  title: { fontSize: 32, letterSpacing: -1 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 10 },
  label: { fontSize: 15, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  geoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 11,
  },
  geoBtnText: { color: '#16392b', fontWeight: '700', fontSize: 14 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8 },
  primaryBtn: { borderRadius: 40, paddingVertical: 15, alignItems: 'center' },
  primaryBtnText: { color: '#faf7e9', fontWeight: '700', fontSize: 16 },
})
