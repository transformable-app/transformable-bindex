// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { anniversary, expireBindexMedia } from '@/jobs/expireBindexMedia'
import { mediaArchive } from '@/endpoints/mediaArchiveZip'
import { PRICING_PLANS } from '@/lib/bindex/pricing'
import { GET } from '@/app/(payload)/api/bindex/checkout/route'
import { POST } from '@/app/(payload)/api/bindex/revenuecat/webhook/route'
import { hasLifetime } from '@/lib/bindex/revenuecat'

const db = vi.hoisted(() => ({ auth: vi.fn(), find: vi.fn(), update: vi.fn(), delete: vi.fn() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => db }))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})
const id = '507f1f77bcf86cd799439011'
const req = { user: { collection: 'users', id }, payload: db } as unknown as PayloadRequest
function setup() {
  vi.stubEnv('REVENUECAT_WEBHOOK_SECRET', 'example')
  vi.stubEnv('REVENUECAT_SECRET_API_KEY', 'server')
  vi.stubEnv('REVENUECAT_ENVIRONMENT', 'PRODUCTION')
  vi.stubEnv('REVENUECAT_PURCHASE_LINK', 'https://pay.rev.cat/demo')
}
describe('Bindex lifetime', () => {
  it('offers free and lifetime only and binds checkout to the session', async () => {
    setup()
    expect(PRICING_PLANS.map((p) => p.priceLabel)).toEqual(['$0', '$19.99'])
    db.auth.mockResolvedValueOnce({ user: null }).mockResolvedValueOnce({ user: req.user })
    const request = new Request('https://example.org/api/bindex/checkout?id=other')
    expect((await GET(request)).headers.get('location')).toBe('/?upgrade=lifetime')
    expect((await GET(request)).headers.get('location')).toBe('https://pay.rev.cat/demo/' + id)
  })
  it('uses the generated sandbox link and rejects the documentation placeholder', async () => {
    setup()
    vi.stubEnv('REVENUECAT_ENVIRONMENT', 'sandbox')
    db.auth.mockResolvedValue({ user: req.user })
    const request = new Request('https://example.org/api/bindex/checkout')
    vi.stubEnv('REVENUECAT_PURCHASE_LINK', '  https://pay.rev.cat/demo.test-abc_/  ')
    expect((await GET(request)).headers.get('location')).toBe(
      'https://pay.rev.cat/demo.test-abc_/' + id,
    )
    for (const [name, value, code] of [
      ['REVENUECAT_PURCHASE_LINK', '', 'RC01'],
      ['REVENUECAT_PURCHASE_LINK', 'https://pay.rev.cat/token', 'RC02'],
      ['REVENUECAT_PURCHASE_LINK', 'https://pay.rev.cat.example.org/demo', 'RC02'],
      ['REVENUECAT_WEBHOOK_SECRET', '', 'RC03'],
      ['REVENUECAT_SECRET_API_KEY', '', 'RC04'],
    ]) {
      setup()
      vi.stubEnv(name, value)
      expect((await GET(request)).headers.get('location')).toBe(
        '/pricing?checkout=unavailable&ref=' + code,
      )
    }
  })
  it('preserves the sandbox path only for sandbox checkout', async () => {
    setup()
    db.auth.mockResolvedValue({ user: req.user })
    const request = new Request('https://example.org/api/bindex/checkout')
    const checkout = async (path: string) => {
      vi.stubEnv('REVENUECAT_PURCHASE_LINK', 'https://pay.rev.cat/' + path)
      return (await GET(request)).headers.get('location')
    }
    expect(await checkout('sandbox/demo/')).toBe('/pricing?checkout=unavailable&ref=RC05')
    vi.stubEnv('REVENUECAT_ENVIRONMENT', 'SANDBOX')
    for (const path of ['sandbox/demo/', 'sandbox/demo', 'sandbox/demo/?app_user_id=other']) {
      expect(await checkout(path)).toBe('https://pay.rev.cat/sandbox/demo/' + id)
    }
    for (const path of [
      'sandbox',
      'sandbox/',
      'sandbox/demo/other',
      'sandbox/demo%2Fother',
      'other/demo',
    ]) {
      expect(await checkout(path)).toBe('/pricing?checkout=unavailable&ref=RC02')
    }
  })
  it('verifies purchases and refunds and ignores unrelated and sandbox events', async () => {
    setup()
    const product_id = 'bindex_lifetime_1999'
    const send = (type: string, product = product_id, environment = 'PRODUCTION') =>
      POST(
        new Request('https://example.org', {
          method: 'POST',
          headers: { Authorization: 'Bearer example' },
          body: JSON.stringify({
            event: { type, product_id: product, environment, app_user_id: id },
          }),
        }),
      )
    await send('NON_RENEWING_PURCHASE', 'other')
    await send('NON_RENEWING_PURCHASE', product_id, 'SANDBOX')
    expect(db.find).not.toHaveBeenCalled()
    db.find.mockResolvedValueOnce({ docs: [{ id }] }).mockResolvedValueOnce({
      docs: [{ id, entitlements: { tier: 'lifetime', source: 'revenuecat' } }],
    })
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({
            subscriber: {
              entitlements: {
                bindex_lifetime: { product_identifier: product_id, expires_date: null },
              },
            },
          }),
        )
        .mockResolvedValueOnce(Response.json({ subscriber: { entitlements: {} } })),
    )
    expect(await (await send('NON_RENEWING_PURCHASE')).json()).toEqual({
      synced: true,
      tier: 'lifetime',
    })
    expect(await (await send('CANCELLATION')).json()).toEqual({ synced: true, tier: 'free' })
    expect(db.update).toHaveBeenCalledTimes(2)
  })
  it('grants lifetime only for allowlisted product identifiers', () => {
    const subscriber = (product_identifier: string) => ({
      subscriber: {
        entitlements: {
          bindex_lifetime: { product_identifier, expires_date: null },
        },
      },
    })
    expect(hasLifetime(subscriber('bindex_lifetime_1999'))).toBe(true)
    expect(hasLifetime(subscriber('com.example.other'))).toBe(false)
    vi.stubEnv('REVENUECAT_IOS_PRODUCT_ID', 'com.bindex.lifetime.ios')
    expect(hasLifetime(subscriber('com.bindex.lifetime.ios'))).toBe(true)
    vi.stubEnv('REVENUECAT_ANDROID_PRODUCT_ID', 'bindex_lifetime_android')
    expect(hasLifetime(subscriber('bindex_lifetime_android'))).toBe(true)
    expect(hasLifetime(subscriber('com.example.other'))).toBe(false)
  })
  it('syncs webhook events for configured native store products', async () => {
    setup()
    vi.stubEnv('REVENUECAT_IOS_PRODUCT_ID', 'com.bindex.lifetime.ios')
    const product_id = 'com.bindex.lifetime.ios'
    const send = (type: string, product = product_id) =>
      POST(
        new Request('https://example.org', {
          method: 'POST',
          headers: { Authorization: 'Bearer example' },
          body: JSON.stringify({
            event: { type, product_id: product, environment: 'PRODUCTION', app_user_id: id },
          }),
        }),
      )
    await send('NON_RENEWING_PURCHASE', 'unrelated_sku')
    expect(db.find).not.toHaveBeenCalled()
    db.find.mockResolvedValueOnce({ docs: [{ id }] })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        Response.json({
          subscriber: {
            entitlements: {
              bindex_lifetime: { product_identifier: product_id, expires_date: null },
            },
          },
        }),
      ),
    )
    expect(await (await send('NON_RENEWING_PURCHASE')).json()).toEqual({
      synced: true,
      tier: 'lifetime',
    })
    expect(db.update).toHaveBeenCalledOnce()
  })
  it('clears only expired photo references before deleting media', async () => {
    expect(anniversary(new Date('2024-02-29')).toISOString()).toBe('2025-02-28T00:00:00.000Z')
    db.find.mockResolvedValue({
      docs: [
        { id: 'cms', createdAt: '2020-01-01' },
        { id: 'old', bindexUploader: id, createdAt: '2025-01-02' },
        { id: 'new', bindexUploader: id, createdAt: '2025-01-03' },
      ],
    })
    await expireBindexMedia(req, new Date('2026-01-02'))
    expect(db.find.mock.calls[0][0].where.and).toContainEqual({ bindexUploader: { exists: true } })
    expect(db.update.mock.calls.map(([op]) => op.collection)).toEqual(['containers', 'items'])
    expect(db.delete).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'old', collection: 'media' }),
    )
  })
  it('streams an owner-filtered ZIP and rejects guests', async () => {
    expect((await mediaArchive.handler({} as PayloadRequest)).status).toBe(401)
    const dir = await mkdtemp(join(tmpdir(), 'bindex-test-'))
    try {
      vi.stubEnv('PAYLOAD_MEDIA_DIR', dir)
      await writeFile(join(dir, 'photo.jpg'), 'original media bytes')
      db.find.mockResolvedValue({ docs: [{ id: 'abc', filename: 'photo.jpg' }] })
      const response = await mediaArchive.handler(req)
      expect(db.find.mock.calls[0][0].where).toEqual({ bindexUploader: { equals: id } })
      const bytes = Buffer.from(await response.arrayBuffer())
      expect(bytes.readUInt32LE()).toBe(0x04034b50)
      expect(bytes.includes('original media bytes')).toBe(true)
      expect(bytes.readUInt32LE(bytes.length - 22)).toBe(0x06054b50)
    } finally {
      await rm(dir, { recursive: true })
    }
  })
})
