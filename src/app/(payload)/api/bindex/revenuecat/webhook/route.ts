import { mapRevenueCatEventToEntitlement } from '@/lib/bindex/accountCheckout'
import config from '@payload-config'
import { getPayload } from 'payload'
import { hasLifetime, lifetimeProduct } from '@/lib/bindex/revenuecat'
import { revenuecatWebhookInput } from '@/lib/bindex/schema'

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
  const environment = process.env.REVENUECAT_ENVIRONMENT === 'SANDBOX' ? 'SANDBOX' : 'PRODUCTION'
  if (event.environment !== environment) return Response.json({ synced: false })
  const legacy = ['bindex_monthly_299', 'bindex_annual_2499', 'bindex_lifetime_5999'].includes(
    event.product_id ?? '',
  )
  if (
    !legacy &&
    (event.product_id !== lifetimeProduct ||
      !['NON_RENEWING_PURCHASE', 'CANCELLATION', 'EXPIRATION', 'REFUND_REVERSED'].includes(
        event.type,
      ))
  )
    return Response.json({ synced: false })
  const payload = await getPayload({ config })

  const users = await payload.find({
    collection: 'users',
    where: {
      or: [
        { revenuecatId: { equals: event.app_user_id } },
        ...(/^[a-f0-9]{24}$/i.test(event.app_user_id)
          ? [{ id: { equals: event.app_user_id } }]
          : []),
      ],
    },
    limit: 2,
    depth: 0,
    overrideAccess: true,
  })

  const user = users.docs[0]
  if (
    !user ||
    users.docs.length !== 1 ||
    (user.revenuecatId && user.revenuecatId !== event.app_user_id)
  ) {
    return Response.json({ synced: false, reason: 'USER_NOT_FOUND' }, { status: 200 })
  }

  if (legacy) {
    if (
      user.entitlements?.tier === 'lifetime' ||
      (user.entitlements?.tier === 'pro' && user.entitlements.source !== 'revenuecat') ||
      ![
        'INITIAL_PURCHASE',
        'RENEWAL',
        'UNCANCELLATION',
        'CANCELLATION',
        'EXPIRATION',
        'NON_RENEWING_PURCHASE',
      ].includes(event.type)
    )
      return Response.json({ synced: false })
    const entitlements = mapRevenueCatEventToEntitlement(event)
    if (
      (entitlements.tier === 'pro' && !entitlements.expiresAt) ||
      (entitlements.tier === 'free' && event.type !== 'EXPIRATION')
    )
      return Response.json({ synced: false })
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { revenuecatId: event.app_user_id, entitlements },
      overrideAccess: true,
    })
    return Response.json({ synced: true, tier: entitlements.tier })
  }
  const key = process.env.REVENUECAT_SECRET_API_KEY?.trim()
  if (!key) return new Response(null, { status: 503 })
  // Read current state so retries and out-of-order notifications cannot restore refunded purchases.
  const response = await fetch(
    'https://api.revenuecat.com/v1/subscribers/' + encodeURIComponent(event.app_user_id),
    {
      headers: {
        Authorization: 'Bearer ' + key,
        ...(environment === 'SANDBOX' ? { 'X-Is-Sandbox': 'true' } : {}),
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    },
  )
  if (!response.ok) return new Response(null, { status: 503 })
  const active = hasLifetime(await response.json())
  const previous = user.entitlements
  if (
    (!active && (previous?.source !== 'revenuecat' || previous.tier !== 'lifetime')) ||
    (active && previous?.tier === 'lifetime')
  )
    return Response.json({ synced: false })
  const entitlements = {
    tier: active ? ('lifetime' as const) : ('free' as const),
    source: 'revenuecat' as const,
    expiresAt: null,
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
