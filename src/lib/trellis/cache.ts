import type { BasePayload } from 'payload'

export type CacheKind = 'zone' | 'weather' | 'calendar' | 'job' | 'ai'

export async function getCached<T>(payload: BasePayload, cacheKey: string): Promise<T | null> {
  const { docs } = await payload.find({
    collection: 'trellis-cache',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: {
      and: [
        { cacheKey: { equals: cacheKey } },
        { expiresAt: { greater_than: new Date().toISOString() } },
      ],
    },
  })
  return docs.length ? (docs[0].payload as T) : null
}

export async function setCached(
  payload: BasePayload,
  cacheKey: string,
  kind: CacheKind,
  data: unknown,
  ttlSeconds: number,
): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()
  const existing = await payload.find({
    collection: 'trellis-cache',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { cacheKey: { equals: cacheKey } },
  })
  if (existing.docs[0]) {
    await payload.update({
      collection: 'trellis-cache',
      id: existing.docs[0].id,
      data: { kind, payload: data as never, expiresAt },
      overrideAccess: true,
    })
  } else {
    await payload.create({
      collection: 'trellis-cache',
      data: { cacheKey, kind, payload: data as never, expiresAt },
      overrideAccess: true,
    })
  }
}
