import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import { useSession } from '@/auth/AuthProvider'
import { useServer } from '@/config/ServerProvider'
import { createApiClient } from '@/lib/api'
import { cacheKeys, cacheStorage } from '@/cache/cacheStorage'
import { isTransientError } from '@/cache/network'
import { offlineQueue } from '@/cache/offlineQueue'
import bundledDemoJson from '@web/lib/trellis/demoSnapshot.json'
import type { DemoSnapshot } from '@web/lib/trellis/demoGarden'
import type {
  TrellisBed,
  TrellisGarden,
  TrellisJournalEntry,
  TrellisPlant,
  TrellisPlanting,
  TrellisReminder,
  TrellisSeedItem,
} from '@web/lib/trellis/client'
import type { CalendarRow } from '@web/lib/trellis/calendar'
import { PLANTS_SEED } from '@web/lib/trellis/plantCatalog'

const bundledDemo = bundledDemoJson as unknown as DemoSnapshot

export type GardenTask = {
  id: string
  title: string
  type: 'seed-start' | 'sow' | 'harvest' | 'water' | 'task'
  dueDate: string
  completed: boolean
}

type GardenContextValue = {
  isDemo: boolean
  isOffline: boolean
  isSyncing: boolean
  pendingSyncCount: number
  lastSyncedAt: number | null
  garden: TrellisGarden
  beds: TrellisBed[]
  plantings: TrellisPlanting[]
  calendarRows: CalendarRow[]
  tasks: GardenTask[]
  journalEntries: TrellisJournalEntry[]
  seeds: TrellisSeedItem[]
  plantsCatalog: TrellisPlant[]
  refresh: () => Promise<void>
  toggleTask: (taskId: string) => Promise<void>
  addJournalNote: (note: string) => Promise<void>
  adjustSeedQty: (seedId: string, delta: number) => Promise<void>
  addPlantingToBed: (bedId: string, plantSlug: string, gridIndex?: number) => Promise<void>
  completeOnboarding: (input: Record<string, unknown>) => Promise<void>
}

const GardenContext = createContext<GardenContextValue | null>(null)

const DEFAULT_GARDEN: TrellisGarden = {
  id: bundledDemo.garden.id,
  name: bundledDemo.garden.name,
  locationLabel: bundledDemo.garden.locationLabel,
  lat: bundledDemo.garden.lat,
  lng: bundledDemo.garden.lng,
  zone: bundledDemo.garden.zone,
  lastFrostDate: bundledDemo.garden.lastFrostDate,
  firstFrostDate: bundledDemo.garden.firstFrostDate,
  revision: 1,
}

const DEFAULT_BED: TrellisBed = {
  id: bundledDemo.bed.id,
  gardenId: bundledDemo.garden.id,
  name: bundledDemo.bed.name,
  shape: 'rect',
  widthFt: bundledDemo.bed.widthFt,
  lengthFt: bundledDemo.bed.lengthFt,
  cols: bundledDemo.bed.cols,
  rows: bundledDemo.bed.rows,
  revision: 1,
}

const DEFAULT_PLANTINGS: TrellisPlanting[] = bundledDemo.bed.plots.map((slug, idx) => {
  const seed = PLANTS_SEED.find((p) => p.slug === slug) ?? PLANTS_SEED[0]
  return {
    id: `demo-planting-${idx}`,
    gardenId: bundledDemo.garden.id,
    bedId: bundledDemo.bed.id,
    plantId: slug,
    plantSlug: slug,
    plantName: seed.name,
    plantIcon: seed.icon || '🌱',
    quantity: 1,
    gridIndex: idx,
    status: 'active',
    revision: 1,
  }
})

const DEFAULT_CALENDAR: CalendarRow[] = bundledDemo.calendarRows.map((row) => ({
  slug: row.slug,
  name: row.name,
  icon: row.icon,
  action: row.action as CalendarRow['action'],
  date: row.date,
  dayLabel: row.label,
  harvestStartDate: row.date,
  harvestEndDate: row.date,
  statusBadge: 'Start now',
  offsetPct: row.offsetPct,
  spanPct: row.spanPct,
}))

const DEFAULT_CATALOG: TrellisPlant[] = PLANTS_SEED.map((p) => ({
  id: p.slug,
  slug: p.slug,
  name: p.name,
  botanicalName: p.botanicalName,
  icon: p.icon || '🌱',
  type: p.type,
  familySlug: p.familySlug ?? null,
  sunlight: p.sunlight,
  sunHoursRequired: p.sunHoursRequired,
  spacingIn: p.spacingIn,
  rowSpacingIn: p.rowSpacingIn ?? 18,
  depthIn: p.depthIn ?? 0.25,
  daysToMaturityMin: p.daysToMaturityMin,
  daysToMaturityMax: p.daysToMaturityMax,
  plantingMethod: p.plantingMethod,
  startIndoorsWeeksBeforeFrost: p.startIndoorsWeeksBeforeFrost ?? null,
  directSowWeeksAfterFrost: p.directSowWeeksAfterFrost ?? null,
  directSowWeeksBeforeFrost: p.directSowWeeksBeforeFrost ?? null,
  waterNeeds: p.waterNeeds,
  wateringIntervalDays: p.wateringIntervalDays,
  yieldPerPlantLb: p.yieldPerPlantLb ?? 1,
  summary: p.summary,
  careTip: p.careTip,
  companionSlugs: p.companionSlugs,
  avoidSlugs: p.avoidSlugs,
}))

