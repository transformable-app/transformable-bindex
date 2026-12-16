export type ZoneRecord = {
  zoneId: string
  numeric: number
  minTempF: number
  maxTempF: number
  lastFrostMonthDay: string
  firstFrostMonthDay: string
  hardinessNotes: string
}

export const USDA_ZONES: ZoneRecord[] = [
  {
    zoneId: '3a',
    numeric: 3,
    minTempF: -40,
    maxTempF: -35,
    lastFrostMonthDay: '05-25',
    firstFrostMonthDay: '09-10',
    hardinessNotes: 'Short, intense summer; start warm-season crops indoors 6-8 weeks early.',
  },
  {
    zoneId: '3b',
    numeric: 3.5,
    minTempF: -35,
    maxTempF: -30,
    lastFrostMonthDay: '05-20',
    firstFrostMonthDay: '09-15',
    hardinessNotes: 'Short growing window; favor cold-hardy brassicas, peas, and root crops.',
  },
  {
    zoneId: '4a',
    numeric: 4,
    minTempF: -30,
    maxTempF: -25,
    lastFrostMonthDay: '05-15',
    firstFrostMonthDay: '09-22',
    hardinessNotes: 'Cool springs; mulch heavily and select early-maturing tomato varieties.',
  },
  {
    zoneId: '4b',
    numeric: 4.5,
    minTempF: -25,
    maxTempF: -20,
    lastFrostMonthDay: '05-10',
    firstFrostMonthDay: '09-28',
    hardinessNotes: 'About 135 frost-free days; row covers extend spring and fall harvests.',
  },
  {
    zoneId: '5a',
    numeric: 5,
    minTempF: -20,
    maxTempF: -15,
    lastFrostMonthDay: '05-05',
    firstFrostMonthDay: '10-05',
    hardinessNotes: 'Classic four-season climate; direct sow cool crops in April.',
  },
  {
    zoneId: '5b',
    numeric: 5.5,
    minTempF: -15,
    maxTempF: -10,
    lastFrostMonthDay: '04-30',
    firstFrostMonthDay: '10-10',
    hardinessNotes: 'Mid-spring last frost; great for succession lettuce, carrots, and garlic.',
  },
  {
    zoneId: '6a',
    numeric: 6,
    minTempF: -10,
    maxTempF: -5,
    lastFrostMonthDay: '04-22',
    firstFrostMonthDay: '10-15',
    hardinessNotes: '170+ frost-free days; supports full summer fruiting crops and fall greens.',
  },
  {
    zoneId: '6b',
    numeric: 6.5,
    minTempF: -5,
    maxTempF: 0,
    lastFrostMonthDay: '04-15',
    firstFrostMonthDay: '10-22',
    hardinessNotes: 'Balanced spring and fall; ideal for two full rounds of cool-season crops.',
  },
  {
    zoneId: '7a',
    numeric: 7,
    minTempF: 0,
    maxTempF: 5,
    lastFrostMonthDay: '04-10',
    firstFrostMonthDay: '10-28',
    hardinessNotes: 'Long warm season; overwinter spinach and garlic easily.',
  },
  {
    zoneId: '7b',
    numeric: 7.5,
    minTempF: 5,
    maxTempF: 10,
    lastFrostMonthDay: '04-02',
    firstFrostMonthDay: '11-04',
    hardinessNotes: '210+ frost-free days; shade cloth helps tender greens in midsummer.',
  },
  {
    zoneId: '8a',
    numeric: 8,
    minTempF: 10,
    maxTempF: 15,
    lastFrostMonthDay: '03-22',
    firstFrostMonthDay: '11-12',
    hardinessNotes: 'Mild winters; plant cool-season greens in late winter and autumn.',
  },
  {
    zoneId: '8b',
    numeric: 8.5,
    minTempF: 15,
    maxTempF: 20,
    lastFrostMonthDay: '03-10',
    firstFrostMonthDay: '11-20',
    hardinessNotes: 'Mild southern or maritime garden belt; long spring-to-autumn window with two cool-crop seasons.',
  },
  {
    zoneId: '9a',
    numeric: 9,
    minTempF: 20,
    maxTempF: 25,
    lastFrostMonthDay: '02-25',
    firstFrostMonthDay: '11-28',
    hardinessNotes: 'Early spring planting; summer heat favors okra, peppers, and sweet potatoes.',
  },
  {
    zoneId: '9b',
    numeric: 9.5,
    minTempF: 25,
    maxTempF: 30,
    lastFrostMonthDay: '02-10',
    firstFrostMonthDay: '12-10',
    hardinessNotes: 'Nearly year-round growing; grow tomatoes in spring and autumn.',
  },
  {
    zoneId: '10a',
    numeric: 10,
    minTempF: 30,
    maxTempF: 35,
    lastFrostMonthDay: '01-30',
    firstFrostMonthDay: '12-20',
    hardinessNotes: 'Rare light frosts; focus on heat tolerance and winter kitchen gardens.',
  },
  {
    zoneId: '10b',
    numeric: 10.5,
    minTempF: 35,
    maxTempF: 40,
    lastFrostMonthDay: '01-15',
    firstFrostMonthDay: '12-28',
    hardinessNotes: 'Subtropical frost-free belt; winter is prime season for leafy greens and herbs.',
  },
  {
    zoneId: '11a',
    numeric: 11,
    minTempF: 40,
    maxTempF: 45,
    lastFrostMonthDay: '01-05',
    firstFrostMonthDay: '12-31',
    hardinessNotes: 'Tropical year-round cultivation; manage summer humidity and rain.',
  },
]

