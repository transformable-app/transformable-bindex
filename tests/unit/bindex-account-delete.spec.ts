// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { DELETE } from '@/app/(payload)/api/bindex/account/route'

const api = vi.hoisted(() => ({
  auth: vi.fn(),
  login: vi.fn(),
  delete: vi.fn(),
  rollback: vi.fn(),
  commit: vi.fn(),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({
  getPayload: async () => api,
  createLocalReq: async (opts: unknown) => opts,
  initTransaction: async () => true,
  killTransaction: api.rollback,
  commitTransaction: api.commit,
}))

const user = {
  id: 'owner',
  collection: 'users',
  email: 'review@example.com',
  roleNames: ['Customer'],
}
const remove = (body = { password: 'test' }) =>
  DELETE(
    new Request('https://example.com/api/bindex/account', {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
  )

beforeEach(() => {
  vi.resetAllMocks()
  api.auth.mockResolvedValue({ user })
  api.login.mockResolvedValue({ user })
  api.delete.mockResolvedValue({ errors: [] })
})

it('requires authentication and a verified password for the same customer', async () => {
  api.auth.mockResolvedValueOnce({ user: null })
  expect((await remove()).status).toBe(401)
  expect((await remove({ password: '' })).status).toBe(400)
  api.login
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ user: { ...user, id: 'other' } })
    .mockResolvedValueOnce({ user: { ...user, roleNames: ['Admin'] } })
  for (let i = 0; i < 3; i++) expect((await remove()).status).toBe(403)
  expect(api.delete).not.toHaveBeenCalled()
})

it('scopes cleanup to the authenticated owner and removes the user last', async () => {
  expect((await remove()).status).toBe(200)
  expect(api.delete.mock.calls.map(([arg]) => arg.collection)).toEqual([
    'checklists',
    'items',
    'containers',
    'rooms',
    'homes',
    'media',
    'users',
  ])
  for (const [arg] of api.delete.mock.calls.slice(0, -1)) {
    expect(arg.where).toEqual({
      [arg.collection === 'media' ? 'bindexUploader' : 'user']: { equals: user.id },
    })
  }
  expect(api.delete.mock.calls.at(-1)?.[0].id).toBe(user.id)
  expect(api.commit).toHaveBeenCalledOnce()
})

it('rolls back on a bulk deletion error before removing the account', async () => {
  api.delete.mockResolvedValueOnce({ errors: [{}] })
  expect((await remove()).status).toBe(500)
  expect(api.delete).toHaveBeenCalledOnce()
  expect(api.rollback).toHaveBeenCalledOnce()
})
