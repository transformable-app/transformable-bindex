import React from 'react'
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router } from 'expo-router'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { useGarden } from '@/lib/GardenContext'
import { useSession } from '@/auth/AuthProvider'

export default function SeedsAndMoreScreen() {
  const { colors } = useTheme()
  const { seeds, adjustSeedQty } = useGarden()
  const { session, isDemoMode, signOut } = useSession()

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.kicker, { color: colors.dim, fontFamily: fonts.body }]}>
          SEED BOX & ACCOUNT
        </Text>
        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Seed inventory
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
          <Text style={[styles.subhead, { color: colors.ink, fontFamily: fonts.body }]}>
            Seed packets on hand
          </Text>
          {seeds.map((seed) => (
            <View key={seed.id} style={[styles.seedRow, { borderBottomColor: colors.rule }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cropName, { color: colors.ink, fontFamily: fonts.body }]}>
                  {seed.cropName}
                </Text>
                {seed.varietyName ? (
                  <Text style={[styles.variety, { color: colors.dim, fontFamily: fonts.body }]}>
                    {seed.varietyName}
                  </Text>
                ) : null}
              </View>
              <View style={styles.controls}>
                <TouchableOpacity
                  disabled={seed.packetQty <= 0}
                  onPress={() => void adjustSeedQty(seed.id, -1)}
                  style={[styles.qtyBtn, { opacity: seed.packetQty <= 0 ? 0.4 : 1 }]}
                >
                  <Text style={styles.qtyBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={[styles.qtyValue, { color: colors.ink }]}>{seed.packetQty}</Text>
                <TouchableOpacity
                  onPress={() => void adjustSeedQty(seed.id, 1)}
                  style={styles.qtyBtn}
                >
                  <Text style={styles.qtyBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: colors.hero, borderColor: colors.rule }]}>
          <Text style={[styles.proTitle, { fontFamily: fonts.display }]}>
            {session?.isPro ? 'Trellis Pro active' : 'Upgrade to Trellis Pro'}
          </Text>
          <Text style={styles.proSub}>
            Free for 5 distinct plants · $2.99/mo · $24.99/yr · $59.99 lifetime.
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/paywall')}
            style={styles.proBtn}
          >
            <Text style={styles.proBtnText}>View plans</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => router.push('/(onboarding)')}
          style={[styles.linkBtn, { borderColor: colors.rule, backgroundColor: colors.surface }]}
        >
          <Text style={[styles.linkBtnText, { color: colors.ink }]}>
            Location & USDA zone setup
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => void signOut().then(() => router.replace('/(auth)/sign-in'))}
          style={[styles.linkBtn, { borderColor: colors.rule, backgroundColor: colors.surface }]}
        >
          <Text style={[styles.linkBtnText, { color: colors.terracotta }]}>
            {isDemoMode ? 'Exit demo & sign in' : 'Sign out'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontSize: 32, letterSpacing: -1 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  subhead: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  seedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  cropName: { fontSize: 16, fontWeight: '700' },
  variety: { fontSize: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: {
    backgroundColor: '#16392b',
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  qtyValue: { minWidth: 20, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  proTitle: { fontSize: 22, color: '#16392b' },
  proSub: { fontSize: 14, color: '#16392b' },
  proBtn: {
    backgroundColor: '#173f30',
    borderRadius: 40,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  proBtnText: { color: '#faf7e9', fontWeight: '700' },
  linkBtn: { borderWidth: 1, borderRadius: 16, padding: 15, alignItems: 'center' },
  linkBtnText: { fontSize: 15, fontWeight: '700' },
})
