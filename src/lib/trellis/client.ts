import type { DemoSnapshot } from './demoGarden'
import type { CalendarRow, CompanionReport } from './calendar'
import type { UserEntitlements } from './pricing'

export class MobileError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

export type MobileSession = {
  id: string
  email: string
  name: string | null
  roleNames: string[]
  locationLabel: string | null
  homeLat: number | null
  homeLng: number | null
  zone: string | null
  lastFrostDate: string | null
  firstFrostDate: string | null
  units: 'imperial' | 'metric'
  onboardingCompleted: boolean
  entitlements: UserEntitlements
  isPro: boolean
  distinctPlantCount: number
  freePlantLimit: number
  gardenCount: number
  freeGardenLimit: number
  capabilities: {
    gardens: boolean
    calendar: boolean
    journal: boolean
    seeds: boolean
    reminders: boolean
    weather: boolean
  }
}

export type TrellisGarden = {
  id: string
  name: string
  locationLabel?: string | null
  lat?: number | null
  lng?: number | null
  zone?: string | null
  lastFrostDate?: string | null
  firstFrostDate?: string | null
  sunExposureNotes?: string | null
  revision: number
}

export type TrellisBed = {
  id: string
  gardenId: string
  name: string
  shape: 'rect' | 'circle' | 'polygon'
  widthFt: number
  lengthFt: number
  cols: number
  rows: number
  raisedHeightIn?: number | null
  sunHoursActual?: number | null
  soilAmendment?: string | null
  revision: number
}

export type TrellisPlant = {
  id: string
  slug: string
  name: string
  botanicalName?: string | null
  icon: string
  type: string
  familySlug?: string | null
  sunlight: string
  sunHoursRequired?: number | null
  spacingIn: number
  rowSpacingIn?: number | null
  depthIn?: number | null
  daysToMaturityMin: number
  daysToMaturityMax: number
  plantingMethod: 'direct-sow' | 'transplant' | 'indoor-start'
  startIndoorsWeeksBeforeFrost?: number | null
  directSowWeeksAfterFrost?: number | null
  directSowWeeksBeforeFrost?: number | null
  waterNeeds?: string | null
  wateringIntervalDays?: number | null
  yieldPerPlantLb?: number | null
  summary?: string | null
  careTip?: string | null
  companionSlugs?: string[]
  avoidSlugs?: string[]
}

export type TrellisPlanting = {
  id: string
  gardenId: string
  bedId: string
  plantId: string
  plantSlug: string
  plantName: string
  plantIcon: string
  varietyName?: string | null
  quantity: number
  gridIndex?: number | null
  rowOrBlockPosition?: { x: number; y: number; col?: number; row?: number } | null
  plantedDate?: string | null
  expectedHarvestStart?: string | null
  expectedHarvestEnd?: string | null
  status: 'planned' | 'active' | 'harvested' | 'failed'
  notes?: string | null
  revision: number
}

export type TrellisJournalEntry = {
  id: string
  gardenId: string
  plantingId?: string | null
  entryDate: string
  note: string
  photoIds?: string[]
  photoUrls?: string[]
  weatherSnapshot?: { tempF?: number; condition?: string; skyKind?: string } | null
  revision: number
}

export type TrellisSeedItem = {
  id: string
  plantId?: string | null
  plantSlug?: string | null
  cropName: string
  varietyName?: string | null
  packetQty: number
  openedOn?: string | null
  storedIn?: string | null
  viabilityYears?: number | null
  revision: number
}

export type TrellisReminder = {
  id: string
  gardenId?: string | null
  plantingId?: string | null
  type: 'seed-start' | 'sow' | 'harvest' | 'water' | 'task'
  title: string
  dueDate: string
  completedAt?: string | null
  snoozedUntil?: string | null
  source: 'auto' | 'manual'
}

