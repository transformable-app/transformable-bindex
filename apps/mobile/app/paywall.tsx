import React from 'react'
import { Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { router } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'
import { PRICING_PLANS } from '@web/lib/trellis/pricing'

export default function PaywallScreen() {
  const { colors } = useTheme()

  function selectPlan(planName: string) {
    Alert.alert(
      `Trellis ${planName}`,
      'Connect RevenueCat API keys in production builds to complete in-app purchases on App Store / Google Play.',
    )
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.ink} />
          <Text style={[styles.backText, { color: colors.ink }]}>Close</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.ink, fontFamily: fonts.display }]}>
          Grow at your pace
        </Text>
        <Text style={[styles.subtitle, { color: colors.dim }]}>
          Start free with 5 distinct plants in 1 garden. Upgrade for unlimited gardens, beds, and
          varieties.
        </Text>

        {PRICING_PLANS.filter((p) => p.id !== 'free').map((plan) => (
          <TouchableOpacity
            key={plan.id}
            onPress={() => selectPlan(plan.name)}
            style={[
              styles.card,
              {
                backgroundColor: plan.highlight ? colors.hero : colors.surface,
                borderColor: plan.highlight ? colors.ink : colors.rule,
              },
            ]}
          >
            <View style={styles.row}>
              <Text style={[styles.planName, { color: '#16392b' }]}>{plan.name}</Text>
              {plan.badge && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{plan.badge}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.price, { fontFamily: fonts.display }]}>
              {plan.priceLabel} <Text style={styles.cadence}>{plan.cadenceLabel}</Text>
            </Text>
            <Text style={styles.summary}>{plan.summary}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, gap: 14 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '700' },
  title: { fontSize: 34, letterSpacing: -1 },
  subtitle: { fontSize: 15, lineHeight: 22 },
  card: { borderWidth: 1.5, borderRadius: 20, padding: 18, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planName: { fontSize: 18, fontWeight: '700' },
  badge: { backgroundColor: '#173f30', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { color: '#faf7e9', fontSize: 11, fontWeight: '700' },
  price: { fontSize: 28, color: '#16392b' },
  cadence: { fontSize: 14, fontWeight: '400' },
  summary: { fontSize: 14, color: '#16392b' },
})
