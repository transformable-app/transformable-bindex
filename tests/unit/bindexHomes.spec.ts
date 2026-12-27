import React from 'react'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { GalleryWorkspace } from '@/components/Bindex/GalleryWorkspace'
import { Homes, Items } from '@/collections/Bindex'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('loads the saved home, switches inventories and manages homes without losing the active selection', async () => {
  vi.stubGlobal('matchMedia', () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  let docs = [
    { id: 'a', name: 'First' },
    { id: 'b', name: 'Second' },
  ]
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', { setItem: store.set.bind(store), getItem: store.get.bind(store) })
  localStorage.setItem('bindex:home:owner', 'b')
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const id = path.split('/').pop()
    let result: unknown
    if (path === '/api/users/me') result = { user: { id: 'owner' } }
    else if (path.endsWith('/start')) result = { limit: null }
    else if (path.endsWith('/v1/homes')) result = { docs }
    else if (init.method === 'POST') {
      const doc = { id: 'c', name: JSON.parse(String(init.body)).name }
      docs.push(doc)
      result = { doc }
    } else if (init.method === 'PATCH') {
      const doc = docs.find((h) => h.id === id)!
      doc.name = JSON.parse(String(init.body)).name
      result = { doc }
    } else if (init.method === 'DELETE') {
      docs = docs.filter((h) => h.id !== id)
      result = {}
    } else
      result = {
        home: docs.find((h) => h.id === id),
        rooms: [],
        containers: [{ id, code: '4K9M', name: 'Bin ' + id }],
        items: [],
        checklists: [],
      }
    return Response.json(result)
  })
  render(React.createElement(GalleryWorkspace))
  await screen.findByText('Bin b')
  fireEvent.change(screen.getByLabelText('Active home'), { target: { value: 'a' } })
  await screen.findByText('Bin a')
  expect(screen.queryByText('Bin b')).toBeNull()
  expect(localStorage.getItem('bindex:home:owner')).toBe('a')
  vi.stubGlobal('prompt', vi.fn().mockReturnValueOnce('Third').mockReturnValueOnce('Cabin'))
  fireEvent.click(screen.getByText('+ Add home'))
  await screen.findByText('Bin c')
  fireEvent.click(screen.getByText('Rename home'))
  await screen.findByText('Cabin')
  vi.stubGlobal('confirm', () => true)
  fireEvent.click(screen.getByText('Delete home'))
  await waitFor(() => expect(screen.queryByText('Bin c')).toBeNull())
  await screen.findByText('Bin a')
  expect(docs.map((h) => h.id)).toEqual(['a', 'b'])
})

it('scopes every cascading delete by both owner and home', async () => {
  const remove = vi.fn().mockResolvedValue({ errors: [] })
  const req = { payload: { delete: remove } }
  await Homes.hooks!.afterDelete![0]({ req, doc: { id: 'a', user: { id: 'owner' } } } as never)
  expect(remove.mock.calls.map(([args]) => args.collection)).toEqual([
    'checklists',
    'items',
    'containers',
    'rooms',
  ])
  for (const [args] of remove.mock.calls) {
    expect(args.req).toBe(req)
    expect(args.where).toEqual({ home: { equals: 'a' }, user: { equals: 'owner' } })
  }
})

const validateItem = Items.hooks!.beforeValidate![1]

it.each([{ home: 'b' }, { user: 'other' }])('rejects direct reassignment of %o', async (data) => {
  const originalDoc = { home: 'a', user: 'owner' }
  await expect(
    validateItem({ req: {}, collection: Items, originalDoc, operation: 'update', data } as never),
  ).rejects.toThrow('Inventory must stay in its original home.')
})

it('accepts only containers belonging to the same owner and home', async () => {
  const count = vi
    .fn()
    .mockResolvedValueOnce({ totalDocs: 0 })
    .mockResolvedValueOnce({ totalDocs: 1 })
  const req = { payload: { count } }
  const originalDoc = { home: { id: 'a' }, user: { id: 'owner' } }
  const update = (container: string) =>
    validateItem({
      req,
      collection: Items,
      originalDoc,
      operation: 'update',
      data: { container },
    } as never)

  await expect(update('foreign')).rejects.toThrow('Choose inventory from this home.')
  expect(count).toHaveBeenCalledWith({
    collection: 'containers',
    req,
    where: { id: { in: ['foreign'] }, home: { equals: 'a' }, user: { equals: 'owner' } },
  })
  await expect(update('local')).resolves.toEqual({ container: 'local' })
})

it('checks home ownership before creating an item', async () => {
  const findByID = vi
    .fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ user: 'other' })
    .mockResolvedValueOnce({ user: { id: 'owner' } })
  const req = { payload: { findByID } }
  const data = { home: 'a', user: 'owner' }
  const create = () => validateItem({ req, collection: Items, operation: 'create', data } as never)

  await expect(create()).rejects.toThrow('Invalid home.')
  await expect(create()).rejects.toThrow('Invalid home.')
  await expect(create()).resolves.toEqual(data)
  expect(findByID).toHaveBeenCalledWith(
    expect.objectContaining({ collection: 'homes', id: 'a', req }),
  )
})
