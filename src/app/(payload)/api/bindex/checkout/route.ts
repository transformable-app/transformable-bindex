import config from '@payload-config'
import { getPayload } from 'payload'
import { purchaseURL } from '@/lib/bindex/revenuecat'

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  const redirect = (location: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: location, 'Cache-Control': 'private, no-store' },
    })
  if (user?.collection !== 'users') return redirect('/?upgrade=lifetime')
  if (user.entitlements?.tier === 'lifetime') return redirect('/pricing?checkout=owned')
  const url = purchaseURL(process.env.REVENUECAT_PURCHASE_LINK, user.revenuecatId || user.id)
  if (
    !url ||
    !process.env.REVENUECAT_WEBHOOK_SECRET?.trim() ||
    !process.env.REVENUECAT_SECRET_API_KEY?.trim()
  )
    return redirect('/pricing?checkout=unavailable')
  return redirect(url)
}