const CITY_ZONES: Array<{
  pattern: RegExp
  locationLabel: string
  zone: string
  lat: number
  lng: number
  lastFrostMonthDay?: string
  firstFrostMonthDay?: string
}> = [
  { pattern: /portland/i, locationLabel: 'Portland, OR', zone: '8b', lat: 45.5152, lng: -122.6784, lastFrostMonthDay: '04-15', firstFrostMonthDay: '11-01' },
  { pattern: /seattle|tacoma/i, locationLabel: 'Seattle, WA', zone: '8b', lat: 47.6062, lng: -122.3321, lastFrostMonthDay: '04-10', firstFrostMonthDay: '11-05' },
  { pattern: /san francisco|oakland|berkeley/i, locationLabel: 'San Francisco, CA', zone: '10a', lat: 37.7749, lng: -122.4194 },
  { pattern: /los angeles|pasadena/i, locationLabel: 'Los Angeles, CA', zone: '10a', lat: 34.0522, lng: -118.2437 },
  { pattern: /denver|boulder/i, locationLabel: 'Denver, CO', zone: '5b', lat: 39.7392, lng: -104.9903 },
  { pattern: /austin/i, locationLabel: 'Austin, TX', zone: '9a', lat: 30.2672, lng: -97.7431 },
  { pattern: /chicago/i, locationLabel: 'Chicago, IL', zone: '6a', lat: 41.8781, lng: -87.6298 },
  { pattern: /minneapolis|st\.? paul/i, locationLabel: 'Minneapolis, MN', zone: '4b', lat: 44.9778, lng: -93.265 },
  { pattern: /new york|brooklyn|manhattan/i, locationLabel: 'New York, NY', zone: '7b', lat: 40.7128, lng: -74.006 },
  { pattern: /boston|cambridge/i, locationLabel: 'Boston, MA', zone: '6b', lat: 42.3601, lng: -71.0589 },
  { pattern: /atlanta/i, locationLabel: 'Atlanta, GA', zone: '8a', lat: 33.749, lng: -84.388 },
  { pattern: /miami/i, locationLabel: 'Miami, FL', zone: '11a', lat: 25.7617, lng: -80.1918 },
  { pattern: /phoenix|tucson/i, locationLabel: 'Phoenix, AZ', zone: '9b', lat: 33.4484, lng: -112.074 },
  { pattern: /asheville|raleigh|durham/i, locationLabel: 'Raleigh, NC', zone: '8a', lat: 35.7796, lng: -78.6382 },
]

export function lookupZoneByCode(zoneCode: string): ZoneRecord {
  const normalized = zoneCode.trim().toLowerCase()
  return (
    USDA_ZONES.find((z) => z.zoneId === normalized) ??
    USDA_ZONES.find((z) => z.zoneId.startsWith(normalized)) ??
    USDA_ZONES.find((z) => z.zoneId === '7a')!
  )
}

export function resolveFrostDatesForYear(
  zoneCode: string,
  year = new Date().getUTCFullYear(),
  overrideLast?: string,
  overrideFirst?: string,
): { lastFrostDate: string; firstFrostDate: string } {
  const z = lookupZoneByCode(zoneCode)
  return {
    lastFrostDate: `${year}-${overrideLast ?? z.lastFrostMonthDay}`,
    firstFrostDate: `${year}-${overrideFirst ?? z.firstFrostMonthDay}`,
  }
}

