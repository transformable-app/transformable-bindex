'use client'

import { Button, useAuth, useConfig } from '@payloadcms/ui'
import { useState } from 'react'
import { checkRole } from '@/access/utilities'

export type SeedTrellisStatus = {
  message: string
  tone: 'default' | 'error' | 'success'
}

type Props = {
  buttonMargin?: boolean
  onStatusChange?: (status: SeedTrellisStatus) => void
  showStatus?: boolean
}

export function SeedTrellisButton({
  buttonMargin = true,
  onStatusChange,
  showStatus = true,
}: Props = {}) {
  const { user } = useAuth()
  const { config } = useConfig()
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState('')
  if (!checkRole(['Admin'], user)) return null

  function updateStatus(nextMessage: string, tone: SeedTrellisStatus['tone'] = 'default') {
    setMessage(nextMessage)
    onStatusChange?.({ message: nextMessage, tone })
  }

  async function run() {
    setRunning(true)
    updateStatus('Seeding plant families, 50+ plants, USDA zones, and task templates…')
    try {
      const response = await fetch(config.routes.api + '/trellis/seed?demo=1', {
        method: 'POST',
      })
      if (!response.ok) throw new Error('Seed request failed')
      const result = (await response.json()) as {
        familiesCreated: number
        plantsCreated: number
        zonesCreated: number
        tasksCreated: number
      }
      updateStatus(
        `Trellis catalog ready: +${result.familiesCreated} families, +${result.plantsCreated} plants, +${result.zonesCreated} zones, +${result.tasksCreated} task templates.`,
        'success',
      )
    } catch {
      updateStatus('Could not seed the Trellis catalog.', 'error')
    } finally {
      setRunning(false)
    }
  }

  const button = (
    <Button margin={buttonMargin} type="button" disabled={running} onClick={run}>
      {running ? 'Seeding catalog…' : 'Seed Trellis plant catalog'}
    </Button>
  )

  if (!showStatus) return button

  return (
    <div>
      {button}
      <div role="status">{message}</div>
    </div>
  )
}