export function GardenProvider({ children }: PropsWithChildren) {
  const { session, token, isDemoMode, signOut } = useSession()
  const { origin } = useServer()

  const scope = session ? `${origin ?? 'local'}:${session.id}` : 'demo'
  const isDemo = isDemoMode || !session || !token

  const [garden, setGarden] = useState<TrellisGarden>(DEFAULT_GARDEN)
  const [beds, setBeds] = useState<TrellisBed[]>([DEFAULT_BED])
  const [plantings, setPlantings] = useState<TrellisPlanting[]>(DEFAULT_PLANTINGS)
  const [calendarRows, setCalendarRows] = useState<CalendarRow[]>(DEFAULT_CALENDAR)
  const [tasks, setTasks] = useState<GardenTask[]>(bundledDemo.tasks)
  const [journalEntries, setJournalEntries] = useState<TrellisJournalEntry[]>(
    bundledDemo.journalEntries.map((j) => ({
      id: j.id,
      gardenId: bundledDemo.garden.id,
      entryDate: j.entryDate,
      note: j.note,
      revision: 1,
    })),
  )
  const [seeds, setSeeds] = useState<TrellisSeedItem[]>(
    bundledDemo.seeds.map((s) => ({
      id: s.id,
      plantSlug: s.slug,
      cropName: s.cropName,
      varietyName: s.varietyName,
      packetQty: s.packetQty,
      revision: 1,
    })),
  )
  const [plantsCatalog, setPlantsCatalog] = useState<TrellisPlant[]>(DEFAULT_CATALOG)
  const [isOffline, setIsOffline] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [pendingSyncCount, setPendingSyncCount] = useState(0)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  useEffect(() => {
    const unsub = offlineQueue.subscribe((changedScope, count) => {
      if (changedScope === scope) setPendingSyncCount(count)
    })
    void offlineQueue.getAll(scope).then((items) => setPendingSyncCount(items.length))
    return unsub
  }, [scope])

  const refresh = useCallback(async () => {
    if (isDemo || !origin || !token) return
    setIsSyncing(true)
    const client = createApiClient(origin, async () => token, () => void signOut())
    try {
      await offlineQueue.flush(scope, async (item) => {
        if (item.kind === 'journal_create') {
          await client.createJournalEntry(item.gardenId, item.payload)
        } else if (item.kind === 'seed_adjust') {
          await client.updateSeed(item.seedId, item.payload)
        } else if (item.kind === 'reminder_toggle') {
          await client.updateReminder(item.reminderId, item.payload)
        } else if (item.kind === 'planting_create') {
          await client.createPlanting(item.gardenId, item.payload)
        }
      })

      const [gardensRes, plantsRes] = await Promise.all([
        client.gardens(),
        client.plants({ limit: 100 }).catch(() => ({ docs: DEFAULT_CATALOG })),
      ])
      if (plantsRes.docs.length > 0) setPlantsCatalog(plantsRes.docs)

      if (gardensRes.docs[0]) {
        const summary = await client.gardenSummary(gardensRes.docs[0].id)
        setGarden(summary.garden)
        setBeds(summary.beds.length > 0 ? summary.beds : [DEFAULT_BED])
        setPlantings(summary.plantings)
        setCalendarRows(summary.calendar)
        setJournalEntries(summary.journal)
        setSeeds(summary.seeds)
        setTasks(
          summary.reminders.map((r: TrellisReminder) => ({
            id: r.id,
            title: r.title,
            type: r.type,
            dueDate: r.dueDate,
            completed: Boolean(r.completedAt),
          })),
        )
        await cacheStorage.set(cacheKeys.garden(scope), summary).catch(() => {})
      }
      setIsOffline(false)
      setLastSyncedAt(Date.now())
    } catch (err) {
      if (isTransientError(err)) {
        setIsOffline(true)
        const cached = await cacheStorage.get<Record<string, unknown>>(cacheKeys.garden(scope))
        if (cached?.value) {
          const val = cached.value as {
            garden?: TrellisGarden
            beds?: TrellisBed[]
            plantings?: TrellisPlanting[]
            calendar?: CalendarRow[]
            journal?: TrellisJournalEntry[]
            seeds?: TrellisSeedItem[]
          }
          if (val.garden) setGarden(val.garden)
          if (val.beds) setBeds(val.beds)
          if (val.plantings) setPlantings(val.plantings)
          if (val.calendar) setCalendarRows(val.calendar)
          if (val.journal) setJournalEntries(val.journal)
          if (val.seeds) setSeeds(val.seeds)
        }
      }
    } finally {
      setIsSyncing(false)
    }
  }, [isDemo, origin, token, scope, signOut])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const toggleTask = useCallback(
    async (taskId: string) => {
      let nextCompleted = false
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t
          nextCompleted = !t.completed
          return { ...t, completed: nextCompleted }
        }),
      )
      if (isDemo || !origin || !token || taskId.startsWith('task-')) return
      const client = createApiClient(origin, async () => token)
      try {
        await client.updateReminder(taskId, { completed: nextCompleted })
      } catch (err) {
        if (isTransientError(err)) {
          await offlineQueue.enqueue(scope, {
            kind: 'reminder_toggle',
            reminderId: taskId,
            payload: { completed: nextCompleted },
          })
        }
      }
    },
    [isDemo, origin, token, scope],
  )

  const addJournalNote = useCallback(
    async (note: string) => {
      const trimmed = note.trim()
      if (!trimmed) return
      const entryDate = new Date().toISOString().slice(0, 10)
      const optimistic: TrellisJournalEntry = {
        id: `local-${Date.now()}`,
        gardenId: garden.id,
        entryDate,
        note: trimmed,
        revision: 1,
      }
      setJournalEntries((prev) => [optimistic, ...prev])

      if (isDemo || !origin || !token) return
      const client = createApiClient(origin, async () => token)
      const payload = {
        entryDate,
        note: trimmed,
        clientId: `${Date.now()}-0000-4000-8000-000000000000`.slice(0, 36),
        lastModifiedAt: new Date().toISOString(),
      }
      try {
        await client.createJournalEntry(garden.id, payload)
        await refresh()
      } catch (err) {
        if (isTransientError(err)) {
          await offlineQueue.enqueue(scope, {
            kind: 'journal_create',
            gardenId: garden.id,
            payload,
          })
        }
      }
    },
    [isDemo, origin, token, garden.id, scope, refresh],
  )

  const adjustSeedQty = useCallback(
    async (seedId: string, delta: number) => {
      let nextQty = 0
      setSeeds((prev) =>
        prev.map((s) => {
          if (s.id !== seedId) return s
          nextQty = Math.max(0, s.packetQty + delta)
          return { ...s, packetQty: nextQty }
        }),
      )
      if (isDemo || !origin || !token || seedId.startsWith('seed-')) return
      const client = createApiClient(origin, async () => token)
      try {
        await client.updateSeed(seedId, { packetQty: nextQty })
      } catch (err) {
        if (isTransientError(err)) {
          await offlineQueue.enqueue(scope, {
            kind: 'seed_adjust',
            seedId,
            payload: { packetQty: nextQty },
          })
        }
      }
    },
    [isDemo, origin, token, scope],
  )

  const addPlantingToBed = useCallback(
    async (bedId: string, plantSlug: string, gridIndex?: number) => {
      const plant = plantsCatalog.find((p) => p.slug === plantSlug) ?? DEFAULT_CATALOG[0]
      if (isDemo || !origin || !token) {
        setPlantings((prev) => [
          ...prev,
          {
            id: `demo-${Date.now()}`,
            gardenId: garden.id,
            bedId,
            plantId: plant.id,
            plantSlug: plant.slug,
            plantName: plant.name,
            plantIcon: plant.icon,
            quantity: 1,
            gridIndex,
            status: 'planned',
            revision: 1,
          },
        ])
        return
      }
      const client = createApiClient(origin, async () => token)
      await client.createPlanting(garden.id, {
        bedId,
        plantSlug,
        quantity: 1,
        gridIndex,
        status: 'planned',
      })
      await refresh()
    },
    [isDemo, origin, token, garden.id, plantsCatalog, refresh],
  )

  const completeOnboarding = useCallback(
    async (input: Record<string, unknown>) => {
      if (!origin || !token) return
      const client = createApiClient(origin, async () => token)
      await client.onboarding(input)
      await refresh()
    },
    [origin, token, refresh],
  )

  const value = useMemo(
    () => ({
      isDemo,
      isOffline,
      isSyncing,
      pendingSyncCount,
      lastSyncedAt,
      garden,
      beds,
      plantings,
      calendarRows,
      tasks,
      journalEntries,
      seeds,
      plantsCatalog,
      refresh,
      toggleTask,
      addJournalNote,
      adjustSeedQty,
      addPlantingToBed,
      completeOnboarding,
    }),
    [
      isDemo,
      isOffline,
      isSyncing,
      pendingSyncCount,
      lastSyncedAt,
      garden,
      beds,
      plantings,
      calendarRows,
      tasks,
      journalEntries,
      seeds,
      plantsCatalog,
      refresh,
      toggleTask,
      addJournalNote,
      adjustSeedQty,
      addPlantingToBed,
      completeOnboarding,
    ],
  )

  return <GardenContext.Provider value={value}>{children}</GardenContext.Provider>
}

export function useGarden() {
  const value = useContext(GardenContext)
  if (!value) throw new Error('useGarden must be inside GardenProvider')
  return value
}
