import type { PayloadRequest } from 'payload'
import { expect, it, vi } from 'vitest'
import { bindexEndpoints } from '@/endpoints/bindex'

const lookup = bindexEndpoints.find(
  (e) => e.path === '/mobile/v1/homes/:homeId/lookup/:code',
)!.handler

function request(code: string) {
  return {
    user: { id: 'owner' },
    routeParams: { homeId: 'home', code },
    payload: { find: vi.fn().mockResolvedValue({ docs: [] }) },
  }
}

it.each(['abc', 'arbitrary4K9M', 'https://evil.test/bin/BX-4K9M'])(
  'rejects invalid lookup input %s before querying inventory',
  async (code) => {
    const req = request(code)
    const response = await lookup(req as unknown as PayloadRequest)
    expect(response.status).toBe(400)
    expect(req.payload.find).not.toHaveBeenCalled()
  },
)

it.each(['4k9m', 'LA-4K9M', 'bindex://bin/LA-4K9M', 'https://bindex.formable.app/bin/LA-4K9M'])(
  'looks up %s within the requested home with access checks',
  async (code) => {
    const req = request(code)
    const response = await lookup(req as unknown as PayloadRequest)
    expect(response.status).toBe(404)
    expect(req.payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'containers',
        req,
        user: req.user,
        overrideAccess: false,
        where: { and: [{ home: { equals: 'home' } }, { code: { equals: '4K9M' } }] },
      }),
    )
  },
)
