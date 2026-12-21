import { describe, expect, it, vi } from 'vitest'
import { storeCheckout } from '../../apps/mobile/src/lib/storeCheckout'

function fixture() {
  const store = {
    getAppUserID: vi.fn().mockResolvedValue('customer'),
    purchasePackage: vi.fn().mockResolvedValue({ customerInfo: { originalAppUserId: 'customer' } }),
    restorePurchases: vi.fn().mockResolvedValue({ originalAppUserId: 'customer' }),
  }
  const me = {
    id: 'id',
    email: 'test@example.org',
    name: null,
    roleNames: [],
    entitlements: {},
    revenuecatId: 'customer',
    isPro: false,
    lifetimeProducts: ['native'],
  }
  const pack = { product: { identifier: 'native' } }
  const run = (restore = false, current = true) =>
    storeCheckout(
      store,
      'customer',
      me,
      () => current,
      restore ? { restore: true } : { restore: false, pack },
    )
  return { store, me, pack, run }
}

describe('mobile Lifetime checkout', () => {
  it('uses the approved package and leaves the account grant to Payload', async () => {
    const { store, me, pack, run } = fixture()
    await run()
    expect(store.purchasePackage).toHaveBeenCalledWith(pack)
    expect(me.isPro).toBe(false)
  })
  it('blocks stale sessions, identity mismatches and unapproved SKUs', async () => {
    const { store, me, run } = fixture()
    await expect(run(false, false)).rejects.toThrow()
    store.getAppUserID.mockResolvedValueOnce('another')
    await expect(run(true)).rejects.toThrow()
    me.lifetimeProducts = []
    await expect(run()).rejects.toThrow()
    me.revenuecatId = 'another'
    await expect(run(true)).rejects.toThrow()
    expect(store.restorePurchases).not.toHaveBeenCalled()
    expect(store.purchasePackage).not.toHaveBeenCalled()
  })
  it('allows restore without offerings and avoids rebilling an active account', async () => {
    const { store, me, run } = fixture()
    me.isPro = true
    expect(await run()).toBeNull()
    me.lifetimeProducts = []
    await run(true)
    expect(store.restorePurchases).toHaveBeenCalledOnce()
    expect(store.purchasePackage).not.toHaveBeenCalled()
  })
})
