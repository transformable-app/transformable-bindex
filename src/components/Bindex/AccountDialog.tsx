import { useEffect, useRef, useState } from 'react'
import { LogIn, UserPlus, X } from 'lucide-react'
import { api } from './account'

export function AccountDialog({ signup, close }: { signup: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [creating, setCreating] = useState(signup)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim().toLowerCase()
    const password = String(form.get('password'))
    setBusy(true)
    setError('')
    let registered = false
    try {
      if (creating) {
        await api('bindex/account', { plan: 'free', name: form.get('name'), email, password })
        registered = true
        setCreating(false)
      }
      await api('users/login', { email, password })
      if (new URLSearchParams(window.location.search).get('upgrade') === 'lifetime')
        window.location.assign('/api/bindex/checkout')
      else window.location.reload()
    } catch (e) {
      setError(
        registered
          ? 'Account created. Sign in to continue.'
          : e instanceof Error
            ? e.message
            : 'Please try again.',
      )
      setBusy(false)
    }
  }
  return (
    <dialog
      className="detail-modal account-dialog"
      ref={dialog}
      aria-labelledby="account-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form className="add-form" onSubmit={submit}>
        <button className="close" aria-label="Close" type="button" disabled={busy} onClick={close}>
          <X />
        </button>
        <small className="code">BINDEX</small>
        <h2 id="account-title">{creating ? 'Create a free account' : 'Sign in'}</h2>
        {creating && (
          <label>
            Name (optional)
            <input autoComplete="name" name="name" maxLength={100} />
          </label>
        )}
        <label>
          Email
          <input type="email" name="email" autoComplete="email" required maxLength={254} />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
            minLength={creating ? 12 : undefined}
            maxLength={creating ? 128 : undefined}
          />
          {creating && 'Use at least 12 characters.'}
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {creating ? (
            <UserPlus size={17} aria-hidden="true" />
          ) : (
            <LogIn size={17} aria-hidden="true" />
          )}
          {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
        </button>
        <button
          className="account-link"
          type="button"
          disabled={busy}
          onClick={() => {
            setCreating(!creating)
            setError('')
          }}
        >
          {creating ? (
            <LogIn size={17} aria-hidden="true" />
          ) : (
            <UserPlus size={17} aria-hidden="true" />
          )}
          {creating ? 'Already have an account? Sign in' : 'Create a free account'}
        </button>
      </form>
    </dialog>
  )
}
