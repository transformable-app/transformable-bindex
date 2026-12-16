import config from '@payload-config'
import { getPayload } from 'payload'
import { z } from 'zod'
import { checkoutConfig, inviteEmail } from '@/lib/trellis/accountCheckout'

export async function GET() {
  const settings = checkoutConfig()
  if (!settings) return new Response(null, { status: 503 })
  const payload = await getPayload({ config })
  if (!(await payload.count({ collection: 'users', overrideAccess: true })).totalDocs)
    return new Response(null, { status: 503 })
  return Response.json({ url: settings.link }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const password = z.string().min(12).max(128)
  const body = z
    .union([
      z.strictObject({
        plan: z.literal('free'),
        email: z.string().trim().email().max(254).toLowerCase(),
        password,
        name: z.string().trim().max(100).optional(),
      }),
      z.object({ invite: z.string().max(2048), password }),
    ])
    .safeParse(await request.json().catch(() => null))
  if (!body.success) return new Response(null, { status: 400 })
  const payload = await getPayload({ config })
  const free = 'plan' in body.data
  const email =
    'invite' in body.data ? inviteEmail(body.data.invite, payload.secret) : body.data.email
  if (!email) return new Response(null, { status: 403 })
  const roles = await payload.find({
    collection: 'roles',
    where: { name: { equals: 'Customer' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const customer = roles.docs[0]
  if (!customer || !(await payload.count({ collection: 'users', overrideAccess: true })).totalDocs)
    return new Response(null, { status: 503 })
  if (
    (
      await payload.count({
        collection: 'users',
        where: { email: { equals: email } },
        overrideAccess: true,
      })
    ).totalDocs
  )
    return new Response(null, { status: 409 })

  await payload.create({
    collection: 'users',
    context: { trellisSignup: true },
    overrideAccess: true,
    data: {
      email,
      password: body.data.password,
      name: 'name' in body.data ? body.data.name : undefined,
      roles: [customer.id],
      entitlements: {
        tier: free ? 'free' : 'pro',
        source: free ? 'manual' : 'stripe',
      },
    },
  })
  return Response.json({ email })
}
