import { lookupZoneFromLocation } from '@/lib/trellis/zones'
import { zoneLookupInput } from '@/lib/trellis/schema'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = zoneLookupInput.safeParse(body ?? {})
  if (!parsed.success) {
    return Response.json({ error: 'Invalid location query' }, { status: 400 })
  }

  const resolved = lookupZoneFromLocation(parsed.data)
  return Response.json({
    zone: resolved.zone,
    lastFrostDate: resolved.lastFrostDate,
    firstFrostDate: resolved.firstFrostDate,
    locationLabel: resolved.locationLabel,
    lat: resolved.lat,
    lng: resolved.lng,
    hardinessNotes: resolved.zoneRecord.hardinessNotes,
  })
}
