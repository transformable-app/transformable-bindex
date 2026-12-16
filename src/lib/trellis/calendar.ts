export type PlantingMethod = 'direct-sow' | 'transplant' | 'indoor-start'

export type PlantCalendarSpec = {
  id?: string
  slug: string
  name: string
  icon?: string | null
  type?: string
  familySlug?: string | null
  spacingIn: number
  rowSpacingIn?: number | null
  depthIn?: number | null
  daysToMaturityMin: number
  daysToMaturityMax: number
  plantingMethod: PlantingMethod
  startIndoorsWeeksBeforeFrost?: number | null
  directSowWeeksAfterFrost?: number | null
  directSowWeeksBeforeFrost?: number | null
  successionIntervalWeeks?: number | null
  yieldPerPlantLb?: number | null
  wateringIntervalDays?: number | null
  companionSlugs?: string[]
  avoidSlugs?: string[]
  familyCompanionSlugs?: string[]
  familyAvoidSlugs?: string[]
  careTip?: string | null
}

export type PlantingWindow = {
  slug: string
  name: string
  icon: string
  indoorStartDate: string | null
  directSowStartDate: string | null
  directSowEndDate: string | null
  transplantDate: string | null
  harvestStartDate: string
  harvestEndDate: string
  successionDates: string[]
  primaryAction: 'Indoor start' | 'Direct sow' | 'Transplant' | 'Plant out' | 'Harvest'
  primaryDate: string
  statusBadge: string
}

export type HarvestEstimate = {
  minLb: number
  maxLb: number
  avgLb: number
  expectedHarvestStart: string
  expectedHarvestEnd: string
  weeklyForecastLabel: string
}

export type CompanionReport = {
  goodNeighbors: Array<{ slug: string; name: string; reason: string }>
  conflicts: Array<{ slug: string; name: string; reason: string }>
}

const MS_PER_DAY = 86_400_000

export function addDaysISO(isoDate: string, days: number): string {
  const base = Date.parse(`${isoDate.slice(0, 10)}T12:00:00Z`)
  if (!Number.isFinite(base)) return isoDate.slice(0, 10)
  return new Date(base + Math.round(days) * MS_PER_DAY).toISOString().slice(0, 10)
}

