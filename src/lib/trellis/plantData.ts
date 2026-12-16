import type { BasePayload } from 'payload'
import { USDA_ZONES } from './zones'
import { PLANT_FAMILIES, PLANTS_SEED, TASK_TEMPLATES_SEED } from './plantCatalog'
export * from './plantCatalog'

export async function seedTrellisCatalog(
  payload: BasePayload,
  options: { includeDemoGarden?: boolean; syncSeeded?: boolean } = {},
): Promise<{
  familiesCreated: number
  plantsCreated: number
  zonesCreated: number
  tasksCreated: number
}> {
  const syncSeeded = Boolean(options.syncSeeded)
  const familyIdBySlug = new Map<string, string>()
  const newFamilySlugs = new Set<string>()
  const newPlantSlugs = new Set<string>()
  const syncPlantSlugs = new Set<string>()

  let familiesCreated = 0
  for (const fam of PLANT_FAMILIES) {
    const existing = await payload.find({
      collection: 'plant-families',
      where: { slug: { equals: fam.slug } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    if (existing.docs[0]) {
      familyIdBySlug.set(fam.slug, existing.docs[0].id)
      if (syncSeeded) {
        await payload.update({
          collection: 'plant-families',
          id: existing.docs[0].id,
          data: {
            name: fam.name,
            description: fam.description,
          },
          overrideAccess: true,
        })
      }
    } else {
      const created = await payload.create({
        collection: 'plant-families',
        data: {
          name: fam.name,
          slug: fam.slug,
          description: fam.description,
        },
        overrideAccess: true,
      })
      familyIdBySlug.set(fam.slug, created.id)
      newFamilySlugs.add(fam.slug)
      familiesCreated++
    }
  }

  for (const fam of PLANT_FAMILIES) {
    // Seed relationships only on new records (or explicit sync); preserve admin edits on normal reruns.
    if (!syncSeeded && !newFamilySlugs.has(fam.slug)) continue
    const famId = familyIdBySlug.get(fam.slug)
    if (!famId) continue
    const defaultCompanions = fam.defaultCompanionSlugs
      .map((s) => familyIdBySlug.get(s))
      .filter((v): v is string => Boolean(v))
    const defaultAvoid = fam.defaultAvoidSlugs
      .map((s) => familyIdBySlug.get(s))
      .filter((v): v is string => Boolean(v))
    await payload.update({
      collection: 'plant-families',
      id: famId,
      data: { defaultCompanions, defaultAvoid },
      overrideAccess: true,
    })
  }

  const plantIdBySlug = new Map<string, string>()
  let plantsCreated = 0
  for (const plant of PLANTS_SEED) {
    const existing = await payload.find({
      collection: 'plants',
      where: { slug: { equals: plant.slug } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const familyId = plant.familySlug ? familyIdBySlug.get(plant.familySlug) : undefined
    const baseData = {
      name: plant.name,
      slug: plant.slug,
      botanicalName: plant.botanicalName,
      icon: plant.icon || '🌱',
      family: familyId,
      type: plant.type,
      sunlight: plant.sunlight,
      sunHoursText: plant.sunHoursText,
      sunHoursRequired: plant.sunHoursRequired,
      spacingIn: plant.spacingIn,
      rowSpacingIn: plant.rowSpacingIn ?? 18,
      depthIn: plant.depthIn ?? 0.25,
      daysToMaturityMin: plant.daysToMaturityMin,
      daysToMaturityMax: plant.daysToMaturityMax,
      plantingMethod: plant.plantingMethod,
      startIndoorsWeeksBeforeFrost: plant.startIndoorsWeeksBeforeFrost ?? undefined,
      directSowWeeksAfterFrost: plant.directSowWeeksAfterFrost ?? undefined,
      directSowWeeksBeforeFrost: plant.directSowWeeksBeforeFrost ?? undefined,
      zonesMin: plant.zonesMin,
      zonesMax: plant.zonesMax,
      waterNeeds: plant.waterNeeds,
      wateringIntervalDays: plant.wateringIntervalDays,
      soilPHMin: plant.soilPHMin,
      soilPHMax: plant.soilPHMax,
      soilNotes: plant.soilNotes,
      yieldPerPlantLb: plant.yieldPerPlantLb ?? 1,
      storageLife: plant.storageLife,
      preservingIdeas: plant.preservingIdeas.map((idea) => ({ idea })),
      pests: plant.pests,
      commonProblems: plant.commonProblems,
      summary: plant.summary,
      careTip: plant.careTip,
      status: 'published' as const,
    }

    if (existing.docs[0]) {
      const existingDoc = existing.docs[0]
      plantIdBySlug.set(plant.slug, existingDoc.id)
      const isUnreviewedSeed =
        existingDoc.source === 'seed' &&
        (existingDoc.adminReviewStatus === 'unreviewed' || !existingDoc.adminReviewStatus)
      if (syncSeeded && isUnreviewedSeed) {
        await payload.update({
          collection: 'plants',
          id: existingDoc.id,
          data: baseData,
          context: { skipCompanionSync: true, skipRevalidate: true, skipAdminReviewStamp: true },
          overrideAccess: true,
        })
        syncPlantSlugs.add(plant.slug)
      }
    } else {
      const created = await payload.create({
        collection: 'plants',
        data: { ...baseData, source: 'seed' },
        context: { skipCompanionSync: true, skipRevalidate: true },
        overrideAccess: true,
      })
      plantIdBySlug.set(plant.slug, created.id)
      newPlantSlugs.add(plant.slug)
      plantsCreated++
    }
  }

  for (const plant of PLANTS_SEED) {
    if (!newPlantSlugs.has(plant.slug) && !syncPlantSlugs.has(plant.slug)) continue
    const id = plantIdBySlug.get(plant.slug)
    if (!id) continue
    const companionPlants = (plant.companionSlugs ?? [])
      .map((s) => plantIdBySlug.get(s))
      .filter((v): v is string => Boolean(v))
    const avoidCompanions = (plant.avoidSlugs ?? [])
      .map((s) => plantIdBySlug.get(s))
      .filter((v): v is string => Boolean(v))
    if (syncSeeded || companionPlants.length || avoidCompanions.length) {
      await payload.update({
        collection: 'plants',
        id,
        data: { companionPlants, avoidCompanions },
        context: { skipCompanionSync: true, skipRevalidate: true, skipAdminReviewStamp: true },
        overrideAccess: true,
      })
    }
  }

  let zonesCreated = 0
  for (const z of USDA_ZONES) {
    const existing = await payload.find({
      collection: 'zones',
      where: { zoneId: { equals: z.zoneId } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const zoneData = {
      zoneId: z.zoneId,
      slug: z.zoneId,
      name: `USDA Zone ${z.zoneId}`,
      minTempF: z.minTempF,
      maxTempF: z.maxTempF,
      avgLastFrostMonthDay: z.lastFrostMonthDay,
      avgFirstFrostMonthDay: z.firstFrostMonthDay,
      hardinessNotes: z.hardinessNotes,
    }
    if (!existing.docs[0]) {
      await payload.create({
        collection: 'zones',
        data: zoneData,
        overrideAccess: true,
      })
      zonesCreated++
    } else if (syncSeeded) {
      await payload.update({
        collection: 'zones',
        id: existing.docs[0].id,
        data: zoneData,
        overrideAccess: true,
      })
    }
  }

  let tasksCreated = 0
  for (const task of TASK_TEMPLATES_SEED) {
    const existing = await payload.find({
      collection: 'task-templates',
      where: { title: { equals: task.title } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    if (!existing.docs[0]) {
      await payload.create({
        collection: 'task-templates',
        data: task,
        overrideAccess: true,
      })
      tasksCreated++
    } else if (syncSeeded) {
      await payload.update({
        collection: 'task-templates',
        id: existing.docs[0].id,
        data: task,
        overrideAccess: true,
      })
    }
  }

  if (options.includeDemoGarden) {
    const existingDemo = await payload.find({
      collection: 'gardens',
      where: { name: { equals: 'Kitchen garden' } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    if (!existingDemo.docs[0]) {
      const adminRes = await payload.find({
        collection: 'users',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const owner = adminRes.docs[0]
      if (owner) {
        const garden = await payload.create({
          collection: 'gardens',
          data: {
            user: owner.id,
            name: 'Kitchen garden',
            locationLabel: 'Portland, OR',
            lat: 45.5152,
            lng: -122.6784,
            zone: '8b',
            lastFrostDate: '2026-04-15',
            firstFrostDate: '2026-11-01',
          },
          context: { bypassFreeTierLimit: true },
          overrideAccess: true,
        })
        const bed = await payload.create({
          collection: 'beds',
          data: {
            user: owner.id,
            garden: garden.id,
            name: 'Kitchen bed',
            shape: 'rect',
            widthFt: 4,
            lengthFt: 8,
            cols: 4,
            rows: 3,
          },
          overrideAccess: true,
        })
        for (const [slug, qty, idx] of [
          ['tomato', 2, 0],
          ['basil', 4, 2],
          ['lettuce', 2, 4],
          ['carrot', 4, 8],
        ] as const) {
          const plantId = plantIdBySlug.get(slug)
          if (!plantId) continue
          await payload.create({
            collection: 'plantings',
            data: {
              user: owner.id,
              garden: garden.id,
              bed: bed.id,
              plant: plantId,
              quantity: qty,
              gridIndex: idx,
              status: 'active',
            },
            context: { bypassFreeTierLimit: true, skipReminderSync: true },
            overrideAccess: true,
          })
        }
      }
    }
  }

  return { familiesCreated, plantsCreated, zonesCreated, tasksCreated }
}