export function trellis(
  base: string,
  token: () => Promise<string> = async () => '',
  onUnauthorized?: () => void,
) {
  const origin = base.replace(/\/+$/, '')

  async function req<T = unknown>(
    path: string,
    opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<T> {
    const auth = await token()
    const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData
    const res = await fetch(`${origin}${path}`, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers: {
        ...(isForm ? {} : opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth ? { Authorization: `JWT ${auth}` } : {}),
        ...opts.headers,
      },
      body: isForm
        ? (opts.body as FormData)
        : opts.body !== undefined
          ? JSON.stringify(opts.body)
          : undefined,
    })

    if (res.status === 401) {
      onUnauthorized?.()
    }

    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as {
        error?: { code?: string; message?: string } | string
        message?: string
      } | null
      const code =
        (typeof err?.error === 'object' ? err.error?.code : err?.error) ||
        err?.message ||
        `HTTP_${res.status}`
      throw new MobileError(res.status, code)
    }

    return res.json() as Promise<T>
  }

  return {
    config: () =>
      req<{ apiVersion: string; capabilities: Record<string, boolean> }>('/api/mobile/v1/config'),
    demo: () => req<DemoSnapshot>('/api/mobile/v1/demo'),
    login: (email: string, password: string) =>
      req<{ token: string; user: { id: string; email: string } }>('/api/users/login', {
        method: 'POST',
        body: { email, password },
      }),
    me: () => req<MobileSession>('/api/mobile/v1/me'),
    zoneLookup: (input: { lat?: number; lng?: number; query?: string; zone?: string }) =>
      req<{
        zone: string
        lastFrostDate: string
        firstFrostDate: string
        locationLabel: string
        lat: number
        lng: number
        hardinessNotes: string
      }>('/api/mobile/v1/zone-lookup', { method: 'POST', body: input }),
    onboarding: (input: Record<string, unknown>) =>
      req<{ garden: TrellisGarden; beds: TrellisBed[]; plantings: TrellisPlanting[] }>(
        '/api/mobile/v1/onboarding',
        { method: 'POST', body: input },
      ),
    plants: (params?: { q?: string; type?: string; limit?: number }) => {
      const qs = new URLSearchParams()
      if (params?.q) qs.set('q', params.q)
      if (params?.type) qs.set('type', params.type)
      if (params?.limit) qs.set('limit', String(params.limit))
      const suffix = qs.toString() ? `?${qs.toString()}` : ''
      return req<{ docs: TrellisPlant[] }>(`/api/mobile/v1/plants${suffix}`)
    },
    plant: (slug: string) => req<TrellisPlant>(`/api/mobile/v1/plants/${encodeURIComponent(slug)}`),
    gardens: () => req<{ docs: TrellisGarden[] }>('/api/mobile/v1/gardens'),
    createGarden: (input: Record<string, unknown>) =>
      req<TrellisGarden>('/api/mobile/v1/gardens', { method: 'POST', body: input }),
    gardenSummary: (gardenId: string) =>
      req<{
        garden: TrellisGarden
        beds: TrellisBed[]
        plantings: TrellisPlanting[]
        calendar: CalendarRow[]
        journal: TrellisJournalEntry[]
        reminders: TrellisReminder[]
        seeds: TrellisSeedItem[]
      }>(`/api/mobile/v1/gardens/${encodeURIComponent(gardenId)}`),
    createBed: (gardenId: string, input: Record<string, unknown>) =>
      req<TrellisBed>(`/api/mobile/v1/gardens/${encodeURIComponent(gardenId)}/beds`, {
        method: 'POST',
        body: input,
      }),
    updateBed: (bedId: string, input: Record<string, unknown>) =>
      req<TrellisBed>(`/api/mobile/v1/beds/${encodeURIComponent(bedId)}`, {
        method: 'PATCH',
        body: input,
      }),
    createPlanting: (gardenId: string, input: Record<string, unknown>) =>
      req<TrellisPlanting>(`/api/mobile/v1/gardens/${encodeURIComponent(gardenId)}/plantings`, {
        method: 'POST',
        body: input,
      }),
    updatePlanting: (plantingId: string, input: Record<string, unknown>) =>
      req<TrellisPlanting>(`/api/mobile/v1/plantings/${encodeURIComponent(plantingId)}`, {
        method: 'PATCH',
        body: input,
      }),
    deletePlanting: (plantingId: string) =>
      req<{ deleted: boolean }>(`/api/mobile/v1/plantings/${encodeURIComponent(plantingId)}`, {
        method: 'DELETE',
      }),
    checkCompanions: (candidateSlug: string, bedPlantSlugs: string[]) =>
      req<CompanionReport>('/api/mobile/v1/companions/check', {
        method: 'POST',
        body: { candidateSlug, bedPlantSlugs },
      }),
    generateCalendar: (input: Record<string, unknown>) =>
      req<{ rows: CalendarRow[] }>('/api/mobile/v1/plantings/generate-calendar', {
        method: 'POST',
        body: input,
      }),
    createJournalEntry: (gardenId: string, input: Record<string, unknown>) =>
      req<TrellisJournalEntry>(`/api/mobile/v1/gardens/${encodeURIComponent(gardenId)}/journal`, {
        method: 'POST',
        body: input,
      }),
    listSeeds: () => req<{ docs: TrellisSeedItem[] }>('/api/mobile/v1/seeds'),
    createSeed: (input: Record<string, unknown>) =>
      req<TrellisSeedItem>('/api/mobile/v1/seeds', { method: 'POST', body: input }),
    updateSeed: (seedId: string, input: Record<string, unknown>) =>
      req<TrellisSeedItem>(`/api/mobile/v1/seeds/${encodeURIComponent(seedId)}`, {
        method: 'PATCH',
        body: input,
      }),
    listReminders: () => req<{ docs: TrellisReminder[] }>('/api/mobile/v1/reminders'),
    createReminder: (input: Record<string, unknown>) =>
      req<TrellisReminder>('/api/mobile/v1/reminders', { method: 'POST', body: input }),
    updateReminder: (reminderId: string, input: Record<string, unknown>) =>
      req<TrellisReminder>(`/api/mobile/v1/reminders/${encodeURIComponent(reminderId)}`, {
        method: 'PATCH',
        body: input,
      }),
    uploadMedia: (form: FormData) =>
      req<{ id: string; url?: string | null }>('/api/mobile/v1/media', {
        method: 'POST',
        body: form,
      }),
  }
}
