import type { Endpoint, PayloadRequest } from 'payload'
import { APIError } from 'payload'
import { z } from 'zod'
import { buildDemoSnapshot } from '@/lib/trellis/demoGardenServer'
import {
  FREE_MAX_DISTINCT_PLANTS,
  FREE_MAX_GARDENS,
  isPaidEntitlement,
  type UserEntitlements,
} from '@/lib/trellis/pricing'
import { lookupZoneFromLocation } from '@/lib/trellis/zones'
import {
  checkBedCompanions,
  generateGardenCalendar,
  type PlantCalendarSpec,
} from '@/lib/trellis/calendar'
import { PLANTS_SEED } from '@/lib/trellis/plantData'
import * as s from '@/lib/trellis/schema'

class Problem extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code)
  }
}

function fail(status = 404, code = 'NOT_FOUND'): never {
  throw new Problem(status, code)
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

const idOf = (v: unknown): string => {
  if (typeof v === 'string') return v
  if (v && typeof v === 'object' && 'id' in v && typeof (v as { id?: unknown }).id === 'string') {
    return (v as { id: string }).id
  }
  return ''
}

function serializePlant(doc: Record<string, unknown>) {
  const family =
    doc.family && typeof doc.family === 'object' ? (doc.family as Record<string, unknown>) : null
  const companions = Array.isArray(doc.companionPlants)
    ? doc.companionPlants
        .map((c) => (c && typeof c === 'object' ? (c as { slug?: string }).slug : undefined))
        .filter((v): v is string => Boolean(v))
    : []
  const avoids = Array.isArray(doc.avoidCompanions)
    ? doc.avoidCompanions
        .map((c) => (c && typeof c === 'object' ? (c as { slug?: string }).slug : undefined))
        .filter((v): v is string => Boolean(v))
    : []
  return {
    id: String(doc.id ?? ''),
    slug: String(doc.slug ?? ''),
    name: String(doc.name ?? ''),
    botanicalName: (doc.botanicalName as string | null) ?? null,
    icon: String(doc.icon || '🌱'),
    type: String(doc.type || 'vegetable'),
    familySlug: family?.slug ? String(family.slug) : null,
    sunlight: String(doc.sunlight || 'full-sun'),
    sunHoursRequired: typeof doc.sunHoursRequired === 'number' ? doc.sunHoursRequired : 6,
    spacingIn: Number(doc.spacingIn ?? 12),
    rowSpacingIn: typeof doc.rowSpacingIn === 'number' ? doc.rowSpacingIn : 18,
    depthIn: typeof doc.depthIn === 'number' ? doc.depthIn : 0.25,
    daysToMaturityMin: Number(doc.daysToMaturityMin ?? 55),
    daysToMaturityMax: Number(doc.daysToMaturityMax ?? 75),
    plantingMethod: (doc.plantingMethod as PlantCalendarSpec['plantingMethod']) || 'direct-sow',
    startIndoorsWeeksBeforeFrost:
      typeof doc.startIndoorsWeeksBeforeFrost === 'number'
        ? doc.startIndoorsWeeksBeforeFrost
        : null,
    directSowWeeksAfterFrost:
      typeof doc.directSowWeeksAfterFrost === 'number' ? doc.directSowWeeksAfterFrost : null,
    directSowWeeksBeforeFrost:
      typeof doc.directSowWeeksBeforeFrost === 'number' ? doc.directSowWeeksBeforeFrost : null,
    waterNeeds: (doc.waterNeeds as string | null) ?? 'medium',
    wateringIntervalDays:
      typeof doc.wateringIntervalDays === 'number' ? doc.wateringIntervalDays : 3,
    yieldPerPlantLb: typeof doc.yieldPerPlantLb === 'number' ? doc.yieldPerPlantLb : 1,
    summary: (doc.summary as string | null) ?? null,
    careTip: (doc.careTip as string | null) ?? null,
    companionSlugs: companions,
    avoidSlugs: avoids,
  }
}

async function resolvePlantSpecBySlug(
  req: PayloadRequest,
  slug: string,
): Promise<PlantCalendarSpec | null> {
  const found = await req.payload.find({
    collection: 'plants',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
    req,
  })
  if (found.docs[0]) {
    const serialized = serializePlant(found.docs[0] as unknown as Record<string, unknown>)
    return {
      ...serialized,
      id: serialized.id,
    }
  }
  const seed = PLANTS_SEED.find((p) => p.slug === slug)
  return seed ?? null
}

async function handle(req: PayloadRequest, action: string) {
  const { payload, user } = req

  if (action === 'config') {
    return json({
      apiVersion: '1',
      capabilities: {
        gardens: true,
        calendar: true,
        journal: true,
        seeds: true,
        reminders: true,
        weather: true,
      },
    })
  }

  if (action === 'demo') {
    return json(await buildDemoSnapshot(payload))
  }

  if (action === 'zoneLookup') {
    const body = await req.json?.().catch(() => null)
    const parsed = s.zoneLookupInput.safeParse(body ?? {})
    if (!parsed.success) fail(400, 'INVALID_ZONE_INPUT')
    const resolved = lookupZoneFromLocation(parsed.data)
    return json({
      zone: resolved.zone,
      lastFrostDate: resolved.lastFrostDate,
      firstFrostDate: resolved.firstFrostDate,
      locationLabel: resolved.locationLabel,
      lat: resolved.lat,
      lng: resolved.lng,
      hardinessNotes: resolved.zoneRecord.hardinessNotes,
    })
  }

  if (action === 'plants') {
    const url = new URL(req.url!)
    const q = url.searchParams.get('q')?.trim().toLowerCase()
    const type = url.searchParams.get('type')?.trim()
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? 100)))
    const where: Record<string, unknown> = { status: { equals: 'published' } }
    if (type) where.type = { equals: type }
    if (q) where.name = { contains: q }

    const res = await payload.find({
      collection: 'plants',
      where: where as never,
      limit,
      depth: 1,
      overrideAccess: true,
      req,
    })
    if (res.docs.length > 0) {
      return json({
        docs: res.docs.map((d) => serializePlant(d as unknown as Record<string, unknown>)),
      })
    }
    const filtered = PLANTS_SEED.filter((p) => {
      if (type && p.type !== type) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.slug.includes(q)) return false
      return true
    }).slice(0, limit)
    return json({ docs: filtered })
  }

  if (action === 'plant') {
    const slug = String(req.routeParams?.slug ?? '')
    const found = await payload.find({
      collection: 'plants',
      where: { slug: { equals: slug } },
      limit: 1,
      depth: 1,
      overrideAccess: true,
      req,
    })
    if (found.docs[0]) {
      return json(serializePlant(found.docs[0] as unknown as Record<string, unknown>))
    }
    const seed = PLANTS_SEED.find((p) => p.slug === slug)
    if (!seed) fail(404, 'PLANT_NOT_FOUND')
    return json(seed)
  }

  if (action === 'companionsCheck') {
    const body = await req.json?.().catch(() => null)
    const parsed = s.companionCheckInput.safeParse(body)
    if (!parsed.success) fail(400, 'INVALID_INPUT')
    const candidate = await resolvePlantSpecBySlug(req, parsed.data.candidateSlug)
    if (!candidate) fail(404, 'PLANT_NOT_FOUND')
    const bedPlants = (
      await Promise.all(parsed.data.bedPlantSlugs.map((slug) => resolvePlantSpecBySlug(req, slug)))
    ).filter((p): p is PlantCalendarSpec => Boolean(p))
    return json(checkBedCompanions(candidate, bedPlants))
  }

  if (!user || user.collection !== 'users') fail(401, 'SIGN_IN_REQUIRED')

  const opts = { req, user, overrideAccess: false, depth: 0 } as const
  const p = req.routeParams ?? {}
  const input = ['POST', 'PATCH', 'PUT'].includes(req.method!)
    ? await req.json?.().catch(() => null)
    : undefined

  if (action === 'me') {
    const [plantingsRes, gardensRes] = await Promise.all([
      payload.find({
        ...opts,
        collection: 'plantings',
        where: {
          and: [{ user: { equals: user.id } }, { status: { in: ['planned', 'active'] } }],
        },
        limit: 500,
      }),
      payload.count({
        ...opts,
        collection: 'gardens',
        where: { user: { equals: user.id } },
      }),
    ])
    const distinctPlantCount = new Set(
      plantingsRes.docs.map((d) => idOf(d.plant)).filter(Boolean),
    ).size
    const userDoc = user as unknown as {
      name?: string | null
      roleNames?: string[]
      locationLabel?: string | null
      homeLat?: number | null
      homeLng?: number | null
      zone?: string | null
      lastFrostDate?: string | null
      firstFrostDate?: string | null
      units?: 'imperial' | 'metric'
      onboardingCompleted?: boolean
      entitlements?: UserEntitlements
    }
    const entitlements = userDoc.entitlements ?? { tier: 'free', expiresAt: null, source: null }
    return json({
      id: user.id,
      email: user.email,
      name: userDoc.name ?? null,
      roleNames: Array.isArray(userDoc.roleNames) ? userDoc.roleNames : [],
      locationLabel: userDoc.locationLabel ?? null,
      homeLat: typeof userDoc.homeLat === 'number' ? userDoc.homeLat : null,
      homeLng: typeof userDoc.homeLng === 'number' ? userDoc.homeLng : null,
      zone: userDoc.zone ?? null,
      lastFrostDate: userDoc.lastFrostDate ?? null,
      firstFrostDate: userDoc.firstFrostDate ?? null,
      units: userDoc.units === 'metric' ? 'metric' : 'imperial',
      onboardingCompleted: Boolean(userDoc.onboardingCompleted),
      entitlements,
      isPro: isPaidEntitlement(entitlements),
      distinctPlantCount,
      freePlantLimit: FREE_MAX_DISTINCT_PLANTS,
      gardenCount: gardensRes.totalDocs,
      freeGardenLimit: FREE_MAX_GARDENS,
      capabilities: {
        gardens: true,
        calendar: true,
        journal: true,
        seeds: true,
        reminders: true,
        weather: true,
      },
    })
  }

  if (action === 'onboarding') {
    const parsed = s.onboardingInput.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_ONBOARDING_INPUT')
    const data = parsed.data
    const zoneResolved = lookupZoneFromLocation({
      lat: data.lat,
      lng: data.lng,
      query: data.locationLabel,
      zone: data.zone,
    })
    const zone = data.zone || zoneResolved.zone
    const lastFrostDate = data.lastFrostDate || zoneResolved.lastFrostDate
    const firstFrostDate = data.firstFrostDate || zoneResolved.firstFrostDate

    await payload.update({
      collection: 'users',
      id: user.id,
      data: {
        locationLabel: data.locationLabel,
        homeLat: data.lat ?? zoneResolved.lat,
        homeLng: data.lng ?? zoneResolved.lng,
        zone,
        lastFrostDate,
        firstFrostDate,
        units: data.units,
        onboardingCompleted: true,
        spaceProfile: data.spaceProfile,
        goals: data.goals,
      },
      overrideAccess: true,
      req,
    })

    const existingGardens = await payload.find({
      ...opts,
      collection: 'gardens',
      where: { user: { equals: user.id } },
      limit: 1,
    })

    const garden =
      existingGardens.docs[0] ??
      (await payload.create({
        ...opts,
        collection: 'gardens',
        data: {
          user: user.id,
          name: data.gardenName,
          locationLabel: data.locationLabel,
          lat: data.lat ?? zoneResolved.lat,
          lng: data.lng ?? zoneResolved.lng,
          zone,
          lastFrostDate,
          firstFrostDate,
          spaceProfile: data.spaceProfile,
        },
      }))

    const existingBeds = await payload.find({
      ...opts,
      collection: 'beds',
      where: { garden: { equals: garden.id } },
      limit: 10,
    })

    const beds =
      existingBeds.docs.length > 0
        ? existingBeds.docs
        : [
            await payload.create({
              ...opts,
              collection: 'beds',
              data: {
                user: user.id,
                garden: garden.id,
                name: 'Main bed',
                shape: 'rect',
                widthFt: data.spaceProfile?.bedWidthFt ?? 4,
                lengthFt: data.spaceProfile?.bedLengthFt ?? 8,
                cols: 4,
                rows: 3,
              },
            }),
          ]

    const createdPlantings = []
    if (data.plantSlugs?.length && beds[0]) {
      for (let i = 0; i < data.plantSlugs.length; i++) {
        const plantDoc = await payload.find({
          collection: 'plants',
          where: { slug: { equals: data.plantSlugs[i] } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })
        if (!plantDoc.docs[0]) continue
        const planting = await payload.create({
          ...opts,
          collection: 'plantings',
          data: {
            user: user.id,
            garden: garden.id,
            bed: beds[0].id,
            plant: plantDoc.docs[0].id,
            quantity: 2,
            gridIndex: i,
            status: 'planned',
          },
        })
        createdPlantings.push(planting)
      }
    }

    return json({ garden, beds, plantings: createdPlantings }, 201)
  }

  if (action === 'gardensList') {
    const res = await payload.find({
      ...opts,
      collection: 'gardens',
      where: { user: { equals: user.id } },
      limit: 50,
      sort: '-updatedAt',
    })
    return json({ docs: res.docs })
  }

  if (action === 'gardensCreate') {
    const parsed = s.gardenCreate.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_GARDEN_INPUT')
    const resolved = lookupZoneFromLocation({
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      query: parsed.data.locationLabel,
      zone: parsed.data.zone,
    })
    const created = await payload.create({
      ...opts,
      collection: 'gardens',
      data: {
        user: user.id,
        name: parsed.data.name,
        locationLabel: parsed.data.locationLabel || resolved.locationLabel,
        lat: parsed.data.lat ?? resolved.lat,
        lng: parsed.data.lng ?? resolved.lng,
        zone: parsed.data.zone || resolved.zone,
        lastFrostDate: parsed.data.lastFrostDate || resolved.lastFrostDate,
        firstFrostDate: parsed.data.firstFrostDate || resolved.firstFrostDate,
        sunExposureNotes: parsed.data.sunExposureNotes,
      },
    })
    return json(created, 201)
  }

  if (action === 'gardenDetail') {
    const gardenId = s.objectId.parse(p.gardenId)
    const garden = await payload.findByID({
      ...opts,
      collection: 'gardens',
      id: gardenId,
    })
    if (!garden) fail(404, 'GARDEN_NOT_FOUND')

    const [bedsRes, plantingsRes, journalRes, remindersRes, seedsRes] = await Promise.all([
      payload.find({
        ...opts,
        collection: 'beds',
        where: { garden: { equals: gardenId } },
        limit: 100,
      }),
      payload.find({
        ...opts,
        collection: 'plantings',
        where: { garden: { equals: gardenId } },
        depth: 1,
        limit: 200,
      }),
      payload.find({
        ...opts,
        collection: 'journal-entries',
        where: { garden: { equals: gardenId } },
        depth: 1,
        sort: '-entryDate',
        limit: 100,
      }),
      payload.find({
        ...opts,
        collection: 'reminders',
        where: { user: { equals: user.id } },
        sort: 'dueDate',
        limit: 100,
      }),
      payload.find({
        ...opts,
        collection: 'seed-inventory',
        where: { user: { equals: user.id } },
        depth: 1,
        limit: 200,
      }),
    ])

    const plantings = plantingsRes.docs.map((doc) => {
      const plant =
        doc.plant && typeof doc.plant === 'object'
          ? (doc.plant as unknown as Record<string, unknown>)
          : null
      return {
        id: doc.id,
        gardenId: idOf(doc.garden),
        bedId: idOf(doc.bed),
        plantId: idOf(doc.plant),
        plantSlug: plant?.slug ? String(plant.slug) : '',
        plantName: plant?.name ? String(plant.name) : 'Crop',
        plantIcon: plant?.icon ? String(plant.icon) : '🌱',
        varietyName: doc.varietyName ?? null,
        quantity: doc.quantity,
        gridIndex: doc.gridIndex ?? null,
        rowOrBlockPosition: doc.rowOrBlockPosition ?? null,
        plantedDate: doc.plantedDate ?? null,
        expectedHarvestStart: doc.expectedHarvestStart ?? null,
        expectedHarvestEnd: doc.expectedHarvestEnd ?? null,
        status: doc.status,
        notes: doc.notes ?? null,
        revision: doc.revision,
        _plantSpec: plant ? serializePlant(plant) : null,
      }
    })

    const lastFrost = garden.lastFrostDate || `${new Date().getUTCFullYear()}-04-15`
    const firstFrost = garden.firstFrostDate || `${new Date().getUTCFullYear()}-11-01`
    const calendar = generateGardenCalendar(
      plantings
        .filter((pl) => pl._plantSpec)
        .map((pl) => ({
          plantingId: pl.id,
          plant: pl._plantSpec as PlantCalendarSpec,
          plantedDate: pl.plantedDate,
        })),
      lastFrost,
      firstFrost,
    )

    return json({
      garden,
      beds: bedsRes.docs.map((b) => ({ ...b, gardenId: idOf(b.garden) })),
      plantings: plantings.map(({ _plantSpec: _, ...rest }) => rest),
      calendar,
      journal: journalRes.docs.map((j) => ({
        id: j.id,
        gardenId: idOf(j.garden),
        plantingId: idOf(j.planting) || null,
        entryDate: j.entryDate,
        note: j.note,
        photoUrls: Array.isArray(j.photos)
          ? j.photos
              .map((ph) => (ph && typeof ph === 'object' ? (ph as { url?: string }).url : null))
              .filter((v): v is string => Boolean(v))
          : [],
        weatherSnapshot: j.weatherSnapshot ?? null,
        revision: j.revision,
      })),
      reminders: remindersRes.docs,
      seeds: seedsRes.docs.map((sDoc) => {
        const plant =
          sDoc.plant && typeof sDoc.plant === 'object'
            ? (sDoc.plant as unknown as Record<string, unknown>)
            : null
        return {
          id: sDoc.id,
          plantId: idOf(sDoc.plant) || null,
          plantSlug: plant?.slug ? String(plant.slug) : null,
          cropName: sDoc.cropName,
          varietyName: sDoc.varietyName ?? null,
          packetQty: sDoc.packetQty,
          openedOn: sDoc.openedOn ?? null,
          storedIn: sDoc.storedIn ?? null,
          viabilityYears: sDoc.viabilityYears ?? null,
          revision: sDoc.revision,
        }
      }),
    })
  }

  if (action === 'bedsCreate') {
    const gardenId = s.objectId.parse(p.gardenId)
    const parsed = s.bedCreate.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_BED_INPUT')
    const garden = await payload.findByID({ ...opts, collection: 'gardens', id: gardenId })
    if (!garden) fail(404, 'GARDEN_NOT_FOUND')
    const created = await payload.create({
      ...opts,
      collection: 'beds',
      data: {
        ...parsed.data,
        user: user.id,
        garden: gardenId,
      },
    })
    return json({ ...created, gardenId }, 201)
  }

  if (action === 'bedPatch') {
    const bedId = s.objectId.parse(p.bedId)
    const parsed = s.bedPatch.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_BED_INPUT')
    const updated = await payload.update({
      ...opts,
      collection: 'beds',
      id: bedId,
      data: parsed.data,
    })
    return json({ ...updated, gardenId: idOf(updated.garden) })
  }

  if (action === 'plantingsCreate') {
    const gardenId = s.objectId.parse(p.gardenId)
    const parsed = s.plantingCreate.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_PLANTING_INPUT')

    const garden = await payload.findByID({ ...opts, collection: 'gardens', id: gardenId })
    if (!garden) fail(404, 'GARDEN_NOT_FOUND')

    let plantId = parsed.data.plantId
    if (!plantId && parsed.data.plantSlug) {
      const plantRes = await payload.find({
        collection: 'plants',
        where: { slug: { equals: parsed.data.plantSlug } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
      plantId = plantRes.docs[0]?.id
    }
    if (!plantId) fail(400, 'PLANT_REQUIRED')

    if (parsed.data.clientId) {
      const existing = await payload.find({
        ...opts,
        collection: 'plantings',
        where: {
          and: [{ user: { equals: user.id } }, { clientId: { equals: parsed.data.clientId } }],
        },
        limit: 1,
      })
      if (existing.docs[0]) return json(existing.docs[0], 200)
    }

    const created = await payload.create({
      ...opts,
      collection: 'plantings',
      depth: 1,
      data: {
        user: user.id,
        garden: gardenId,
        bed: parsed.data.bedId,
        plant: plantId,
        varietyName: parsed.data.varietyName,
        quantity: parsed.data.quantity,
        gridIndex: parsed.data.gridIndex,
        rowOrBlockPosition: parsed.data.rowOrBlockPosition,
        plantedDate: parsed.data.plantedDate,
        status: parsed.data.status,
        successionGroup: parsed.data.successionGroup,
        notes: parsed.data.notes,
        clientId: parsed.data.clientId,
      },
    })
    return json(created, 201)
  }

  if (action === 'plantingPatch') {
    const plantingId = s.objectId.parse(p.plantingId)
    const parsed = s.plantingPatch.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_PLANTING_INPUT')
    const updated = await payload.update({
      ...opts,
      collection: 'plantings',
      id: plantingId,
      data: {
        ...(parsed.data.bedId ? { bed: parsed.data.bedId } : {}),
        ...(parsed.data.varietyName !== undefined ? { varietyName: parsed.data.varietyName } : {}),
        ...(parsed.data.quantity !== undefined ? { quantity: parsed.data.quantity } : {}),
        ...(parsed.data.gridIndex !== undefined ? { gridIndex: parsed.data.gridIndex } : {}),
        ...(parsed.data.rowOrBlockPosition !== undefined
          ? { rowOrBlockPosition: parsed.data.rowOrBlockPosition }
          : {}),
        ...(parsed.data.plantedDate !== undefined ? { plantedDate: parsed.data.plantedDate } : {}),
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
    })
    return json(updated)
  }

  if (action === 'plantingDelete') {
    const plantingId = s.objectId.parse(p.plantingId)
    await payload.delete({ ...opts, collection: 'plantings', id: plantingId })
    return json({ deleted: true })
  }

  if (action === 'generateCalendar') {
    const parsed = s.calendarGenerateInput.safeParse(input ?? {})
    if (!parsed.success) fail(400, 'INVALID_CALENDAR_INPUT')

    let lastFrost = parsed.data.lastFrostDate
    let firstFrost = parsed.data.firstFrostDate
    if ((!lastFrost || !firstFrost) && parsed.data.gardenId) {
      const garden = await payload.findByID({
        ...opts,
        collection: 'gardens',
        id: parsed.data.gardenId,
      })
      if (garden) {
        lastFrost = lastFrost || garden.lastFrostDate || undefined
        firstFrost = firstFrost || garden.firstFrostDate || undefined
      }
    }
    const zoneResolved = lookupZoneFromLocation({ zone: parsed.data.zone || '8b' })
    lastFrost = lastFrost || zoneResolved.lastFrostDate
    firstFrost = firstFrost || zoneResolved.firstFrostDate

    const slugs = parsed.data.plantSlugs?.length
      ? parsed.data.plantSlugs
      : ['tomato', 'basil', 'carrot', 'lettuce']

    const specs = (
      await Promise.all(slugs.map((slug) => resolvePlantSpecBySlug(req, slug)))
    ).filter((item): item is PlantCalendarSpec => Boolean(item))

    const rows = generateGardenCalendar(
      specs.map((plant) => ({ plant })),
      lastFrost,
      firstFrost,
    )
    return json({ lastFrostDate: lastFrost, firstFrostDate: firstFrost, rows })
  }

  if (action === 'journalCreate') {
    const gardenId = s.objectId.parse(p.gardenId)
    const parsed = s.journalCreate.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_JOURNAL_INPUT')

    if (parsed.data.clientId) {
      const existing = await payload.find({
        ...opts,
        collection: 'journal-entries',
        where: {
          and: [{ user: { equals: user.id } }, { clientId: { equals: parsed.data.clientId } }],
        },
        limit: 1,
      })
      if (existing.docs[0]) return json(existing.docs[0], 200)
    }

    const created = await payload.create({
      ...opts,
      collection: 'journal-entries',
      data: {
        user: user.id,
        garden: gardenId,
        planting: parsed.data.plantingId,
        entryDate: parsed.data.entryDate || new Date().toISOString().slice(0, 10),
        note: parsed.data.note,
        photos: parsed.data.photoIds,
        weatherSnapshot: parsed.data.weatherSnapshot,
        clientId: parsed.data.clientId,
        lastModifiedAt: parsed.data.lastModifiedAt || new Date().toISOString(),
      },
    })
    return json(created, 201)
  }

  if (action === 'seedsList') {
    const res = await payload.find({
      ...opts,
      collection: 'seed-inventory',
      where: { user: { equals: user.id } },
      depth: 1,
      limit: 200,
    })
    return json({ docs: res.docs })
  }

  if (action === 'seedsCreate') {
    const parsed = s.seedCreate.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_SEED_INPUT')

    let plantId = parsed.data.plantId
    if (!plantId && parsed.data.plantSlug) {
      const pRes = await payload.find({
        collection: 'plants',
        where: { slug: { equals: parsed.data.plantSlug } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
      plantId = pRes.docs[0]?.id
    }

    const created = await payload.create({
      ...opts,
      collection: 'seed-inventory',
      data: {
        user: user.id,
        plant: plantId,
        cropName: parsed.data.cropName,
        varietyName: parsed.data.varietyName,
        packetQty: parsed.data.packetQty,
        openedOn: parsed.data.openedOn,
        storedIn: parsed.data.storedIn,
        viabilityYears: parsed.data.viabilityYears,
        lotNumber: parsed.data.lotNumber,
        clientId: parsed.data.clientId,
      },
    })
    return json(created, 201)
  }

  if (action === 'seedPatch') {
    const seedId = s.objectId.parse(p.seedId)
    const parsed = s.seedPatch.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_SEED_INPUT')
    const updated = await payload.update({
      ...opts,
      collection: 'seed-inventory',
      id: seedId,
      data: parsed.data,
    })
    return json(updated)
  }

  if (action === 'remindersList') {
    const res = await payload.find({
      ...opts,
      collection: 'reminders',
      where: { user: { equals: user.id } },
      sort: 'dueDate',
      limit: 200,
    })
    return json({ docs: res.docs })
  }

  if (action === 'remindersCreate') {
    const parsed = s.reminderCreate.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_REMINDER_INPUT')
    const created = await payload.create({
      ...opts,
      collection: 'reminders',
      data: {
        user: user.id,
        garden: parsed.data.gardenId,
        planting: parsed.data.plantingId,
        type: parsed.data.type,
        title: parsed.data.title,
        dueDate: parsed.data.dueDate,
        source: 'manual',
      },
    })
    return json(created, 201)
  }

  if (action === 'reminderPatch') {
    const reminderId = s.objectId.parse(p.reminderId)
    const parsed = s.reminderPatch.safeParse(input)
    if (!parsed.success) fail(400, 'INVALID_REMINDER_INPUT')
    const completedAt =
      parsed.data.completed === true
        ? new Date().toISOString()
        : parsed.data.completed === false
          ? null
          : parsed.data.completedAt
    const updated = await payload.update({
      ...opts,
      collection: 'reminders',
      id: reminderId,
      data: {
        ...(completedAt !== undefined ? { completedAt } : {}),
        ...(parsed.data.snoozedUntil !== undefined
          ? { snoozedUntil: parsed.data.snoozedUntil }
          : {}),
        ...(parsed.data.dueDate !== undefined ? { dueDate: parsed.data.dueDate } : {}),
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      },
    })
    return json(updated)
  }

  if (action === 'mediaUpload') {
    const form = await req.formData?.().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) fail(400, 'FILE_REQUIRED')
    const buffer = Buffer.from(await file.arrayBuffer())
    const alt = String(form?.get('alt') || file.name || 'Garden journal photo')
    const created = await payload.create({
      ...opts,
      collection: 'media',
      data: { alt },
      file: {
        data: buffer,
        mimetype: file.type || 'image/jpeg',
        name: file.name || 'garden-photo.jpg',
        size: buffer.length,
      },
    })
    return json({ id: created.id, url: created.url ?? null }, 201)
  }

  fail(404, 'UNKNOWN_ACTION')
}

function wrap(action: string, method: Endpoint['method'], path: string): Endpoint {
  return {
    path,
    method,
    handler: async (req) => {
      try {
        return await handle(req, action)
      } catch (err) {
        if (err instanceof Problem) {
          return json({ error: { code: err.code } }, err.status)
        }
        if (err instanceof APIError) {
          return json(
            {
              error: {
                code: err.status === 403 ? 'FREE_TIER_LIMIT' : 'API_ERROR',
                message: err.message,
              },
            },
            err.status,
          )
        }
        if (err instanceof z.ZodError) {
          return json({ error: { code: 'VALIDATION_ERROR', issues: err.issues } }, 400)
        }
        throw err
      }
    },
  }
}

export const trellisEndpoints: Endpoint[] = [
  wrap('config', 'get', '/mobile/v1/config'),
  wrap('demo', 'get', '/mobile/v1/demo'),
  wrap('me', 'get', '/mobile/v1/me'),
  wrap('zoneLookup', 'post', '/mobile/v1/zone-lookup'),
  wrap('onboarding', 'post', '/mobile/v1/onboarding'),
  wrap('plants', 'get', '/mobile/v1/plants'),
  wrap('plant', 'get', '/mobile/v1/plants/:slug'),
  wrap('companionsCheck', 'post', '/mobile/v1/companions/check'),
  wrap('gardensList', 'get', '/mobile/v1/gardens'),
  wrap('gardensCreate', 'post', '/mobile/v1/gardens'),
  wrap('gardenDetail', 'get', '/mobile/v1/gardens/:gardenId'),
  wrap('bedsCreate', 'post', '/mobile/v1/gardens/:gardenId/beds'),
  wrap('bedPatch', 'patch', '/mobile/v1/beds/:bedId'),
  wrap('plantingsCreate', 'post', '/mobile/v1/gardens/:gardenId/plantings'),
  wrap('plantingPatch', 'patch', '/mobile/v1/plantings/:plantingId'),
  wrap('plantingDelete', 'delete', '/mobile/v1/plantings/:plantingId'),
  wrap('generateCalendar', 'post', '/mobile/v1/plantings/generate-calendar'),
  wrap('journalCreate', 'post', '/mobile/v1/gardens/:gardenId/journal'),
  wrap('seedsList', 'get', '/mobile/v1/seeds'),
  wrap('seedsCreate', 'post', '/mobile/v1/seeds'),
  wrap('seedPatch', 'patch', '/mobile/v1/seeds/:seedId'),
  wrap('remindersList', 'get', '/mobile/v1/reminders'),
  wrap('remindersCreate', 'post', '/mobile/v1/reminders'),
  wrap('reminderPatch', 'patch', '/mobile/v1/reminders/:reminderId'),
  wrap('mediaUpload', 'post', '/mobile/v1/media'),
]