export function parseZoneNumber(zoneCode: string | number | null | undefined): number {
  if (typeof zoneCode === 'number' && Number.isFinite(zoneCode)) return zoneCode
  if (!zoneCode) return 7
  const match = String(zoneCode).trim().toLowerCase().match(/^(\d{1,2})([ab])?$/)
  if (!match) return 7
  const base = Number(match[1])
  return match[2] === 'b' ? base + 0.5 : base
}

export function lookupZoneFromLatLng(
  lat: number,
  lng: number,
  year = new Date().getUTCFullYear(),
): {
  zone: string
  zoneRecord: ZoneRecord
  lastFrostDate: string
  firstFrostDate: string
  locationLabel: string
} {
  // Check Pacific Northwest maritime mild band (west of Cascades, 42N..49N)
  if (lat >= 42 && lat <= 49.5 && lng <= -121.5 && lng >= -125.5) {
    const zone = '8b'
    const zoneRecord = lookupZoneByCode(zone)
    const isSeattle = lat >= 46.8
    const frost = resolveFrostDatesForYear(
      zone,
      year,
      isSeattle ? '04-10' : '04-15',
      isSeattle ? '11-05' : '11-01',
    )
    const locationLabel = isSeattle ? 'Seattle, WA' : 'Portland, OR'
    return { zone, zoneRecord, ...frost, locationLabel }
  }

  // California coast
  if (lat >= 32.5 && lat <= 41.5 && lng <= -117 && lng >= -124.5) {
    const zone = lat >= 38.5 ? '9b' : '10a'
    const zoneRecord = lookupZoneByCode(zone)
    const frost = resolveFrostDatesForYear(zone, year)
    const locationLabel = lat >= 36 ? 'San Francisco Bay, CA' : 'Southern California'
    return { zone, zoneRecord, ...frost, locationLabel }
  }

  // General latitude-based climate model with coastal moderation
  const absLat = Math.abs(lat)
  const coastalBonus = lng > -81 || lng < -118 ? 0.5 : 0
  const mountainPenalty = lng > -114 && lng < -102 && absLat > 34 ? -1.5 : 0
  const rawZone = 14 - (absLat - 18) * 0.27 + coastalBonus + mountainPenalty
  const clamped = Math.max(3, Math.min(11, Math.round(rawZone * 2) / 2))
  const whole = Math.floor(clamped)
  const half = clamped - whole >= 0.5 ? 'b' : 'a'
  const zone = `${whole}${half}`
  const zoneRecord = lookupZoneByCode(zone)
  const frost = resolveFrostDatesForYear(zone, year)

  return {
    zone: zoneRecord.zoneId,
    zoneRecord,
    ...frost,
    locationLabel: `${lat.toFixed(2)}, ${lng.toFixed(2)}`,
  }
}

export function lookupZoneFromLocation(input: {
  lat?: number
  lng?: number
  query?: string
  zone?: string
  year?: number
}) {
  const year = input.year ?? new Date().getUTCFullYear()
  if (input.zone) {
    const zoneRecord = lookupZoneByCode(input.zone)
    return {
      zone: zoneRecord.zoneId,
      zoneRecord,
      ...resolveFrostDatesForYear(zoneRecord.zoneId, year),
      locationLabel: input.query?.trim() || `Zone ${zoneRecord.zoneId}`,
      lat: input.lat ?? 45.5152,
      lng: input.lng ?? -122.6784,
    }
  }
  if (input.query) {
    const match = CITY_ZONES.find((c) => c.pattern.test(input.query!))
    if (match) {
      const zoneRecord = lookupZoneByCode(match.zone)
      return {
        zone: zoneRecord.zoneId,
        zoneRecord,
        ...resolveFrostDatesForYear(
          zoneRecord.zoneId,
          year,
          match.lastFrostMonthDay,
          match.firstFrostMonthDay,
        ),
        locationLabel: match.locationLabel,
        lat: match.lat,
        lng: match.lng,
      }
    }
  }
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    const resolved = lookupZoneFromLatLng(input.lat, input.lng, year)
    return {
      ...resolved,
      lat: input.lat,
      lng: input.lng,
    }
  }
  const fallback = lookupZoneByCode('8b')
  return {
    zone: fallback.zoneId,
    zoneRecord: fallback,
    ...resolveFrostDatesForYear(fallback.zoneId, year),
    locationLabel: input.query?.trim() || 'Portland, OR',
    lat: 45.5152,
    lng: -122.6784,
  }
}
