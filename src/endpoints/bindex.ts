import { isBinEmoji, isChecklistEmoji } from '@/lib/bindex/emoji'
import { starterEndpoint } from './bindexStarter'
import type { Endpoint } from 'payload'
import { parseBinCode } from '@/lib/bindex/links'
import { normalizeCode } from '@/lib/bindex/codes'
import { mediaArchive } from './mediaArchiveZip'

const requireUser = (req: Parameters<NonNullable<Endpoint['handler']>>[0]) => req.user

export const bindexEndpoints: Endpoint[] = [
  mediaArchive,
  starterEndpoint,
  ...(['rooms', 'containers'] as const).flatMap((collection): Endpoint[] => [
    {
      path: `/mobile/v1/${collection}/:id`,
      method: 'patch',
      handler: async (req) => {
        const user = requireUser(req)
        if (!user) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 })
        const id = String(req.routeParams?.id ?? '')
        const doc = await req.payload.findByID({
          collection,
          id,
          depth: 0,
          overrideAccess: false,
          user,
          req,
          disableErrors: true,
        })
        if (!doc) return Response.json({ error: 'NOT_FOUND' }, { status: 404 })
        const body = (await req.json?.()) as {
          name?: string
          iconKey?: string
          room?: string | null
          zoneLabel?: string
        }
        if (
          !body ||
          (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim())) ||
          (body.room !== undefined && body.room !== null && typeof body.room !== 'string') ||
          (body.zoneLabel !== undefined && typeof body.zoneLabel !== 'string') ||
          (body.iconKey !== undefined && body.iconKey !== 'package' && !isBinEmoji(body.iconKey))
        )
          return Response.json({ error: 'INVALID_INPUT' }, { status: 400 })
        if (collection === 'containers' && body.room) {
          const room = await req.payload.findByID({
            collection: 'rooms',
            id: body.room,
            depth: 0,
            overrideAccess: false,
            user,
            req,
            disableErrors: true,
          })
          const homeId = (value: unknown) =>
            typeof value === 'object' && value && 'id' in value ? String(value.id) : String(value)
          if (!room || homeId(room.home) !== homeId(doc.home))
            return Response.json({ error: 'INVALID_ROOM' }, { status: 400 })
        }
        const data = {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(collection === 'containers'
            ? {
                ...(body.iconKey !== undefined ? { iconKey: body.iconKey } : {}),
                ...(body.room !== undefined ? { room: body.room || null } : {}),
                ...(body.zoneLabel !== undefined ? { zoneLabel: body.zoneLabel.trim() } : {}),
              }
            : {}),
        }
        return Response.json(
          await req.payload.update({ collection, id, data, overrideAccess: false, user, req }),
        )
      },
    },
    {
      path: `/mobile/v1/${collection}/:id`,
      method: 'delete',
      handler: async (req) => {
        const user = requireUser(req)
        if (!user) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 })
        await req.payload.delete({
          collection,
          id: String(req.routeParams?.id ?? ''),
          overrideAccess: false,
          user,
          req,
        })
        return Response.json({ ok: true })
      },
    },
  ]),

  {
    path: '/mobile/v1/homes/:homeId/checklists',
    method: 'post',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({
        collection: 'homes',
        id: homeId,
        depth: 0,
        overrideAccess: false,
        user,
        req,
        disableErrors: true,
      })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const body = (await req.json?.()) as
        | {
            title?: string
            emoji?: string
            entries?: { emoji?: string; container?: string; title?: string; checked?: boolean }[]
          }
        | undefined
      const title = typeof body?.title === 'string' ? body.title.trim() : ''
      if (body?.emoji !== undefined && !isChecklistEmoji(body.emoji))
        return Response.json({ error: { code: 'INVALID_EMOJI' } }, { status: 400 })
      if (body?.title !== undefined && !title)
        return Response.json({ error: { code: 'INVALID_TITLE' } }, { status: 400 })
      if (!title) {
        const existing = await req.payload.find({
          collection: 'checklists',
          where: { home: { equals: homeId } },
          limit: 1,
          depth: 0,
          overrideAccess: false,
          user,
          req,
        })
        if (existing.docs[0]) return Response.json(existing.docs[0])
      }
      if (body?.entries !== undefined && !Array.isArray(body.entries))
        return Response.json({ error: { code: 'INVALID_ENTRY' } }, { status: 400 })
      const entries = Array.isArray(body?.entries) ? body.entries : []
      for (const entry of entries) {
        if (
          !entry ||
          typeof entry !== 'object' ||
          Array.isArray(entry) ||
          (entry.emoji != null && !isChecklistEmoji(entry.emoji)) ||
          (entry.container !== undefined &&
            entry.container !== null &&
            typeof entry.container !== 'string') ||
          (!(typeof entry.title === 'string' && entry.title.trim()) && !entry.container)
        )
          return Response.json({ error: { code: 'INVALID_ENTRY' } }, { status: 400 })
        if (!entry.container) continue
        const bin = await req.payload.findByID({
          collection: 'containers',
          id: entry.container,
          depth: 0,
          overrideAccess: false,
          user,
          req,
          disableErrors: true,
        })
        if (!bin || (typeof bin.home === 'string' ? bin.home : bin.home.id) !== homeId)
          return Response.json({ error: { code: 'INVALID_CONTAINER' } }, { status: 400 })
      }
      const checklist = await req.payload.create({
        collection: 'checklists',
        data: {
          user: user.id,
          home: homeId,
          ...(body?.emoji !== undefined ? { emoji: body.emoji || null } : {}),
          title: title || 'Pack for the move',
          kind: title ? 'custom' : 'moving',
          entries: entries.map((e) => ({
            ...(e.emoji != null ? { emoji: e.emoji || null } : {}),
            ...(e.container ? { container: e.container } : { title: e.title!.trim() }),
            checked: false,
          })),
        },
        overrideAccess: false,
        user,
        req,
      })
      return Response.json(checklist, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/homes/:homeId/containers',
    method: 'post',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const body = (await req.json?.()) as Record<string, unknown> | undefined
      if (body?.iconKey !== undefined && body.iconKey !== 'package' && !isBinEmoji(body.iconKey))
        return Response.json({ error: 'INVALID_INPUT' }, { status: 400 })
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({
        collection: 'homes',
        id: homeId,
        depth: 0,
        overrideAccess: false,
        user,
        req,
        disableErrors: true,
      })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      if (typeof body?.name !== 'string' || !body.name.trim() || typeof body.room !== 'string')
        return Response.json({ error: 'INVALID_INPUT' }, { status: 400 })
      const location = await req.payload.findByID({
        collection: 'rooms',
        id: body.room,
        depth: 0,
        overrideAccess: false,
        user,
        req,
        disableErrors: true,
      })
      if (
        !location ||
        (typeof location.home === 'string' ? location.home : location.home.id) !== homeId
      )
        return Response.json({ error: 'INVALID_ROOM' }, { status: 400 })
      const code = normalizeCode(String(body?.code ?? ''))
      const container = await req.payload.create({
        collection: 'containers',
        data: { ...body, code: code || undefined, home: homeId, user: user.id } as never,
        overrideAccess: false,
        user,
        req,
      })
      const items = Array.isArray(body?.items)
        ? body.items
        : typeof body?.items === 'string'
          ? body.items.split(',')
          : []
      for (const entry of items) {
        const name = typeof entry === 'string' ? entry.trim() : ''
        if (name)
          await req.payload.create({
            collection: 'items',
            data: { user: user.id, home: homeId, container: container.id, name, quantity: 1 },
            overrideAccess: false,
            user,
            req,
          })
      }
      return Response.json(container, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/homes/:homeId/rooms',
    method: 'post',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const body = (await req.json?.()) as Record<string, unknown> | undefined
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({
        collection: 'homes',
        id: homeId,
        depth: 0,
        overrideAccess: false,
        user,
        req,
        disableErrors: true,
      })
      if (!home) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const room = await req.payload.create({
        collection: 'rooms',
        data: { ...body, home: homeId, user: user.id } as never,
        overrideAccess: false,
        user,
        req,
      })
      return Response.json(room, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/containers/:id/items',
    method: 'post',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const container = await req.payload.findByID({
        collection: 'containers',
        id: String(req.routeParams?.id ?? ''),
        depth: 0,
        overrideAccess: false,
        user,
        req,
        disableErrors: true,
      })
      if (!container) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      const body = (await req.json?.()) as { name?: string; quantity?: number } | undefined
      const item = await req.payload.create({
        collection: 'items',
        data: {
          user: user.id,
          home: typeof container.home === 'string' ? container.home : container.home.id,
          container: container.id,
          name: body?.name,
          quantity: body?.quantity ?? 1,
        } as never,
        overrideAccess: false,
        user,
        req,
      })
      return Response.json(item, { status: 201 })
    },
  },
  {
    path: '/mobile/v1/items/:id',
    method: 'delete',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      await req.payload.delete({
        collection: 'items',
        id: String(req.routeParams?.id ?? ''),
        overrideAccess: false,
        user,
        req,
      })
      return Response.json({ ok: true })
    },
  },
  {
    path: '/mobile/v1/checklists/:id',
    method: 'patch',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      const body = (await req.json?.()) as
        { title?: string; emoji?: string; entries?: unknown } | undefined
      if (body?.emoji !== undefined && !isChecklistEmoji(body.emoji))
        return Response.json({ error: { code: 'INVALID_EMOJI' } }, { status: 400 })
      if (body?.title !== undefined && (typeof body.title !== 'string' || !body.title.trim()))
        return Response.json({ error: { code: 'INVALID_TITLE' } }, { status: 400 })
      let entries: unknown
      if (body?.entries !== undefined) {
        if (!Array.isArray(body.entries))
          return Response.json({ error: { code: 'INVALID_ENTRY' } }, { status: 400 })
        const current = await req.payload.findByID({
          collection: 'checklists',
          id: String(req.routeParams?.id ?? ''),
          depth: 0,
          overrideAccess: false,
          user,
          req,
          disableErrors: true,
        })
        if (!current) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
        const homeId = typeof current.home === 'string' ? current.home : current.home?.id
        const normalized = [] as Record<string, unknown>[]
        for (const entry of body.entries) {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry))
            return Response.json({ error: { code: 'INVALID_ENTRY' } }, { status: 400 })
          const e = entry as Record<string, unknown>
          if (e.emoji != null && !isChecklistEmoji(e.emoji))
            return Response.json({ error: { code: 'INVALID_EMOJI' } }, { status: 400 })
          const customTitle = typeof e.title === 'string' ? e.title.trim() : ''
          if (!customTitle && !e.container)
            return Response.json({ error: { code: 'INVALID_ENTRY' } }, { status: 400 })
          if (e.container !== undefined && e.container !== null && typeof e.container !== 'string')
            return Response.json({ error: { code: 'INVALID_CONTAINER' } }, { status: 400 })
          if (e.container) {
            const bin = await req.payload.findByID({
              collection: 'containers',
              id: String(e.container),
              depth: 0,
              overrideAccess: false,
              user,
              req,
              disableErrors: true,
            })
            if (!bin || (typeof bin.home === 'string' ? bin.home : bin.home.id) !== homeId)
              return Response.json({ error: { code: 'INVALID_CONTAINER' } }, { status: 400 })
          }
          normalized.push({
            ...(e.id ? { id: e.id } : {}),
            ...(e.emoji != null ? { emoji: e.emoji || null } : {}),
            ...(e.container ? { container: e.container } : { title: customTitle }),
            ...(e.checkedAt ? { checkedAt: e.checkedAt } : {}),
            ...(e.note ? { note: e.note } : {}),
            checked: e.checked === true,
          })
        }
        entries = normalized
      }
      const checklist = await req.payload.update({
        collection: 'checklists',
        id: String(req.routeParams?.id ?? ''),
        data: {
          ...(body?.title !== undefined ? { title: body.title.trim() } : {}),
          ...(body?.emoji !== undefined ? { emoji: body.emoji || null } : {}),
          ...(body?.entries !== undefined ? { entries: entries as never } : {}),
        },
        overrideAccess: false,
        user,
        req,
      })
      return Response.json(checklist)
    },
  },
  {
    path: '/mobile/v1/checklists/:id',
    method: 'delete',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user) return Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 })
      await req.payload.delete({
        collection: 'checklists',
        id: String(req.routeParams?.id ?? ''),
        overrideAccess: false,
        user,
        req,
      })
      return Response.json({ ok: true })
    },
  },
  {
    path: '/mobile/v1/homes',
    method: 'get',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user)
        return Response.json(
          { error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } },
          { status: 401 },
        )
      const homes = await req.payload.find({
        collection: 'homes',
        where: { user: { equals: user.id } },
        depth: 0,
        pagination: false,
        sort: 'createdAt',
        overrideAccess: false,
        user,
        req,
      })
      return Response.json(homes)
    },
  },
  {
    path: '/mobile/v1/homes/:homeId',
    method: 'get',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user)
        return Response.json(
          { error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } },
          { status: 401 },
        )
      const homeId = String(req.routeParams?.homeId ?? '')
      const home = await req.payload.findByID({
        collection: 'homes',
        id: homeId,
        depth: 0,
        overrideAccess: false,
        user,
        req,
        disableErrors: true,
      })
      if (!home)
        return Response.json(
          { error: { code: 'NOT_FOUND', message: 'Home not found.' } },
          { status: 404 },
        )
      const [rooms, containers, items, checklists] = await Promise.all([
        req.payload.find({
          collection: 'rooms',
          where: { home: { equals: homeId } },
          depth: 0,
          limit: 500,
          overrideAccess: false,
          user,
          req,
        }),
        req.payload.find({
          collection: 'containers',
          where: { home: { equals: homeId }, archived: { not_equals: true } },
          depth: 1,
          limit: 1000,
          overrideAccess: false,
          user,
          req,
        }),
        req.payload.find({
          collection: 'items',
          where: { home: { equals: homeId } },
          depth: 0,
          limit: 5000,
          overrideAccess: false,
          user,
          req,
        }),
        req.payload.find({
          collection: 'checklists',
          where: { home: { equals: homeId } },
          depth: 1,
          limit: 100,
          overrideAccess: false,
          user,
          req,
        }),
      ])
      return Response.json({
        home,
        rooms: rooms.docs,
        containers: containers.docs,
        items: items.docs,
        checklists: checklists.docs,
      })
    },
  },
  {
    path: '/mobile/v1/homes/:homeId/lookup/:code',
    method: 'get',
    handler: async (req) => {
      const user = requireUser(req)
      if (!user)
        return Response.json(
          { error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } },
          { status: 401 },
        )
      const code = parseBinCode(String(req.routeParams?.code ?? ''))
      if (!code)
        return Response.json(
          { error: { code: 'INVALID_CODE', message: 'Enter a valid four character bin code.' } },
          { status: 400 },
        )
      const results = await req.payload.find({
        collection: 'containers',
        where: {
          and: [
            { home: { equals: String(req.routeParams?.homeId ?? '') } },
            { code: { equals: code } },
          ],
        },
        depth: 1,
        limit: 1,
        overrideAccess: false,
        user,
        req,
      })
      const container = results.docs[0]
      if (!container)
        return Response.json(
          { error: { code: 'CONTAINER_NOT_FOUND', normalizedCode: code } },
          { status: 404 },
        )
      const items = await req.payload.find({
        collection: 'items',
        where: { container: { equals: container.id } },
        depth: 0,
        limit: 1000,
        overrideAccess: false,
        user,
        req,
      })
      return Response.json({ container, items: items.docs })
    },
  },
]
