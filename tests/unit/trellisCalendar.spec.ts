import { describe, expect, it } from 'vitest'
import {
  checkBedCompanions,
  computeHarvestEstimate,
  computePlantingWindow,
  generateGardenCalendar,
} from '@/lib/trellis/calendar'
import { PLANTS_SEED } from '@/lib/trellis/plantData'

const bySlug = (slug: string) => PLANTS_SEED.find((p) => p.slug === slug)!

describe('Trellis planting calendar, harvest, and companion math', () => {
  it('computes indoor start and transplant dates for tomatoes around last frost', () => {
    const tomato = bySlug('tomato')
    const win = computePlantingWindow(tomato, '2026-04-15', '2026-11-01', '2026-02-20')
    expect(win.indoorStartDate).toBe('2026-03-04')
    expect(win.transplantDate).toBe('2026-04-29')
    expect(win.primaryAction).toBe('Indoor start')
    expect(win.harvestStartDate > '2026-06-30').toBe(true)
  })

  it('computes succession sowings for fast-maturing lettuce', () => {
    const lettuce = bySlug('lettuce')
    const win = computePlantingWindow(lettuce, '2026-04-15', '2026-11-01', '2026-03-18')
    expect(win.directSowStartDate).toBe('2026-03-18')
    expect(win.successionDates.length).toBeGreaterThan(2)
  })

  it('computes harvest weight forecasts from quantity and yield per plant', () => {
    const tomato = bySlug('tomato')
    const estimate = computeHarvestEstimate(tomato, 3, '2026-05-01', '2026-04-15')
    expect(estimate.avgLb).toBe(30)
    expect(estimate.minLb).toBe(24)
    expect(estimate.weeklyForecastLabel).toContain('~30 lb tomato')
  })

  it('detects good companions (tomato + basil) and conflicts (tomato + cabbage)', () => {
    const tomato = bySlug('tomato')
    const basil = bySlug('basil')
    const cabbage = bySlug('cabbage')
    const report = checkBedCompanions(tomato, [basil, cabbage])
    expect(report.goodNeighbors.some((n) => n.slug === 'basil')).toBe(true)
    expect(report.conflicts.some((c) => c.slug === 'cabbage')).toBe(true)
  })

  it('generates sorted garden calendar timeline rows', () => {
    const rows = generateGardenCalendar(
      [
        { plant: bySlug('basil') },
        { plant: bySlug('carrot') },
        { plant: bySlug('tomato') },
      ],
      '2026-04-15',
      '2026-11-01',
      '2026-04-01',
    )
    expect(rows).toHaveLength(3)
    expect(rows[0].date <= rows[1].date).toBe(true)
    expect(rows[1].date <= rows[2].date).toBe(true)
  })
})
