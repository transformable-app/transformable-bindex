// @vitest-environment node
import { expect, it } from 'vitest'
import { mobileEndpoints } from '@/endpoints/mobile'
import { lifetimeProduct } from '@/lib/bindex/revenuecat'

const me = mobileEndpoints.find((endpoint) => endpoint.path === '/mobile/v1/me')!.handler

it.each([
  [undefined, 'owner'],
  ['', 'owner'],
  ['   ', 'owner'],
  ['mapped', 'mapped'],
])(
  'returns the authenticated billing identity and approved products for mapping %s',
  async (revenuecatId, expected) => {
    const user = { id: 'owner', collection: 'users', revenuecatId }
    const response = await me({ user } as never)
    expect(response.headers.get('cache-control')).toContain('no-store')
    expect(await response.json()).toMatchObject({
      revenuecatId: expected,
      lifetimeProducts: expect.arrayContaining([lifetimeProduct]),
    })
  },
)

it('requires authentication to read the billing identity', async () => {
  expect((await me({} as never)).status).toBe(401)
})
