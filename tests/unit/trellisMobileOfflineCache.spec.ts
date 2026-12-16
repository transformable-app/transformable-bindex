import { describe, expect, it } from 'vitest'
import { createCacheStorage, type KeyValueStorage } from '../../apps/mobile/src/cache/cacheStorage'
import { createOfflineQueue } from '../../apps/mobile/src/cache/offlineQueue'
import { MobileError } from '@/lib/trellis/client'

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

describe('Trellis mobile offline cache & mutation queue', () => {
  it('stores and invalidates scoped cache entries', async () => {
    const storage = createCacheStorage(createMemoryStorage())
    await storage.set('trellis_cache:garden:u1', { name: 'Kitchen garden' })
    const entry = await storage.get<{ name: string }>('trellis_cache:garden:u1')
    expect(entry?.value.name).toBe('Kitchen garden')
    await storage.clearPrefix('trellis_cache:garden:')
    expect(await storage.get('trellis_cache:garden:u1')).toBeNull()
  })

  it('flushes queued journal and seed mutations and drops permanent 4xx errors', async () => {
    const queue = createOfflineQueue(createMemoryStorage())
    await queue.enqueue('u1', {
      kind: 'journal_create',
      gardenId: '507f1f77bcf86cd799439011',
      payload: {
        entryDate: '2026-05-18',
        note: 'Transplanted basil',
        clientId: '550e8400-e29b-41d4-a716-446655440000',
        lastModifiedAt: '2026-05-18T12:00:00.000Z',
      },
    })
    await queue.enqueue('u1', {
      kind: 'seed_adjust',
      seedId: '507f1f77bcf86cd799439012',
      payload: { packetQty: 4 },
    })

    const res = await queue.flush('u1', async (item) => {
      if (item.kind === 'seed_adjust') throw new MobileError(404, 'NOT_FOUND')
    })
    expect(res).toEqual({ processed: 1, remaining: 0, dropped: 1 })
  })
})
