import { describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { bindexEndpoints } from '@/endpoints/bindex'

const handler = bindexEndpoints.find(
  (e) => e.path === '/mobile/v1/homes/:homeId/checklists',
)!.handler
function request(body: unknown, binHome = 'home') {
  return {
    user: { id: 'owner' },
    routeParams: { homeId: 'home' },
    json: async () => body,
    payload: {
      findByID: vi
        .fn()
        .mockResolvedValueOnce({ id: 'home' })
        .mockResolvedValue({ id: 'bin', home: binHome }),
      find: vi.fn().mockResolvedValue({ docs: [{ id: 'existing' }] }),
      create: vi.fn().mockResolvedValue({ id: 'new-list' }),
    },
  }
}
describe('Checklist creation', () => {
  it('creates a named list even when a default list exists, with access enforced', async () => {
    const req = request({ title: 'Camping', entries: [{ container: 'bin' }] })
    const response = await handler(req as unknown as PayloadRequest)
    expect(response.status).toBe(201)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        overrideAccess: false,
        user: req.user,
        req,
        data: expect.objectContaining({
          title: 'Camping',
          entries: [{ container: 'bin', checked: false }],
        }),
      }),
    )
  })
  it('creates a list mixing custom items and bins', async () => {
    const req = request({
      title: 'Trip',
      entries: [{ title: '  Passport  ' }, { container: 'bin' }, { title: 'Passport' }],
    })
    expect((await handler(req as unknown as PayloadRequest)).status).toBe(201)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entries: [
            { title: 'Passport', checked: false },
            { container: 'bin', checked: false },
            { title: 'Passport', checked: false },
          ],
        }),
      }),
    )
  })
  it('creates list and entry emojis', async () => {
    const req = request({
      title: 'Trip',
      emoji: '🧳',
      entries: [
        { title: 'Passport', emoji: '🛂' },
        { container: 'bin', emoji: '🏕️' },
      ],
    })
    expect((await handler(req as unknown as PayloadRequest)).status).toBe(201)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          emoji: '🧳',
          entries: [
            { title: 'Passport', emoji: '🛂', checked: false },
            { container: 'bin', emoji: '🏕️', checked: false },
          ],
        }),
      }),
    )
  })
  it('rejects invalid emoji text', async () => {
    const req = request({ title: 'Trip', emoji: 'not emoji', entries: [{ title: 'Passport' }] })
    expect((await handler(req as unknown as PayloadRequest)).status).toBe(400)
    expect(req.payload.create).not.toHaveBeenCalled()
  })
  it('rejects entries without a bin or custom title', async () => {
    const req = request({ title: 'Trip', entries: [{ title: '  ' }] })
    expect((await handler(req as unknown as PayloadRequest)).status).toBe(400)
    expect(req.payload.create).not.toHaveBeenCalled()
  })
  it('preserves default-list initialization', async () => {
    const req = request({})
    expect(await (await handler(req as unknown as PayloadRequest)).json()).toEqual({
      id: 'existing',
    })
    expect(req.payload.create).not.toHaveBeenCalled()
  })
  it('rejects bins from another home', async () => {
    const req = request({ title: 'Camping', entries: [{ container: 'bin' }] }, 'other-home')
    expect((await handler(req as unknown as PayloadRequest)).status).toBe(400)
    expect(req.payload.create).not.toHaveBeenCalled()
  })
})

