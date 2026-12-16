export const FREE_MAX_DISTINCT_PLANTS = 5
export const FREE_MAX_GARDENS = 1

export type EntitlementTier = 'free' | 'pro' | 'lifetime'

export type UserEntitlements = {
  tier?: EntitlementTier | null
  expiresAt?: string | null
  source?: 'revenuecat' | 'stripe' | 'manual' | null
}

export type PricingPlan = {
  id: 'free' | 'monthly' | 'annual' | 'lifetime'
  name: string
  priceLabel: string
  cadenceLabel: string
  highlight?: boolean
  badge?: string
  summary: string
  features: string[]
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Seedling (Free)',
    priceLabel: '$0',
    cadenceLabel: 'forever',
    summary: 'Free for one garden and up to five distinct plants.',
    features: [
      '1 garden with visual bed layouts',
      'Up to 5 distinct active plants',
      'Personalized frost-date planting calendar',
      'Seed inventory & garden journal',
    ],
  },
  {
    id: 'monthly',
    name: 'Monthly',
    priceLabel: '$2.99',
    cadenceLabel: 'per month',
    summary: 'Flexible month-to-month access for growing seasons.',
    features: [
      'Unlimited gardens, beds, and plants',
      'Succession planting & harvest yield forecasts',
      'Companion planting conflict alerts',
      'Offline mobile sync & seasonal reminders',
    ],
  },
  {
    id: 'annual',
    name: 'Annual',
    priceLabel: '$24.99',
    cadenceLabel: 'per year',
    highlight: true,
    badge: '2 months free',
    summary: 'Year-round planning from winter seed orders to fall cover crops.',
    features: [
      'Everything in Monthly',
      'Save 30% over monthly billing',
      'Multi-season bed rotation & journal history',
      'Priority plant catalog updates',
    ],
  },
  {
    id: 'lifetime',
    name: 'Lifetime',
    priceLabel: '$59.99',
    cadenceLabel: 'once',
    summary: 'Pay once and plan every season to come.',
    features: [
      'All Pro features forever',
      'No recurring subscription',
      'Web + iOS + Android access included',
    ],
  },
]

export function isPaidEntitlement(entitlements?: UserEntitlements | null, now = new Date()): boolean {
  if (!entitlements?.tier || entitlements.tier === 'free') return false
  if (entitlements.tier === 'lifetime') return true
  if (entitlements.tier === 'pro') {
    if (!entitlements.expiresAt) return true
    const expiresMs = Date.parse(entitlements.expiresAt)
    return Number.isFinite(expiresMs) && expiresMs > now.getTime()
  }
  return false
}
