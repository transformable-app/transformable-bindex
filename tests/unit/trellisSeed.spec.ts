import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { BasePayload } from 'payload'
import {
  PLANT_FAMILIES,
  PLANTS_SEED,
  seedTrellisCatalog,
  TASK_TEMPLATES_SEED,
} from '../../src/lib/trellis/plantData'
import { parsePlantsCsv } from '../../packages/plant-data/src/index'
import { USDA_ZONES } from '../../src/lib/trellis/zones'
import { computePlantingWindow } from '../../src/lib/trellis/calendar'

// Model a populated catalog with a single missing task and custom admin relationships.
describe('Trellis catalog seeding', () => {
  it('preserves existing catalog edits and backfills tasks alongside custom entries', async () => {
    const missing = TASK_TEMPLATES_SEED[0]
    const find = vi.fn(async ({ collection, where }) => ({
      docs: collection === 'task-templates' && where.title.equals === missing.title
        ? []
        : [{ id: `${collection}-existing` }],
    }))
    const create = vi.fn(async () => ({ id: 'new-task' }))
    const update = vi.fn()
    const payload = { find, create, update } as unknown as BasePayload

    const result = await seedTrellisCatalog(payload)

    expect(result).toEqual({ familiesCreated: 0, plantsCreated: 0, zonesCreated: 0, tasksCreated: 1 })
    expect(update).not.toHaveBeenCalled()
    expect(create).toHaveBeenCalledExactlyOnceWith({
      collection: 'task-templates', data: missing, overrideAccess: true,
    })
    expect(find.mock.calls.some(([args]) => args.collection === 'gardens')).toBe(false)
  })

  it('has valid botanical families, symmetric non-dangling companions, and realistic lead times', () => {
    const familySlugs = new Set(PLANT_FAMILIES.map((f) => f.slug))
    const familyBySlug = new Map(PLANT_FAMILIES.map((f) => [f.slug, f]))
    for (const fam of PLANT_FAMILIES) {
      for (const comp of fam.defaultCompanionSlugs) {
        expect(familySlugs.has(comp)).toBe(true)
        expect(familyBySlug.get(comp)?.defaultCompanionSlugs).toContain(fam.slug)
        expect(fam.defaultAvoidSlugs).not.toContain(comp)
      }
      for (const avoid of fam.defaultAvoidSlugs) {
        expect(familySlugs.has(avoid)).toBe(true)
        expect(familyBySlug.get(avoid)?.defaultAvoidSlugs).toContain(fam.slug)
      }
    }

    const plantSlugs = new Set(PLANTS_SEED.map((p) => p.slug))
    const plantBySlug = new Map(PLANTS_SEED.map((p) => [p.slug, p]))
    for (const plant of PLANTS_SEED) {
      expect(plant.familySlug && familySlugs.has(plant.familySlug)).toBe(true)
      expect(plant.soilPHMin).toBeLessThanOrEqual(plant.soilPHMax)
      expect(plant.zonesMin).toBeLessThanOrEqual(plant.zonesMax)
      expect(plant.daysToMaturityMin).toBeLessThanOrEqual(plant.daysToMaturityMax)

      for (const comp of plant.companionSlugs ?? []) {
        expect(plantSlugs.has(comp)).toBe(true)
        expect(plantBySlug.get(comp)?.companionSlugs).toContain(plant.slug)
        expect(plant.avoidSlugs).not.toContain(comp)
      }
      for (const avoid of plant.avoidSlugs ?? []) {
        expect(plantSlugs.has(avoid)).toBe(true)
        expect(plantBySlug.get(avoid)?.avoidSlugs).toContain(plant.slug)
      }

      if (plant.startIndoorsWeeksBeforeFrost != null) {
        const outdoorOffset =
          plant.directSowWeeksAfterFrost != null
            ? plant.directSowWeeksAfterFrost
            : plant.directSowWeeksBeforeFrost != null
              ? -plant.directSowWeeksBeforeFrost
              : null
        if (outdoorOffset != null) {
          expect(plant.startIndoorsWeeksBeforeFrost + outdoorOffset).toBeGreaterThanOrEqual(4)
        }
      }
    }

    expect(plantBySlug.get('nasturtium')?.familySlug).toBe('tropaeolaceae')
    expect(plantBySlug.get('sweet-potato')?.familySlug).toBe('convolvulaceae')
    expect(plantBySlug.get('okra')?.familySlug).toBe('malvaceae')
    expect(plantBySlug.get('asparagus')?.familySlug).toBe('asparagaceae')
    expect(plantBySlug.get('rhubarb')?.familySlug).toBe('polygonaceae')
  })

  it('has monotonic USDA zone frost dates and accurate cool-season transplant dates', () => {
    for (let i = 1; i < USDA_ZONES.length; i++) {
      expect(USDA_ZONES[i].lastFrostMonthDay <= USDA_ZONES[i - 1].lastFrostMonthDay).toBe(true)
      expect(USDA_ZONES[i].firstFrostMonthDay >= USDA_ZONES[i - 1].firstFrostMonthDay).toBe(true)
    }

    const kale = PLANTS_SEED.find((p) => p.slug === 'kale')!
    const win = computePlantingWindow(kale, '2026-04-22', '2026-10-15', '2026-02-01')
    expect(win.transplantDate).toBe('2026-03-25')
    expect(win.indoorStartDate).toBe('2026-02-25')
  })

  it('syncSeeded only updates unreviewed seeded plants and leaves approved or manual entries alone', async () => {
    const find = vi.fn(async ({ collection, where }) => {
      if (collection === 'plants') {
        const slug = where.slug.equals
        if (slug === 'tomato') return { docs: [{ id: 'p-tomato', source: 'seed', adminReviewStatus: 'approved' }] }
        if (slug === 'basil') return { docs: [{ id: 'p-basil', source: 'manual', adminReviewStatus: 'unreviewed' }] }
        return { docs: [{ id: `p-${slug}`, source: 'seed', adminReviewStatus: 'unreviewed' }] }
      }
      return { docs: [{ id: `${collection}-existing` }] }
    })
    const create = vi.fn()
    const update = vi.fn(async (_args: { collection: string; id: string }) => ({}))
    const payload = { find, create, update } as unknown as BasePayload

    await seedTrellisCatalog(payload, { syncSeeded: true })

    const updatedPlantIds = update.mock.calls
      .filter(([args]) => args.collection === 'plants')
      .map(([args]) => args.id)
    expect(updatedPlantIds).not.toContain('p-tomato')
    expect(updatedPlantIds).not.toContain('p-basil')
    expect(updatedPlantIds).toContain('p-okra')
  })

  it('keeps packages/plant-data/plants.csv in sync with PLANTS_SEED', () => {
    const csvPath = path.resolve(process.cwd(), 'packages/plant-data/plants.csv')
    const rows = parsePlantsCsv(readFileSync(csvPath, 'utf8'))
    expect(rows).toHaveLength(PLANTS_SEED.length)
    const bySlug = new Map(PLANTS_SEED.map((p) => [p.slug, p]))
    for (const row of rows) {
      const seed = bySlug.get(row.slug)
      expect(seed).toBeDefined()
      expect(row.botanicalName).toBe(seed!.botanicalName)
      expect(row.familySlug).toBe(seed!.familySlug)
      expect(Number(row.daysToMaturityMin)).toBe(seed!.daysToMaturityMin)
      expect(Number(row.daysToMaturityMax)).toBe(seed!.daysToMaturityMax)
      expect(Number(row.zonesMin)).toBe(seed!.zonesMin)
      expect(Number(row.zonesMax)).toBe(seed!.zonesMax)
      expect(row.startIndoorsWeeksBeforeFrost).toBe(
        seed!.startIndoorsWeeksBeforeFrost != null ? String(seed!.startIndoorsWeeksBeforeFrost) : '',
      )
      expect(row.directSowWeeksAfterFrost).toBe(
        seed!.directSowWeeksAfterFrost != null ? String(seed!.directSowWeeksAfterFrost) : '',
      )
      expect(row.directSowWeeksBeforeFrost).toBe(
        seed!.directSowWeeksBeforeFrost != null ? String(seed!.directSowWeeksBeforeFrost) : '',
      )
    }
  })
})
