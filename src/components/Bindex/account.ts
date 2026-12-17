import type { Checklist, Container, Home, Item, Room } from '@/payload-types'

export async function api<T>(
  url: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  const response = await fetch('/api/' + url, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    if (url === 'mobile/v1/inventory/start') {
      if (response.status === 401)
        throw new Error('Your session was not accepted for inventory setup. Sign in again.')
      if (response.status === 503)
        throw new Error('Your inventory is still being set up. Retry in a few seconds.')
      throw new Error(`Could not set up your inventory (HTTP ${response.status}).`)
    }
    if (url === 'users/login') throw new Error('Check your email and password and try again.')
    if (url === 'trellis/account')
      throw new Error(
        response.status === 409
          ? 'This email already has an account. Sign in instead.'
          : response.status === 400
            ? 'Enter a valid email and a password of at least 12 characters.'
            : 'Registration is unavailable. Please try again later.',
      )
    throw new Error(
      response.status === 401
        ? 'Your session expired. Reload to sign in.'
        : 'Unable to update your inventory. Please try again.',
    )
  }
  return response.json()
}
export const ref = (value: string | { id: string }) =>
  typeof value === 'string' ? value : value.id
export const homePath = (id: string) => 'mobile/v1/homes/' + id
export type Account = { id: string; email: string; name?: string | null }
export type Inventory = {
  home: Home
  rooms: Room[]
  containers: Container[]
  items: Item[]
  checklists: Checklist[]
}
export async function inventory() {
  const { docs } = await api<{ docs: Home[] }>('mobile/v1/homes')
  return docs.length ? api<Inventory>(homePath(docs[0].id)) : null
}
