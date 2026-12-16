import type { Endpoint } from 'payload'
import { adminOnly } from '@/access/adminOnly'
import { seedTrellisCatalog } from '@/lib/trellis/plantData'

export const seedTrellisCatalogEndpoint: Endpoint = {
  path: '/trellis/seed',
  method: 'post',
  handler: async (req) => {
    if (!adminOnly({ req })) return Response.json({ error: 'Admin required' }, { status: 403 })
    const result = await seedTrellisCatalog(req.payload, {
      includeDemoGarden: req.query.demo === '1',
    })
    return Response.json(result)
  },
}
