import { androidAssociation } from '@/lib/bindex/associations'

export const dynamic = 'force-dynamic'

export function GET() {
  const association = androidAssociation(process.env.BINDEX_ANDROID_SHA256_FINGERPRINTS)
  if (!association)
    return Response.json(
      { error: 'App association is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  return Response.json(association, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
