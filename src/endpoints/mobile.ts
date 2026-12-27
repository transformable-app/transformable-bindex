import type { Endpoint, PayloadRequest } from 'payload'
import { allowedLifetimeProductIds } from '@/lib/bindex/revenuecat'
import { APIError } from 'payload'
import { z } from 'zod'
import { isPaidEntitlement, type UserEntitlements } from '@/lib/bindex/pricing'

class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

function fail(status = 404, code = 'NOT_FOUND'): never {
  throw new Problem(status, code)
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function handle(req: PayloadRequest, action: string) {
  const { payload, user } = req

  if (action === 'config') {
    return json({
      apiVersion: '1',
      capabilities: {
        inventory: true,
        checklists: true,
      },
    })
  }

  if (!user || user.collection !== 'users') fail(401, 'SIGN_IN_REQUIRED')

  const opts = { req, user, overrideAccess: false, depth: 0 } as const
  if (action === 'me') {
    const userDoc = user as unknown as {
      name?: string | null
      roleNames?: string[]
      entitlements?: UserEntitlements
    }
    const entitlements = userDoc.entitlements ?? { tier: 'free', expiresAt: null, source: null }
    return json({
      id: user.id,
      email: user.email,
      codePrefix: user.codePrefix || 'BX',
      revenuecatId: user.revenuecatId?.trim() || String(user.id),
      lifetimeProducts: allowedLifetimeProductIds(),
      name: userDoc.name ?? null,
      roleNames: Array.isArray(userDoc.roleNames) ? userDoc.roleNames : [],
      entitlements,
      isPro: isPaidEntitlement(entitlements),
    })
  }

  if (action === 'mediaUpload') {
    const form = await req.formData?.().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) fail(400, 'FILE_REQUIRED')
    const buffer = Buffer.from(await file.arrayBuffer())
    const alt = String(form?.get('alt') || file.name || 'Inventory photo')
    const created = await payload.create({
      ...opts,
      collection: 'media',
      context: { bindexUpload: true },
      data: { alt },
      file: {
        data: buffer,
        mimetype: file.type || 'image/jpeg',
        name: file.name || 'inventory-photo.jpg',
        size: buffer.length,
      },
    })
    return json({ id: created.id, url: created.url ?? null }, 201)
  }

  fail(404, 'UNKNOWN_ACTION')
}

function wrap(action: string, method: Endpoint['method'], path: string): Endpoint {
  return {
    path,
    method,
    handler: async (req) => {
      try {
        return await handle(req, action)
      } catch (err) {
        if (err instanceof Problem) {
          return json({ error: { code: err.code } }, err.status)
        }
        if (err instanceof APIError) {
          return json(
            {
              error: {
                code: err.status === 403 ? 'FREE_TIER_LIMIT' : 'API_ERROR',
                message: err.message,
              },
            },
            err.status,
          )
        }
        if (err instanceof z.ZodError) {
          return json({ error: { code: 'VALIDATION_ERROR', issues: err.issues } }, 400)
        }
        throw err
      }
    },
  }
}

export const mobileEndpoints: Endpoint[] = [
  wrap('config', 'get', '/mobile/v1/config'),
  wrap('me', 'get', '/mobile/v1/me'),
  wrap('mediaUpload', 'post', '/mobile/v1/media'),
]
