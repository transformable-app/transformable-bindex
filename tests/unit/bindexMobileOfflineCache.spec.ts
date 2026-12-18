import { describe, expect, it } from 'vitest'
import { createCacheStorage, type KeyValueStorage } from '../../apps/mobile/src/cache/cacheStorage'
import { createOfflineQueue } from '../../apps/mobile/src/cache/offlineQueue'
import { MobileError } from '@/lib/bindex/client'

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v)
    },
    removeItem: async (k) => {
      map.delete(k)
    },
    getAllKeys: async () => [...map.keys()],
    multiRemove: async (keys) => {
      for (const k of keys) map.delete(k)
    },
  }
}

describe('Bindex mobile offline cache & mutation queue', () => {
  it('stores and invalidates scoped cache entries', async () => {
    const storage = createCacheStorage(createMemoryStorage())
    await storage.set('bindex_cache:inventory:u1', { name: 'Kitchen inventory' })
    const entry = await storage.get<{ name: string }>('bindex_cache:inventory:u1')
    expect(entry?.value.name).toBe('Kitchen inventory')
    await storage.clearPrefix('bindex_cache:inventory:')
    expect(await storage.get('bindex_cache:inventory:u1')).toBeNull()
  })

  it('flushes queued inventory mutations and drops permanent 4xx errors', async () => {
    const queue = createOfflineQueue(createMemoryStorage())
    for (const path of ['/items', '/missing']) {
      await queue.enqueue('u1', { kind: 'bindex_request', payload: { path, method: 'POST' } })
    }

    const res = await queue.flush('u1', async (item) => {
      if (item.payload.path === '/missing') throw new MobileError(404, 'NOT_FOUND')
    })
    expect(res).toEqual({ processed: 1, remaining: 0, dropped: 1 })
  })
})
