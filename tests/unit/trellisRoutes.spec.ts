import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getPayloadMock } = vi.hoisted(() => ({
  getPayloadMock: vi.fn(),
}))

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importOriginal) => {
  const actual = await importOriginal<typeof import('payload')>()
  return {
    ...actual,
    getPayload: getPayloadMock,
  }
})

import { POST as zoneLookupPOST } from '@/app/(payload)/api/trellis/zone-lookup/route'
import { POST as generateCalendarPOST } from '@/app/(payload)/api/trellis/plantings/generate-calendar/route'
import { POST as revenuecatWebhookPOST } from '@/app/(payload)/api/trellis/revenuecat/webhook/route'
import { GET as accountGET, POST as accountPOST } from '@/app/(payload)/api/trellis/account/route'

describe('Trellis Next.js API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.REVENUECAT_WEBHOOK_SECRET
    delete process.env.TRELLIS_STRIPE_PAYMENT_LINK
    delete process.env.TRELLIS_STRIPE_PAYMENT_LINK_ID
    delete process.env.STRIPE_WEBHOOKS_SIGNING_SECRET
  })

  it('POST /api/trellis/zone-lookup returns USDA zone and frost dates', async () => {
    const req = new Request('http://localhost:3000/api/trellis/zone-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Portland, OR' }),
    })
    const res = await zoneLookupPOST(req)
    expect(res.status).toBe(200)
    const data = (await res.json()) as { zone: string; lastFrostDate: string; firstFrostDate: string }
    expect(data.zone).toBe('8b')
    expect(data.lastFrostDate).toMatch(/^\d{4}-04-15$/)
  })

  it('POST /api/trellis/plantings/generate-calendar falls back to seed catalog when DB unavailable', async () => {
    getPayloadMock.mockRejectedValueOnce(new Error('DB offline'))
    const req = new Request('http://localhost:3000/api/trellis/plantings/generate-calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zone: '8b',
        lastFrostDate: '2026-04-15',
        firstFrostDate: '2026-11-01',
        plantSlugs: ['tomato', 'basil', 'carrot'],
      }),
    })
    const res = await generateCalendarPOST(req)
    expect(res.status).toBe(200)
    const data = (await res.json()) as { rows: Array<{ slug: string }> }
    expect(data.rows).toHaveLength(3)
  })

  it('POST /api/trellis/revenuecat/webhook verifies bearer secret and syncs user entitlements', async () => {
    process.env.REVENUECAT_WEBHOOK_SECRET = 'rc_secret_123'
    const updateMock = vi.fn().mockResolvedValue({})
    getPayloadMock.mockResolvedValue({
      find: vi.fn().mockResolvedValue({ docs: [{ id: '507f1f77bcf86cd799439011' }] }),
      update: updateMock,
    })

    const req = new Request('http://localhost:3000/api/trellis/revenuecat/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer rc_secret_123',
      },
      body: JSON.stringify({
        event: {
          type: 'INITIAL_PURCHASE',
          app_user_id: '507f1f77bcf86cd799439011',
          product_id: 'trellis_annual_2499',
          expiration_at_ms: Date.now() + 86_400_000 * 30,
        },
      }),
    })
    const res = await revenuecatWebhookPOST(req)
    expect(res.status).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        id: '507f1f77bcf86cd799439011',
        data: expect.objectContaining({
          entitlements: expect.objectContaining({ tier: 'pro', source: 'revenuecat' }),
        }),
      }),
    )
  })

  it('POST /api/trellis/account creates a free Customer account when an admin exists', async () => {
    const createMock = vi.fn().mockResolvedValue({ id: 'u1' })
    getPayloadMock.mockResolvedValue({
      secret: 'test-secret',
      find: vi.fn().mockResolvedValue({ docs: [{ id: 'role-customer' }] }),
      count: vi
        .fn()
        .mockResolvedValueOnce({ totalDocs: 1 })
        .mockResolvedValueOnce({ totalDocs: 0 }),
      create: createMock,
    })

    const getRes = await accountGET()
    expect(getRes.status).toBe(503)

    const postReq = new Request('http://localhost:3000/api/trellis/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan: 'free',
        email: 'Gardener@Example.com',
        password: 'super-secure-password-12',
      }),
    })
    const postRes = await accountPOST(postReq)
    expect(postRes.status).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        context: { trellisSignup: true },
        data: expect.objectContaining({
          email: 'gardener@example.com',
          roles: ['role-customer'],
          entitlements: { tier: 'free', source: 'manual' },
        }),
      }),
    )
  })
})
