'use client'

import { useAuth } from '@payloadcms/ui'
import React, { useState } from 'react'
import { checkRole } from '@/access/utilities'
import { ClearTrellisCache } from '@/components/Admin/DeleteTrellisCache'
import { SeedTrellisButton } from '@/components/Admin/SeedTrellisButton'
import { SyncBusinessProfilesAllButton } from '@/components/Admin/SyncBusinessProfilesAllButton'
import { LoadPlantLibraryButton } from '@/components/Admin/LoadPlantLibraryButton'

const CATALOG_IDLE_HINT =
  'Seed or refresh the 50+ plant library, plant families, USDA zones, and seasonal task templates.'

type StatusTone = 'default' | 'error' | 'success'

type StatusItem = {
  message: string
  tone: StatusTone
}

export const DashboardToolbar: React.FC = () => {
  const { user } = useAuth()
  const isAdmin = checkRole(['Admin'], user)

  const [seedStatus, setSeedStatus] = useState<StatusItem | null>(null)
  const [cacheStatus, setCacheStatus] = useState<StatusItem | null>(null)
  const [syncStatus, setSyncStatus] = useState<StatusItem | null>(null)
  const [aiStatus, setAiStatus] = useState<StatusItem | null>(null)

  const statusItems: Array<{ key: string; message: string; tone: StatusTone }> = []

  if (seedStatus?.message) {
    statusItems.push({ key: 'seed', ...seedStatus })
  }
  if (cacheStatus?.message) {
    statusItems.push({ key: 'cache', ...cacheStatus })
  }
  if (syncStatus?.message) {
    statusItems.push({ key: 'sync', ...syncStatus })
  }
  if (aiStatus?.message) statusItems.push({ key: 'ai', ...aiStatus })

  const showCatalogHint = isAdmin && statusItems.length === 0

  return (
    <div className="before-dashboard__toolbar">
      <div aria-label="Admin actions" className="before-dashboard__toolbar-actions" role="toolbar">
        <SeedTrellisButton
          buttonMargin={false}
          onStatusChange={setSeedStatus}
          showStatus={false}
        />
        <LoadPlantLibraryButton onStatusChange={setAiStatus} />
        <ClearTrellisCache
          buttonMargin={false}
          onStatusChange={setCacheStatus}
          showStatus={false}
        />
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
      {statusItems.length > 0 || showCatalogHint ? (
        <div className="before-dashboard__toolbar-status" role="status">
          {showCatalogHint ? (
            <p className="before-dashboard__toolbar-message before-dashboard__toolbar-message--muted">
              {CATALOG_IDLE_HINT}
            </p>
          ) : (
            statusItems.map((item) => (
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
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}