export function diffDaysISO(fromDate: string, toDate: string): number {
  const a = Date.parse(`${fromDate.slice(0, 10)}T12:00:00Z`)
  const b = Date.parse(`${toDate.slice(0, 10)}T12:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.round((b - a) / MS_PER_DAY)
}

export function computePlantingWindow(
  plant: PlantCalendarSpec,
  lastFrostDate: string,
  firstFrostDate: string,
  referenceDate = new Date().toISOString().slice(0, 10),
): PlantingWindow {
  const indoorStartDate =
    typeof plant.startIndoorsWeeksBeforeFrost === 'number' && plant.startIndoorsWeeksBeforeFrost > 0
      ? addDaysISO(lastFrostDate, -plant.startIndoorsWeeksBeforeFrost * 7)
      : null

  let directSowStartDate: string | null = null
  if (typeof plant.directSowWeeksBeforeFrost === 'number' && plant.directSowWeeksBeforeFrost > 0) {
    directSowStartDate = addDaysISO(lastFrostDate, -plant.directSowWeeksBeforeFrost * 7)
  } else if (typeof plant.directSowWeeksAfterFrost === 'number') {
    directSowStartDate = addDaysISO(lastFrostDate, plant.directSowWeeksAfterFrost * 7)
  }

  const outdoorOffsetWeeks =
    typeof plant.directSowWeeksAfterFrost === 'number'
      ? plant.directSowWeeksAfterFrost
      : typeof plant.directSowWeeksBeforeFrost === 'number' && plant.directSowWeeksBeforeFrost > 0
        ? -plant.directSowWeeksBeforeFrost
        : 2

  const transplantDate =
    plant.plantingMethod !== 'direct-sow'
      ? addDaysISO(lastFrostDate, outdoorOffsetWeeks * 7)
      : null

  const outdoorDate = directSowStartDate ?? transplantDate ?? lastFrostDate
  const latestSowCutoff = addDaysISO(firstFrostDate, -plant.daysToMaturityMin)
  const directSowEndDate =
    directSowStartDate && latestSowCutoff > directSowStartDate ? latestSowCutoff : directSowStartDate

  const harvestStartDate = addDaysISO(outdoorDate, plant.daysToMaturityMin)
  const harvestEndDate = addDaysISO(outdoorDate, plant.daysToMaturityMax)

  const successionDates: string[] = []
  const intervalWeeks = plant.successionIntervalWeeks ?? (plant.daysToMaturityMin <= 60 ? 2 : 0)
  if (intervalWeeks > 0 && directSowStartDate) {
    let cursor = addDaysISO(directSowStartDate, intervalWeeks * 7)
    while (cursor <= latestSowCutoff && successionDates.length < 6) {
      successionDates.push(cursor)
      cursor = addDaysISO(cursor, intervalWeeks * 7)
    }
  }

  let primaryAction: PlantingWindow['primaryAction'] = 'Direct sow'
  let primaryDate = outdoorDate
  if (plant.plantingMethod === 'indoor-start') {
    if (indoorStartDate && referenceDate <= indoorStartDate) {
      primaryAction = 'Indoor start'
      primaryDate = indoorStartDate
    } else if (transplantDate) {
      primaryAction = 'Transplant'
      primaryDate = transplantDate
    }
  } else if (plant.plantingMethod === 'transplant' && transplantDate) {
    primaryAction = 'Plant out'
    primaryDate = transplantDate
  }

  const daysUntil = diffDaysISO(referenceDate, primaryDate)
  let statusBadge = 'Start now'
  if (daysUntil > 14) {
    statusBadge = `In ${Math.ceil(daysUntil / 7)} weeks`
  } else if (daysUntil > 2) {
    statusBadge = `In ${daysUntil} days`
  } else if (daysUntil < -14 && referenceDate >= harvestStartDate && referenceDate <= harvestEndDate) {
    primaryAction = 'Harvest'
    primaryDate = harvestStartDate
    statusBadge = 'Harvest window'
  } else if (daysUntil < -7) {
    statusBadge = 'Window open'
  }

  return {
    slug: plant.slug,
    name: plant.name,
    icon: plant.icon || '🌱',
    indoorStartDate,
    directSowStartDate,
    directSowEndDate,
    transplantDate,
    harvestStartDate,
    harvestEndDate,
    successionDates,
    primaryAction,
    primaryDate,
    statusBadge,
  }
}

export function computeHarvestEstimate(
  plant: PlantCalendarSpec,
  quantity: number,
  plantedDate?: string | null,
  lastFrostDate = `${new Date().getUTCFullYear()}-04-15`,
): HarvestEstimate {
  const safeQty = Math.max(1, quantity)
  const defaultOffsetWeeks =
    typeof plant.directSowWeeksAfterFrost === 'number'
      ? plant.directSowWeeksAfterFrost
      : typeof plant.directSowWeeksBeforeFrost === 'number' && plant.directSowWeeksBeforeFrost > 0
        ? -plant.directSowWeeksBeforeFrost
        : 2
  const baseDate =
    plantedDate?.slice(0, 10) ||
    addDaysISO(lastFrostDate, defaultOffsetWeeks * 7)
  const expectedHarvestStart = addDaysISO(baseDate, plant.daysToMaturityMin)
  const expectedHarvestEnd = addDaysISO(baseDate, Math.max(plant.daysToMaturityMax, plant.daysToMaturityMin + 7))

  const perPlant = typeof plant.yieldPerPlantLb === 'number' && plant.yieldPerPlantLb > 0 ? plant.yieldPerPlantLb : 1
  const avgLb = Number((safeQty * perPlant).toFixed(1))
  const minLb = Number((avgLb * 0.8).toFixed(1))
  const maxLb = Number((avgLb * 1.25).toFixed(1))

  const fmt = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })

  return {
    minLb,
    maxLb,
    avgLb,
    expectedHarvestStart,
    expectedHarvestEnd,
    weeklyForecastLabel: `~${avgLb} lb ${plant.name.toLowerCase()} ${fmt(expectedHarvestStart)}–${fmt(expectedHarvestEnd)}`,
  }
}

export function checkBedCompanions(
  candidate: PlantCalendarSpec,
  existingInBed: PlantCalendarSpec[],
): CompanionReport {
  const goodNeighbors: CompanionReport['goodNeighbors'] = []
  const conflicts: CompanionReport['conflicts'] = []

  const candGood = new Set([
    ...(candidate.companionSlugs ?? []),
    ...(candidate.familyCompanionSlugs ?? []),
  ])
  const candAvoid = new Set([
    ...(candidate.avoidSlugs ?? []),
    ...(candidate.familyAvoidSlugs ?? []),
  ])

  const seenGood = new Set<string>()
  const seenBad = new Set<string>()

  for (const neighbor of existingInBed) {
    if (neighbor.slug === candidate.slug) continue
    const neighborGood = new Set([
      ...(neighbor.companionSlugs ?? []),
      ...(neighbor.familyCompanionSlugs ?? []),
    ])
    const neighborAvoid = new Set([
      ...(neighbor.avoidSlugs ?? []),
      ...(neighbor.familyAvoidSlugs ?? []),
    ])

    const isConflict =
      candAvoid.has(neighbor.slug) ||
      (neighbor.familySlug && candAvoid.has(neighbor.familySlug)) ||
      neighborAvoid.has(candidate.slug) ||
      (candidate.familySlug && neighborAvoid.has(candidate.familySlug))

    if (isConflict && !seenBad.has(neighbor.slug)) {
      seenBad.add(neighbor.slug)
      conflicts.push({
        slug: neighbor.slug,
        name: neighbor.name,
        reason: `Avoid planting ${candidate.name} near ${neighbor.name} in the same bed.`,
      })
      continue
    }

    const isGood =
      candGood.has(neighbor.slug) ||
      (neighbor.familySlug && candGood.has(neighbor.familySlug)) ||
      neighborGood.has(candidate.slug) ||
      (candidate.familySlug && neighborGood.has(candidate.familySlug))

    if (isGood && !seenGood.has(neighbor.slug)) {
      seenGood.add(neighbor.slug)
      goodNeighbors.push({
        slug: neighbor.slug,
        name: neighbor.name,
        reason: `${candidate.name} pairs well alongside ${neighbor.name}.`,
      })
    }
  }

  return { goodNeighbors, conflicts }
}

export type CalendarRow = {
  plantingId?: string
  slug: string
  name: string
  icon: string
  action: PlantingWindow['primaryAction']
  date: string
  dayLabel: string
  harvestStartDate: string
  harvestEndDate: string
  statusBadge: string
  offsetPct: number
  spanPct: number
}

export function generateGardenCalendar(
  items: Array<{
    plantingId?: string
    plant: PlantCalendarSpec
    plantedDate?: string | null
  }>,
  lastFrostDate: string,
  firstFrostDate: string,
  referenceDate = new Date().toISOString().slice(0, 10),
): CalendarRow[] {
  const seasonStart = addDaysISO(lastFrostDate, -56)
  const totalSeasonDays = Math.max(120, diffDaysISO(seasonStart, firstFrostDate))

  return items
    .map(({ plantingId, plant }) => {
      const win = computePlantingWindow(plant, lastFrostDate, firstFrostDate, referenceDate)
      const startOffset = Math.max(0, diffDaysISO(seasonStart, win.primaryDate))
      const harvestOffset = Math.max(startOffset + 7, diffDaysISO(seasonStart, win.harvestEndDate))
      const offsetPct = Math.min(82, Math.round((startOffset / totalSeasonDays) * 100))
      const spanPct = Math.max(14, Math.min(100 - offsetPct, Math.round(((harvestOffset - startOffset) / totalSeasonDays) * 100)))
      const dayLabel = new Date(`${win.primaryDate}T12:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })

      return {
        plantingId,
        slug: plant.slug,
        name: plant.name,
        icon: win.icon,
        action: win.primaryAction,
        date: win.primaryDate,
        dayLabel,
        harvestStartDate: win.harvestStartDate,
        harvestEndDate: win.harvestEndDate,
        statusBadge: win.statusBadge,
        offsetPct,
        spanPct,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}
