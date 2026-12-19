import { appleAssociation } from '@/lib/bindex/associations'

export const dynamic = 'force-dynamic'

export function GET() {
  const association = appleAssociation(process.env.BINDEX_IOS_APP_ID)
  if (!association)
    return Response.json(
      { error: 'App association is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    )
  return Response.json(association, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