describe('Checklist management', () => {
  const patch = bindexEndpoints.find(
    (e) => e.path === '/mobile/v1/checklists/:id' && e.method === 'patch',
  )!.handler
  const remove = bindexEndpoints.find(
    (e) => e.path === '/mobile/v1/checklists/:id' && e.method === 'delete',
  )!.handler
  it('renames without replacing entries', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'list', title: 'Renamed' })
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'list' },
      json: async () => ({ title: ' Renamed ' }),
      payload: { update },
    }
    expect((await patch(req as unknown as PayloadRequest)).status).toBe(200)
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { title: 'Renamed' },
        overrideAccess: false,
        req,
        user: req.user,
      }),
    )
  })
  it('clears a list emoji with an empty string', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'list', emoji: null })
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'list' },
      json: async () => ({ emoji: '' }),
      payload: { update },
    }
    expect((await patch(req as unknown as PayloadRequest)).status).toBe(200)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { emoji: null } }))
  })
  it('deletes only the checklist with access enforced', async () => {
    const del = vi.fn().mockResolvedValue({})
    const req = { user: { id: 'owner' }, routeParams: { id: 'list' }, payload: { delete: del } }
    expect((await remove(req as unknown as PayloadRequest)).status).toBe(200)
    expect(del).toHaveBeenCalledExactlyOnceWith({
      collection: 'checklists',
      id: 'list',
      overrideAccess: false,
      req,
      user: req.user,
    })
  })
  it('rejects unauthenticated deletion', async () => {
    expect((await remove({} as PayloadRequest)).status).toBe(401)
  })
})

describe('Custom-only checklist backend', () => {
  const patch = bindexEndpoints.find(
    (e) => e.path === '/mobile/v1/checklists/:id' && e.method === 'patch',
  )!.handler
  it('creates custom-only lists without looking up bins', async () => {
    const req = request({ title: 'Errands', entries: [{ title: ' Buy milk ' }] })
    expect((await handler(req as unknown as PayloadRequest)).status).toBe(201)
    expect(req.payload.findByID).toHaveBeenCalledTimes(1)
    expect(req.payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ entries: [{ title: 'Buy milk', checked: false }] }),
      }),
    )
  })
  it('edits custom entries and preserves metadata without looking up bins', async () => {
    const findByID = vi.fn().mockResolvedValue({ id: 'list', home: 'home' })
    const update = vi.fn().mockResolvedValue({ id: 'list' })
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'list' },
      payload: { findByID, update },
      json: async () => ({
        entries: [
          {
            id: 'entry',
            title: ' Milk ',
            checked: true,
            emoji: '🥛',
            note: 'Store',
            checkedAt: '2026-12-18T00:00:00.000Z',
          },
        ],
      }),
    }
    expect((await patch(req as unknown as PayloadRequest)).status).toBe(200)
    expect(findByID).toHaveBeenCalledTimes(1)
    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'checklists', overrideAccess: false }),
    )
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          entries: [
            {
              id: 'entry',
              title: 'Milk',
              checked: true,
              emoji: '🥛',
              note: 'Store',
              checkedAt: '2026-12-18T00:00:00.000Z',
            },
          ],
        },
        overrideAccess: false,
      }),
    )
  })
  it.each([{ entries: 'invalid' }, { entries: [{ title: ' ' }] }])(
    'rejects malformed entries where provided: %j',
    async (body) => {
      const req = {
        user: { id: 'owner' },
        routeParams: { id: 'list' },
        json: async () => body,
        payload: { findByID: vi.fn().mockResolvedValue({ home: 'home' }), update: vi.fn() },
      }
      expect((await patch(req as unknown as PayloadRequest)).status).toBe(400)
      expect(req.payload.update).not.toHaveBeenCalled()
    },
  )
  it('rejects bins from a different home when editing', async () => {
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'list' },
      json: async () => ({ entries: [{ container: 'bin' }] }),
      payload: {
        findByID: vi
          .fn()
          .mockResolvedValueOnce({ home: 'home' })
          .mockResolvedValue({ home: 'other' }),
        update: vi.fn(),
      },
    }
    expect((await patch(req as unknown as PayloadRequest)).status).toBe(400)
    expect(req.payload.update).not.toHaveBeenCalled()
  })
  it('rejects editing an inaccessible list', async () => {
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'list' },
      json: async () => ({ entries: [] }),
      payload: { findByID: vi.fn().mockResolvedValue(null), update: vi.fn() },
    }
    expect((await patch(req as unknown as PayloadRequest)).status).toBe(404)
    expect(req.payload.update).not.toHaveBeenCalled()
  })
})
