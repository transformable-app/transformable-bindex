'use client'

import { Button, useAuth, useConfig } from '@payloadcms/ui'
import { useState } from 'react'
import { checkRole } from '@/access/utilities'

export type ClearCacheStatus = {
  message: string
  tone: 'default' | 'error' | 'success'
}

export function ClearTrellisCache({
  buttonMargin = true,
  onStatusChange,
  showStatus = true,
}: {
  buttonMargin?: boolean
  onStatusChange?: (status: ClearCacheStatus) => void
  showStatus?: boolean
} = {}) {
  const { user } = useAuth()
  const {
    config: { routes },
  } = useConfig()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (!checkRole(['Admin'], user)) return null

  function updateStatus(nextMessage: string, tone: ClearCacheStatus['tone'] = 'default') {
    setMessage(nextMessage)
    onStatusChange?.({ message: nextMessage, tone })
  }

  async function clear() {
    if (!window.confirm('Clear all cached Trellis weather and zone entries?')) return
    setBusy(true)
    updateStatus('')
    try {
      const response = await fetch(routes.api + '/trellis/admin/clear-cache', {
        method: 'POST',
      })
      if (!response.ok) throw new Error()
      const result = (await response.json()) as { deleted: number }
      updateStatus(`Cleared ${result.deleted} cache entries.`, 'success')
    } catch {
      updateStatus('Could not clear Trellis cache.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const button = (
    <Button margin={buttonMargin} type="button" buttonStyle="secondary" disabled={busy} onClick={clear}>
      {busy ? 'Clearing…' : 'Clear Trellis cache'}
    </Button>
  )

  if (!showStatus) return button

  return (
    <>
      {button}
      <span role="status">{message}</span>
    </>
  )
}
