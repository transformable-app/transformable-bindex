import config from '@payload-config'
import { getPayload } from 'payload'
import { mapRevenueCatEventToEntitlement } from '@/lib/trellis/accountCheckout'
import { revenuecatWebhookInput } from '@/lib/trellis/schema'

export async function POST(request: Request) {
  const secret = process.env.REVENUECAT_WEBHOOK_SECRET?.trim()
  if (!secret) {
    return new Response(null, { status: 503 })
  }

  const authHeader = request.headers.get('authorization')?.trim()
  if (authHeader !== `Bearer ${secret}` && authHeader !== secret) {
    return new Response(null, { status: 401 })
  }

  const rawBody = await request.json().catch(() => null)
  const parsed = revenuecatWebhookInput.safeParse(rawBody)
  if (!parsed.success) {
    return Response.json({ error: 'Invalid RevenueCat webhook payload' }, { status: 400 })
  }

  const { event } = parsed.data
  const entitlements = mapRevenueCatEventToEntitlement(event)
  const payload = await getPayload({ config })

  const users = await payload.find({
    collection: 'users',
    where: {
      or: [
        { revenuecatId: { equals: event.app_user_id } },
        { id: { equals: event.app_user_id } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  const user = users.docs[0]
  if (!user) {
    return Response.json({ synced: false, reason: 'USER_NOT_FOUND' }, { status: 200 })
  }

  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      revenuecatId: event.app_user_id,
      entitlements,
    },
    overrideAccess: true,
  })

  return Response.json({ synced: true, tier: entitlements.tier })
}
