'use client'

import React, { useState } from 'react'
import { SyncBusinessProfilesAllButton } from '@/components/Admin/SyncBusinessProfilesAllButton'
type StatusTone = 'default' | 'error' | 'success'

type StatusItem = {
  message: string
  tone: StatusTone
}

export const DashboardToolbar: React.FC = () => {
  const [syncStatus, setSyncStatus] = useState<StatusItem | null>(null)

  const statusItems: Array<{ key: string; message: string; tone: StatusTone }> = []

  if (syncStatus?.message) {
    statusItems.push({ key: 'sync', ...syncStatus })
  }
  return (
    <div className="before-dashboard__toolbar">
      <div aria-label="Admin actions" className="before-dashboard__toolbar-actions" role="toolbar">
        <SyncBusinessProfilesAllButton
          buttonMargin={false}
          onStatusChange={({ message, status }) => {
            if (!message) {
              setSyncStatus(null)
              return
            }
            setSyncStatus({
              message,
              tone: status === 'failed' ? 'error' : status === 'success' ? 'success' : 'default',
            })
          }}
          showMessage={false}
        />
      </div>
      {statusItems.length > 0 ? (
        <div className="before-dashboard__toolbar-status" role="status">
          {statusItems.map((item) => (
            <p
              key={item.key}
              className={[
                'before-dashboard__toolbar-message',
                item.tone === 'success' && 'before-dashboard__toolbar-message--ok',
                item.tone === 'error' && 'before-dashboard__toolbar-message--failed',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {item.message}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  )
}
