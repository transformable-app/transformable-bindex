import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import PricingPage from '@/app/(frontend)/pricing/page'
import { GalleryWorkspace } from '@/components/Bindex/GalleryWorkspace'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('shows the introductory price, checkout and retention terms together', async () => {
  render(await PricingPage({ searchParams: Promise.resolve({}) }))
  expect(screen.getByText('$19.99')).toBeTruthy()
  expect(screen.getByText(/On both plans/).textContent).toContain('one year')
  expect(screen.getByRole('link', { name: 'Get lifetime access' }).getAttribute('href')).toBe(
    '/api/bindex/checkout',
  )
})

it.each([6, null])('offers a media archive in settings with bin limit %s', async (limit) => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      Response.json(
        url.endsWith('users/me')
          ? { user: { id: 'a', email: 'account@example.org' } }
          : url.endsWith('/start')
            ? { limit }
            : { docs: [] },
      ),
    ),
  )
  render(React.createElement(GalleryWorkspace))
  await screen.findByText('account@example.org')
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  expect(screen.getByRole('button', { name: /Download media archive/ })).toBeTruthy()
  expect(Boolean(screen.queryByText(/introductory offer/))).toBe(limit !== null)
  expect(screen.getByText(/Media is deleted one year/)).toBeTruthy()
})
