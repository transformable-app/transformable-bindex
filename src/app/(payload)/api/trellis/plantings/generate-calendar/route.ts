import config from '@payload-config'
import { getPayload } from 'payload'
import { generateGardenCalendar, type PlantCalendarSpec } from '@/lib/trellis/calendar'
import { PLANTS_SEED } from '@/lib/trellis/plantData'
import { calendarGenerateInput } from '@/lib/trellis/schema'
import { lookupZoneFromLocation } from '@/lib/trellis/zones'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed = calendarGenerateInput.safeParse(body ?? {})
  if (!parsed.success) {
    return Response.json({ error: 'Invalid calendar request' }, { status: 400 })
  }

  const zoneResolved = lookupZoneFromLocation({ zone: parsed.data.zone || '8b' })
  const lastFrostDate = parsed.data.lastFrostDate || zoneResolved.lastFrostDate
  const firstFrostDate = parsed.data.firstFrostDate || zoneResolved.firstFrostDate
  const slugs = parsed.data.plantSlugs?.length
    ? parsed.data.plantSlugs
    : ['tomato', 'basil', 'carrot', 'lettuce']

  let specs: PlantCalendarSpec[] = []
  try {
    const payload = await getPayload({ config })
    const found = await payload.find({
      collection: 'plants',
      where: { slug: { in: slugs } },
      limit: slugs.length,
      depth: 0,
      overrideAccess: true,
    })
    specs = found.docs as unknown as PlantCalendarSpec[]
  } catch {
    specs = []
  }

  if (specs.length === 0) {
    specs = PLANTS_SEED.filter((p) => slugs.includes(p.slug))
  }

  const rows = generateGardenCalendar(
    specs.map((plant) => ({ plant })),
    lastFrostDate,
    firstFrostDate,
  )

  return Response.json({ lastFrostDate, firstFrostDate, rows })
}
