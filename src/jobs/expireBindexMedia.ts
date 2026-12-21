import type { PayloadRequest } from 'payload'

// A Feb 29 upload reaches its anniversary on Feb 28 in a non-leap year.
export function anniversary(uploaded: Date) {
  const date = new Date(uploaded)
  date.setUTCFullYear(date.getUTCFullYear() + 1)
  if (date.getUTCMonth() !== uploaded.getUTCMonth()) date.setUTCDate(0)
  return date
}

export async function expireBindexMedia(req: PayloadRequest, now = new Date()) {
  const options = { req, overrideAccess: true, depth: 0 } as const
  const cutoff = new Date(now)
  cutoff.setUTCFullYear(now.getUTCFullYear() - 1)
  if (cutoff.getUTCMonth() !== now.getUTCMonth()) cutoff.setUTCDate(0)
  // Include leap-day uploads when the current anniversary falls on February 28.
  if (
    now.getUTCMonth() === 1 &&
    now.getUTCDate() === 28 &&
    new Date(Date.UTC(cutoff.getUTCFullYear(), 1, 29)).getUTCMonth() === 1
  )
    cutoff.setUTCDate(29)
  const batch = await req.payload.find({
    ...options,
    collection: 'media',
    showHiddenFields: true,
    select: { bindexUploader: true, createdAt: true },
    sort: 'createdAt',
    limit: 50,
    where: {
      and: [
        { bindexUploader: { exists: true } },
        { bindexUploader: { not_in: ['', null] } },
        { createdAt: { less_than_equal: cutoff.toISOString() } },
      ],
    },
  })
  let deleted = 0
  for (const file of batch.docs) {
    if (!file.bindexUploader?.trim() || !(anniversary(new Date(file.createdAt)) <= now)) continue
    for (const collection of ['containers', 'items'] as const) {
      await req.payload.update({
        ...options,
        collection,
        where: { photo: { equals: file.id } },
        data: { photo: null },
      })
    }
    await req.payload.delete({ ...options, collection: 'media', id: file.id })
    deleted++
  }
  return { deleted, hasMore: batch.hasNextPage }
}
