import { describe, expect, it } from 'vitest'
import {
  accountInvite,
  inviteEmail,
  mapRevenueCatEventToEntitlement,
} from '@/lib/bindex/accountCheckout'
import { FREE_MAX_CONTAINERS, FREE_MAX_HOMES, isPaidEntitlement } from '@/lib/bindex/pricing'
import { revenuecatWebhookInput } from '@/lib/bindex/schema'

describe('Bindex pricing, entitlements, and checkout helpers', () => {
  it('enforces expected free tier constants', () => {
    expect(FREE_MAX_CONTAINERS).toBe(6)
    expect(FREE_MAX_HOMES).toBe(1)
  })

  it('evaluates entitlement expiration and lifetime tiers accurately', () => {
    const now = new Date('2026-05-18T12:00:00Z')
    expect(isPaidEntitlement(null, now)).toBe(false)
    expect(isPaidEntitlement({ tier: 'free' }, now)).toBe(false)
    expect(isPaidEntitlement({ tier: 'lifetime' }, now)).toBe(true)
    expect(
      isPaidEntitlement({ tier: 'pro', expiresAt: '2026-06-01T00:00:00Z' }, now),
    ).toBe(true)
    expect(
      isPaidEntitlement({ tier: 'pro', expiresAt: '2026-05-01T00:00:00Z' }, now),
    ).toBe(false)
  })

  it('maps RevenueCat purchase and expiration events cleanly', () => {
    const futureMs = Date.now() + 30 * 86_400_000
    const payload = revenuecatWebhookInput.parse({
      event: {
        type: 'INITIAL_PURCHASE',
        app_user_id: '507f1f77bcf86cd799439011',
        product_id: 'bindex_annual_2499',
        expiration_at_ms: futureMs,
      },
    })
    expect(mapRevenueCatEventToEntitlement(payload.event).tier).toBe('pro')

    expect(
      mapRevenueCatEventToEntitlement({
        type: 'NON_RENEWING_PURCHASE',
        product_id: 'bindex_lifetime_5999',
      }).tier,
    ).toBe('lifetime')

    expect(
      mapRevenueCatEventToEntitlement({
        type: 'EXPIRATION',
        product_id: 'bindex_monthly_299',
      }).tier,
    ).toBe('free')
  })

  it('signs and verifies Bindex account setup tokens', () => {
    const secret = 'test-secret-for-bindex'
    const token = accountInvite('owner@example.com', secret)
    expect(inviteEmail(token, secret)).toBe('owner@example.com')
    expect(inviteEmail(token, 'wrong-secret')).toBeNull()
  })

})
