import config from '@payload-config'
import {
  commitTransaction,
  createLocalReq,
  getPayload,
  initTransaction,
  killTransaction,
} from 'payload'
import { z } from 'zod'
import { checkoutConfig, inviteEmail } from '@/lib/bindex/accountCheckout'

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
    context: { bindexSignup: true },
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

export async function DELETE(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user || user.collection !== 'users')
    return Response.json({ error: 'Please sign in again.' }, { status: 401 })

  const body = z
    .strictObject({ password: z.string().min(1).max(1024) })
    .safeParse(await request.json().catch(() => null))
  if (!body.success)
    return Response.json({ error: 'Enter your current password.' }, { status: 400 })

  const login = await payload
    .login({
      collection: 'users',
      data: { email: user.email, password: body.data.password },
      overrideAccess: false,
      depth: 0,
    })
    .catch(() => null)
  if (login?.user?.id !== user.id)
    return Response.json(
      { error: 'Unable to verify your password. Please try again.' },
      { status: 403 },
    )
  if (login.user.roleNames?.length !== 1 || login.user.roleNames[0] !== 'Customer')
    return Response.json(
      { error: 'Contact your server administrator to remove a staff account.' },
      { status: 403 },
    )

  const req = await createLocalReq({ user, context: { deletingBindexAccount: true } }, payload)
  const transaction = await initTransaction(req)
  try {
    // Customers cannot delete users through the CMS. Only remove this verified identity.
    for (const collection of [
      'checklists',
      'items',
      'containers',
      'rooms',
      'homes',
      'media',
    ] as const) {
      const result = await payload.delete({
        collection,
        where:
          collection === 'media'
            ? { bindexUploader: { equals: user.id } }
            : { user: { equals: user.id } },
        req,
        depth: 0,
        overrideAccess: true,
      })
      if (result.errors.length) throw new Error('Incomplete account cleanup')
    }
    await payload.delete({ collection: 'users', id: user.id, req, overrideAccess: true })
    if (transaction) await commitTransaction(req)
    return Response.json({ ok: true })
  } catch {
    if (transaction) await killTransaction(req)
    return Response.json({ error: 'Account deletion failed. Please try again.' }, { status: 500 })
  }
}
