import type { UserEntitlements } from './pricing'

export class MobileError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

export type MobileSession = {
  codePrefix?: string
  revenuecatId?: string
  lifetimeProducts?: string[]
  id: string
  email: string
  name: string | null
  roleNames: string[]
  entitlements: UserEntitlements
  isPro: boolean
}

export function bindex(
  base: string,
  token: () => Promise<string> = async () => '',
  onUnauthorized?: () => void,
) {
  const origin = base.replace(/\/+$/, '')

  async function req<T = unknown>(
    path: string,
    opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<T> {
    const auth = await token()
    const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData
    const res = await fetch(`${origin}${path}`, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers: {
        ...(isForm ? {} : opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth ? { Authorization: `JWT ${auth}` } : {}),
        ...opts.headers,
      },
      body: isForm
        ? (opts.body as FormData)
        : opts.body !== undefined
          ? JSON.stringify(opts.body)
          : undefined,
    })

    if (res.status === 401) {
      onUnauthorized?.()
    }

    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as {
        error?: { code?: string; message?: string } | string
        message?: string
      } | null
      const code =
        (typeof err?.error === 'object' ? err.error?.code : err?.error) ||
        err?.message ||
        `HTTP_${res.status}`
      throw new MobileError(res.status, code)
    }

    return res.json() as Promise<T>
  }

  return {
    config: () =>
      req<{ apiVersion: string; capabilities: Record<string, boolean> }>('/api/mobile/v1/config'),
    login: (email: string, password: string) =>
      req<{ token: string; user: { id: string; email: string } }>('/api/users/login', {
        method: 'POST',
        body: { email, password },
      }),
    me: () => req<MobileSession>('/api/mobile/v1/me'),
    updateCodePrefix: (id: string, codePrefix: string) =>
      req<{ doc: { codePrefix: string } }>('/api/users/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { codePrefix },
      }),
    uploadMedia: (form: FormData) =>
      req<{ id: string; url?: string | null }>('/api/mobile/v1/media', {
        method: 'POST',
        body: form,
      }),
  }
}
