import bundledDemo from './demoSnapshot.json'
import { PLANTS_SEED } from './plantCatalog'

export type DemoTask = {
  id: string
  title: string
  type: 'seed-start' | 'sow' | 'harvest' | 'water' | 'task'
  dueDate: string
  completed: boolean
}

export type DemoCalendarRow = {
  slug: string
  name: string
  icon: string
  label: string
  offsetPct: number
  spanPct: number
  action: string
  date: string
  harvestEstimate: string
}

export type DemoJournalEntry = {
  id: string
  entryDate: string
  displayDate: string
  note: string
}

export type DemoSeedPacket = {
  id: string
  slug: string
  cropName: string
  varietyName?: string
  packetQty: number
}

export type DemoPlantSummary = {
  slug: string
  name: string
  icon: string
  sunlight: string
  spacingIn: number
  summary: string
  careTip: string
  daysToMaturityMin: number
  daysToMaturityMax: number
}

export type DemoSnapshot = {
  garden: {
    id: string
    name: string
    locationLabel: string
    zone: string
    lat: number
    lng: number
    lastFrostDate: string
    firstFrostDate: string
    revision: number
  }
  headingDateLabel: string
  calendarWindowLabel: string
  weather: {
    tempF: number
    condition: string
    skyKind: string
  }
  bed: {
    id: string
    name: string
    shape: 'rect' | 'circle' | 'polygon'
    widthFt: number
    lengthFt: number
    cols: number
    rows: number
    plots: string[]
  }
  tasks: DemoTask[]
  calendarRows: DemoCalendarRow[]
  journalEntries: DemoJournalEntry[]
  seeds: DemoSeedPacket[]
  plants: DemoPlantSummary[]
}

export function getStaticDemoSnapshot(): DemoSnapshot {
  const base = bundledDemo as Omit<DemoSnapshot, 'plants'>
  const plants: DemoPlantSummary[] = PLANTS_SEED.slice(0, 12).map((p) => ({
    slug: p.slug,
    name: p.name,
    icon: p.icon || '🌱',
    sunlight:
      p.sunlight === 'full-sun' ? 'Full sun' : p.sunlight === 'partial' ? 'Partial sun' : 'Shade',
    spacingIn: p.spacingIn,
    summary: p.summary,
    careTip: p.careTip,
    daysToMaturityMin: p.daysToMaturityMin,
    daysToMaturityMax: p.daysToMaturityMax,
  }))
  return { ...base, plants }
}
