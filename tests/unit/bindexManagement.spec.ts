import { describe, expect, it, vi } from 'vitest'
import { bindexEndpoints } from '@/endpoints/bindex'
import { Containers, Rooms } from '@/collections/Bindex'

const endpoint = (collection: string, method: string) =>
  bindexEndpoints.find((e) => e.path === `/mobile/v1/${collection}/:id` && e.method === method)!
    .handler

describe('room and bin management', () => {
  it('requires authentication for every management route', async () => {
    for (const collection of ['rooms', 'containers'])
      for (const method of ['patch', 'delete']) {
        const result = await endpoint(collection, method)({ routeParams: { id: 'bin' } } as never)
        expect(result.status).toBe(401)
      }
  })
  it('rejects moving a bin into another home', async () => {
    const update = vi.fn()
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'bin' },
      json: async () => ({ room: 'other-room' }),
      payload: {
        findByID: vi
          .fn()
          .mockResolvedValueOnce({ id: 'bin', home: 'home' })
          .mockResolvedValueOnce({ id: 'other-room', home: 'other-home' }),
        update,
      },
    }
    const response = await endpoint('containers', 'patch')(req as never)
    expect(response.status).toBe(400)
    expect(update).not.toHaveBeenCalled()
    expect(req.payload.findByID).toHaveBeenCalledWith(
      expect.objectContaining({ overrideAccess: false, user: req.user, req }),
    )
  })
  it('whitelists mutable fields and enforces access on updates', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'bin' })
    const req = {
      user: { id: 'owner' },
      routeParams: { id: 'bin' },
      json: async () => ({ name: ' Updated ', user: 'attacker', home: 'other' }),
      payload: { findByID: vi.fn().mockResolvedValue({ id: 'bin', home: 'home' }), update },
    }
    await endpoint('containers', 'patch')(req as never)
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { name: 'Updated' },
        overrideAccess: false,
        user: req.user,
        req,
      }),
    )
  })
  it('unassigns bins when deleting rooms', async () => {
    const req = { payload: { update: vi.fn() } }
    await Rooms.hooks!.beforeDelete![0]({ id: 'room', req } as never)
    expect(req.payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'containers', data: { room: null }, req }),
    )
  })
  it('deletes contents and removes checklist references with the same request', async () => {
    const req = {
      payload: {
        delete: vi.fn(),
        find: vi
          .fn()
          .mockResolvedValue({
            docs: [
              {
                id: 'list',
                entries: [{ container: 'bin' }, { container: 'keep' }, { title: 'Custom' }],
              },
            ],
          }),
        update: vi.fn(),
      },
    }
    await Containers.hooks!.beforeDelete![0]({ id: 'bin', req } as never)
    expect(req.payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'items',
        where: { container: { equals: 'bin' } },
        req,
      }),
    )
    expect(req.payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { entries: [{ container: 'keep' }, { title: 'Custom' }] },
        req,
      }),
    )
  })
})
