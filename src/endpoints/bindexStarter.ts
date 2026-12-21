import type { Endpoint, PayloadRequest } from 'payload'
import { adminOnly } from '@/access/adminOnly'
import { demoContainers } from '@/lib/bindex/demoInventory'
import { FREE_MAX_CONTAINERS, isPaidEntitlement } from '@/lib/bindex/pricing'

async function initialize(req: PayloadRequest, owner: string) {
  const { payload } = req
  const options = { req, user: req.user, overrideAccess: false, depth: 0 } as const
  const where = { user: { equals: owner } }
  const existing = await payload.find({
    ...options,
    collection: 'containers',
    where,
    pagination: false,
  })
  // Never fill a partially populated personal inventory with examples.
  if (existing.docs.some((bin) => !bin.clientId?.startsWith('starter:v1:'))) return
  const homes = await payload.find({ ...options, collection: 'homes', where, limit: 2 })
  if (homes.totalDocs > 1) return
  const home =
    homes.docs[0] ??
    (await payload.create({
      ...options,
      collection: 'homes',
      data: { user: owner, name: 'My Home', codePrefix: 'BX' },
    }))
  const scope = { ...where, home: { equals: home.id } }
  const rooms = (
    await payload.find({ ...options, collection: 'rooms', where: scope, pagination: false })
  ).docs
  const items = (
    await payload.find({ ...options, collection: 'items', where: scope, pagination: false })
  ).docs
  for (const sample of demoContainers) {
    const clientId = 'starter:v1:' + sample.code
    let room = rooms.find((r) => r.name.toLowerCase() === sample.room.toLowerCase())
    if (!room) {
      room = await payload.create({
        ...options,
        collection: 'rooms',
        data: { user: owner, home: home.id, name: sample.room },
      })
      rooms.push(room)
    }
    const bin =
      existing.docs.find((b) => b.clientId === clientId) ??
      (await payload.create({
        ...options,
        collection: 'containers',
        data: {
          user: owner,
          home: home.id,
          room: room.id,
          clientId,
          name: sample.name,
          code: sample.code,
          colorHex: sample.color,
          zoneLabel: sample.zone,
        },
      }))
    for (const [i, name] of sample.items.entries()) {
      const key = clientId + ':' + i
      if (!items.some((item) => item.clientId === key))
        await payload.create({
          ...options,
          collection: 'items',
          data: {
            user: owner,
            home: home.id,
            container: bin.id,
            clientId: key,
            name,
            quantity: 1,
          },
        })
    }
  }
}

// Claim initialization across devices. Keep the completion marker even if the user empties their home.
export const starterEndpoint: Endpoint = {
  path: '/mobile/v1/inventory/start',
  method: 'post',
  handler: async (req) => {
    const { user, payload } = req
    if (user?.collection !== 'users')
      return Response.json({ error: 'Sign in required' }, { status: 401 })
    const owner = user.id
    const markers = payload.db.connection.db!.collection<{
      _id: string
      done: boolean
      until: number
    }>('bindex-starter-state')
    const result = () =>
      Response.json({
        limit:
          adminOnly({ req }) || isPaidEntitlement(user.entitlements) ? null : FREE_MAX_CONTAINERS,
      })
    for (let attempt = 0; attempt < 50; attempt++) {
      const state = await markers.findOne({ _id: owner })
      if (state?.done) return result()
      if (!state || state.until < Date.now()) {
        const until = Date.now() + 120000
        try {
          const claim = await markers.updateOne(
            { _id: owner, done: false, until: { $lt: Date.now() } },
            { $set: { until, done: false } },
            { upsert: true },
          )
          if (!claim.modifiedCount && !claim.upsertedCount) continue
        } catch (error) {
          if (error instanceof Error && 'code' in error && error.code === 11000) continue
          throw error
        }
        try {
          await initialize(req, owner)
          await markers.updateOne({ _id: owner, until }, { $set: { done: true } })
          return result()
        } catch (error) {
          await markers.updateOne({ _id: owner, until }, { $set: { until: 0 } })
          throw error
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    return Response.json({ error: 'Inventory setup in progress' }, { status: 503 })
  },
}
