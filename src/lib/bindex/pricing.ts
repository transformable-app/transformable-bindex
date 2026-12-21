export const FREE_MAX_HOMES = 1
export const FREE_MAX_CONTAINERS = 6
export const FREE_MAX_CHECKLISTS = 1

export type EntitlementTier = 'free' | 'pro' | 'lifetime'

export type UserEntitlements = {
  tier?: EntitlementTier | null
  expiresAt?: string | null
  source?: 'revenuecat' | 'stripe' | 'manual' | null
}

export type PricingPlan = {
  id: 'free' | 'lifetime'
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
    name: 'Free',
    priceLabel: '$0',
    cadenceLabel: 'forever',
    summary: 'Manage one home for free.',
    features: ['1 home', '6 containers', '1 checklist'],
  },
  {
    id: 'lifetime',
    name: 'Lifetime',
    priceLabel: '$19.99',
    cadenceLabel: 'one-time payment',
    highlight: true,
    badge: 'Introductory offer',
    summary: 'Pay once. No subscription or renewal fees.',
    features: ['Unlimited homes', 'Unlimited containers', 'Unlimited checklists'],
  },
]

export function isPaidEntitlement(
  entitlements?: UserEntitlements | null,
  now = new Date(),
): boolean {
  if (!entitlements?.tier || entitlements.tier === 'free') return false
  if (entitlements.tier === 'lifetime') return true
  if (entitlements.tier === 'pro') {
    if (!entitlements.expiresAt) return true
    const expiresMs = Date.parse(entitlements.expiresAt)
    return Number.isFinite(expiresMs) && expiresMs > now.getTime()
  }
  return false
}
