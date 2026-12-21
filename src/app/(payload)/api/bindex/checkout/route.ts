import config from '@payload-config'
import { getPayload } from 'payload'
import { purchaseURL, revenueCatSettings } from '@/lib/bindex/revenuecat'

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
  const { link, secret, key, environment } = revenueCatSettings()
  const url = purchaseURL(link, user.revenuecatId || user.id)
  const unavailable = (code: string, setting: string) => {
    console.error('[Bindex checkout]', code, setting)
    return redirect('/pricing?checkout=unavailable&ref=' + code)
  }
  if (!link) return unavailable('RC01', 'Missing REVENUECAT_PURCHASE_LINK')
  if (!url) return unavailable('RC02', 'Invalid REVENUECAT_PURCHASE_LINK or customer ID')
  if (environment !== 'SANDBOX' && new URL(url).pathname.startsWith('/sandbox/'))
    return unavailable('RC05', 'Sandbox purchase link configured for production')
  if (!secret) return unavailable('RC03', 'Missing REVENUECAT_WEBHOOK_SECRET')
  if (!key) return unavailable('RC04', 'Missing REVENUECAT_SECRET_API_KEY')
  return redirect(url)
}
