import { getCached, setCached } from '@/lib/trellis/cache'
import config from '@payload-config'
import { getPayload } from 'payload'
import {
  accountInvite,
  checkoutConfig,
  paidEmail,
  verifyStripe,
} from '@/lib/trellis/accountCheckout'

export async function POST(request: Request) {
  const settings = checkoutConfig()
  if (!settings) return new Response(null, { status: 503 })
  const raw = await request.text()
  if (!verifyStripe(raw, request.headers.get('stripe-signature') ?? '', settings.secret))
    return new Response(null, { status: 400 })
  const event = JSON.parse(raw)
  if (event.livemode !== !settings.link.includes('/test_'))
    return new Response(null, { status: 204 })
  const email = paidEmail(event, settings.id)
  if (!email) return new Response(null, { status: 204 })
  const payload = await getPayload({ config })
  const key = 'account-invite:' + event.data.object.id
  if (await getCached(payload, key)) return new Response(null, { status: 204 })
  const existing = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) {
    await payload.update({
      collection: 'users',
      id: existing.docs[0].id,
      data: {
        entitlements: {
          tier: 'pro',
          source: 'stripe',
        },
      },
      overrideAccess: true,
    })
  } else {
    const invite = accountInvite(email, payload.secret)
    await payload.sendEmail({
      to: email,
      subject: 'Set up your Trellis account',
      text: `Thanks for joining Trellis. Choose your password within 24 hours at ${settings.site}/#setup=${invite}`,
    })
    await setCached(payload, key, 'job', true, 7 * 86400)
  }
  return new Response(null, { status: 204 })
}
