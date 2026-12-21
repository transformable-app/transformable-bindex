import { z } from 'zod'

export const lifetimeProduct = 'bindex_lifetime_1999'
export const lifetimeEntitlement = 'bindex_lifetime'

export function purchaseURL(link: string | undefined, id: string) {
  if (!link || !/^https:\/\/pay\.rev\.cat\/[\w-]+\/?$/.test(link)) return null
  return link.replace(/\/$/, '') + '/' + encodeURIComponent(id)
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
  return grant.product_identifier === lifetimeProduct && grant.expires_date === null
}
