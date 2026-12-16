import type { Endpoint } from 'payload'
import { adminOnly } from '@/access/adminOnly'

export const deleteTrellisCache: Endpoint = {
  path: '/trellis/admin/clear-cache',
  method: 'post',
  handler: async (req) => {
    if (!adminOnly({ req })) return Response.json({ error: 'Admin required' }, { status: 403 })
    const result = await req.payload.delete({
      collection: 'trellis-cache',
      where: { id: { exists: true } },
      depth: 0,
      overrideAccess: true,
      req,
    })
    return Response.json({ deleted: result.docs.length, failed: result.errors.length })
  },
}
