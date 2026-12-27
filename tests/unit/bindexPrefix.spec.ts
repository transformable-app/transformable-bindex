import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { GalleryWorkspace } from '@/components/Bindex/GalleryWorkspace'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('saves a prefix on the account and shows it in both homes', async () => {
  vi.stubGlobal('matchMedia', () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() })
  const homes = [
    { id: 'a', name: 'First' },
    { id: 'b', name: 'Second' },
  ]
  const patch = vi.fn()
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    if (init.method === 'PATCH') {
      const data = JSON.parse(String(init.body))
      patch(path, data)
      return Response.json({ doc: { id: 'owner', ...data } })
    }
    if (path === '/api/users/me') return Response.json({ user: { id: 'owner' } })
    if (path.endsWith('/start')) return Response.json({ limit: null })
    if (path.endsWith('/v1/homes')) return Response.json({ docs: homes })
    const home = homes.find((h) => path.endsWith('/' + h.id))
    return Response.json({
      home,
      rooms: [],
      containers: [{ id: home?.id, name: 'Tools', code: home?.id === 'a' ? '4K9M' : '7T2P' }],
      items: [],
      checklists: [],
    })
  })
  render(React.createElement(GalleryWorkspace))
  await screen.findByText('BX-4K9M')
  fireEvent.click(screen.getByText('Settings'))
  const field = screen.getByLabelText(/prefix/i)
  fireEvent.change(field, { target: { value: 'LA--' } })
  expect(screen.getByRole('button', { name: /save prefix/i }).hasAttribute('disabled')).toBe(true)
  fireEvent.change(field, { target: { value: 'la-' } })
  fireEvent.click(screen.getByRole('button', { name: /save prefix/i }))
  await waitFor(() => expect(patch).toHaveBeenCalledWith('/api/users/owner', { codePrefix: 'LA' }))
  fireEvent.click(screen.getByText('Home'))
  await screen.findByText('LA-4K9M')
  fireEvent.change(screen.getByLabelText('Active home'), { target: { value: 'b' } })
  await screen.findByText('LA-7T2P')
})
