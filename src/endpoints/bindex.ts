import { starterEndpoint } from './bindexStarter'
import type { Endpoint } from 'payload'
import { normalizeCode } from '@/lib/bindex/codes'

const requireUser = (req: Parameters<NonNullable<Endpoint['handler']>>[0]) => req.user

export const bindexEndpoints: Endpoint[] = [
  starterEndpoint,
  {
    path: '/mobile/v1/homes/:homeId/checklists', method: 'post',
    handler: async (req) => {
      const user = requireUser(req); if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({ collection: 'homes', id: homeId, depth: 0, overrideAccess: false, user, req, disableErrors: true })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const existing = await req.payload.find({ collection: 'checklists', where: { home: { equals: homeId } }, limit: 1, depth: 0, overrideAccess: false, user, req })
      if (existing.docs[0]) return Response.json(existing.docs[0])
      const checklist = await req.payload.create({ collection: 'checklists', data: { user: user.id, home: homeId, title: 'Pack for the move', kind: 'moving', entries: [] }, overrideAccess: false, user, req })
      return Response.json(checklist, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/homes/:homeId/containers', method: 'post',
    handler: async (req) => {
      const user = requireUser(req); if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const body = await req.json?.() as Record<string, unknown> | undefined
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({ collection: 'homes', id: homeId, depth: 0, overrideAccess: false, user, req, disableErrors: true })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const code = normalizeCode(String(body?.code ?? ''))
      const container = await req.payload.create({ collection: 'containers', data: { ...body, code: code || undefined, home: homeId, user: user.id } as never, overrideAccess: false, user, req })
      const items = Array.isArray(body?.items) ? body.items : typeof body?.items === 'string' ? body.items.split(',') : []
      for (const entry of items) {
        const name = typeof entry === 'string' ? entry.trim() : ''
        if (name) await req.payload.create({ collection: 'items', data: { user: user.id, home: homeId, container: container.id, name, quantity: 1 }, overrideAccess: false, user, req })
      }
      return Response.json(container, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/homes/:homeId/rooms', method: 'post',
    handler: async (req) => {
      const user = requireUser(req); if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const body = await req.json?.() as Record<string, unknown> | undefined
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({ collection: 'homes', id: homeId, depth: 0, overrideAccess: false, user, req, disableErrors: true })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const room = await req.payload.create({ collection: 'rooms', data: { ...body, home: homeId, user: user.id } as never, overrideAccess: false, user, req })
      return Response.json(room, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/containers/:id/items', method: 'post',
    handler: async (req) => {
      const user = requireUser(req); if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const container = await req.payload.findByID({ collection: 'containers', id: String(req.routeParams?.id ?? ''), depth: 0, overrideAccess: false, user, req, disableErrors: true })
      if (!container) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const body = await req.json?.() as { name?: string; quantity?: number } | undefined
      const item = await req.payload.create({ collection: 'items', data: { user: user.id, home: typeof container.home === 'string' ? container.home : container.home.id, container: container.id, name: body?.name, quantity: body?.quantity ?? 1 } as never, overrideAccess: false, user, req })
      return Response.json(item, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/items/:id', method: 'delete',
    handler: async (req) => {
      const user = requireUser(req); if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      await req.payload.delete({ collection: 'items', id: String(req.routeParams?.id ?? ''), overrideAccess: false, user, req })
      return Response.json({ ok: true })
    },
  },
  {
    path: '/mobile/v1/checklists/:id', method: 'patch',
    handler: async (req) => {
      const user = requireUser(req); if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const body = await req.json?.() as { entries?: unknown } | undefined
      const checklist = await req.payload.update({ collection: 'checklists', id: String(req.routeParams?.id ?? ''), data: { entries: body?.entries as never }, overrideAccess: false, user, req })
      return Response.json(checklist)
    },
  },
  {
    path: '/mobile/v1/homes',
    method: 'get',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } }, { status: 401 })
      const homes = await req.payload.find({ collection: 'homes', where: { user: { equals: user.id } }, depth: 0, limit: 100, overrideAccess: false, user, req })
      return Response.json(homes)
    },
  },
  {
    path: '/mobile/v1/homes/:homeId',
    method: 'get',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } }, { status: 401 })
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({ collection: 'homes', id: homeId, depth: 0, overrideAccess: false, user, req, disableErrors: true })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND', message: 'Home not found.' } }, { status: 404 })
      const [rooms, containers, items, checklists] = await Promise.all([
        req.payload.find({ collection: 'rooms', where: { home: { equals: homeId } }, depth: 0, limit: 500, overrideAccess: false, user, req }),
        req.payload.find({ collection: 'containers', where: { home: { equals: homeId }, archived: { not_equals: true } }, depth: 1, limit: 1000, overrideAccess: false, user, req }),
        req.payload.find({ collection: 'items', where: { home: { equals: homeId } }, depth: 0, limit: 5000, overrideAccess: false, user, req }),
        req.payload.find({ collection: 'checklists', where: { home: { equals: homeId } }, depth: 1, limit: 100, overrideAccess: false, user, req }),
      ])
      return Response.json({ home, rooms: rooms.docs, containers: containers.docs, items: items.docs, checklists: checklists.docs })
    },
  },
  {
    path: '/mobile/v1/homes/:homeId/lookup/:code',
    method: 'get',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } }, { status: 401 })
      const code = normalizeCode(String(req.routeParams?.code ?? ''))
      if (code.length !== 4) return Response.json({ error: { code: 'INVALID_CODE', message: 'Enter a valid four character bin code.' } }, { status: 400 })
      const results = await req.payload.find({ collection: 'containers', where: { and: [{ home: { equals: String(req.routeParams?.homeId ?? '') } }, { code: { equals: code } }] }, depth: 1, limit: 1, overrideAccess: false, user, req })
      const container = results.docs[0]
      if (!container) return Response.json({ error: { code: 'CONTAINER_NOT_FOUND', normalizedCode: code } }, { status: 404 })
      const items = await req.payload.find({ collection: 'items', where: { container: { equals: container.id } }, depth: 0, limit: 1000, overrideAccess: false, user, req })
      return Response.json({ container, items: items.docs })
    },
  },
]
