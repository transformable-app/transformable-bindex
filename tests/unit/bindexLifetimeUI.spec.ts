import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import PricingPage from '@/app/(frontend)/pricing/page'
import { GalleryWorkspace } from '@/components/Bindex/GalleryWorkspace'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('shows the introductory price and checkout without photo retention claims', async () => {
  render(await PricingPage({ searchParams: Promise.resolve({}) }))
  expect(screen.getByText('$19.99')).toBeTruthy()
  expect(screen.queryByText(/photos|media file|one year after upload/i)).toBeNull()
  expect(screen.getByRole('link', { name: 'Get lifetime access' }).getAttribute('href')).toBe(
    '/api/bindex/checkout',
  )
})

it.each([6, null])('preserves inventory export without a media archive with bin limit %s', async (limit) => {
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
  expect(screen.getByRole('button', { name: /Export inventory \(JSON\)/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /media archive/i })).toBeNull()
  expect(Boolean(screen.queryByText(/introductory offer/))).toBe(limit !== null)
  expect(screen.queryByText(/deleted one year after upload/i)).toBeNull()
})
