import { describe, expect, it } from 'vitest'
import {
  lookupZoneByCode,
  lookupZoneFromLatLng,
  lookupZoneFromLocation,
  parseZoneNumber,
  resolveFrostDatesForYear,
} from '@/lib/trellis/zones'

describe('Trellis USDA zone & frost date lookup', () => {
  it('resolves Portland, OR to Zone 8b with April 15 / Nov 1 frost dates', () => {
    const res = lookupZoneFromLocation({ query: 'Portland, OR', year: 2026 })
    expect(res.zone).toBe('8b')
    expect(res.locationLabel).toBe('Portland, OR')
    expect(res.lastFrostDate).toBe('2026-04-15')
    expect(res.firstFrostDate).toBe('2026-11-01')
  })

  it('resolves lat/lng in the Pacific Northwest to Zone 8b', () => {
    const res = lookupZoneFromLatLng(45.5152, -122.6784, 2026)
    expect(res.zone).toBe('8b')
    expect(res.locationLabel).toBe('Portland, OR')
  })

  it('resolves Minneapolis and Denver to colder inland zones', () => {
    const mpls = lookupZoneFromLocation({ query: 'Minneapolis', year: 2026 })
    const denver = lookupZoneFromLocation({ query: 'Denver', year: 2026 })
    expect(parseZoneNumber(mpls.zone)).toBeLessThan(6)
    expect(parseZoneNumber(denver.zone)).toBeLessThan(6.5)
  })

  it('falls back cleanly for direct zone code lookup', () => {
    const zone = lookupZoneByCode('6a')
    expect(zone.zoneId).toBe('6a')
    const frost = resolveFrostDatesForYear('6a', 2026)
    expect(frost.lastFrostDate).toBe('2026-04-22')
    expect(frost.firstFrostDate).toBe('2026-10-15')
  })
})
