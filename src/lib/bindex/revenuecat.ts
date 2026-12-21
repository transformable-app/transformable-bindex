import { z } from 'zod'

export const lifetimeProduct = 'bindex_lifetime_1999'
export const lifetimeEntitlement = 'bindex_lifetime'

function readEnv(name: string) {
  return process.env[name]?.trim() || process.env[name.toLowerCase()]?.trim()
}

/** Web billing product plus optional native store product identifiers. */
export function allowedLifetimeProductIds() {
  const ids = [lifetimeProduct]
  const ios = readEnv('REVENUECAT_IOS_PRODUCT_ID')
  const android = readEnv('REVENUECAT_ANDROID_PRODUCT_ID')
  if (ios) ids.push(ios)
  if (android) ids.push(android)
  return ids
}

export function isAllowedLifetimeProduct(productId: string) {
  return allowedLifetimeProductIds().includes(productId)
}

export function purchaseURL(link: string | undefined, id: string) {
  const url = URL.parse(link?.trim() ?? '')
  if (!url || url.origin !== 'https://pay.rev.cat' || url.username || url.password || url.hash)
    return null
  // Keep the opaque token intact, including punctuation and URL escapes.
  const prefix = url.pathname.startsWith('/sandbox/') ? '/sandbox/' : '/'
  const token = url.pathname.slice(prefix.length).replace(/\/$/, '')
  if (
    !token ||
    token === 'token' ||
    token === 'sandbox' ||
    token.includes('/') ||
    /%2f|%5c/i.test(token) ||
    !id ||
    id === '.' ||
    id === '..'
  )
    return null
  url.pathname = prefix + token + '/' + encodeURIComponent(id)
  url.searchParams.delete('app_user_id')
  return url.href
}

export function revenueCatSettings() {
  return {
    link: readEnv('REVENUECAT_PURCHASE_LINK'),
    secret: readEnv('REVENUECAT_WEBHOOK_SECRET'),
    key: readEnv('REVENUECAT_SECRET_API_KEY'),
    environment:
      readEnv('REVENUECAT_ENVIRONMENT')?.toUpperCase() === 'SANDBOX' ? 'SANDBOX' : 'PRODUCTION',
  }
}

const customer = z.object({
  subscriber: z.object({
    entitlements: z.record(z.string(), z.unknown()),
  }),
})

export function hasLifetime(data: unknown) {
  const entitlement = customer.parse(data).subscriber.entitlements[lifetimeEntitlement]
  if (entitlement === undefined) return false
  const grant = z
    .object({ product_identifier: z.string(), expires_date: z.string().nullable() })
    .parse(entitlement)
  return isAllowedLifetimeProduct(grant.product_identifier) && grant.expires_date === null
}
