import { revalidateTag } from 'next/cache'
import { APIError } from 'payload'
import type {
  Access,
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
} from 'payload'
import { adminOnly } from '@/access/adminOnly'
import { computeHarvestEstimate, computePlantingWindow, type PlantCalendarSpec } from '@/lib/trellis/calendar'
import { FREE_MAX_DISTINCT_PLANTS, FREE_MAX_GARDENS, isPaidEntitlement, type UserEntitlements } from '@/lib/trellis/pricing'

const idOf = (value: unknown): string | null => {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'id' in value) {
    const raw = (value as { id?: unknown }).id
    return typeof raw === 'string' ? raw : null
  }
  return null
}

const ownOrAdmin: Access = ({ req }) => {
  if (!req.user) return false
  if (adminOnly({ req })) return true
  return { user: { equals: req.user.id } }
}

const publishedOrAdmin: Access = ({ req }) => {
  if (adminOnly({ req })) return true
  return { status: { equals: 'published' } }
}

const syncSymmetricCompanions: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  req,
  context,
}) => {
  if (context.skipCompanionSync) return doc

  for (const field of ['companionPlants', 'avoidCompanions'] as const) {
    const nextIds = new Set(
      (Array.isArray(doc[field]) ? doc[field] : []).map(idOf).filter((v): v is string => Boolean(v)),
    )
    const prevIds = new Set(
      (Array.isArray(previousDoc?.[field]) ? previousDoc[field] : [])
        .map(idOf)
        .filter((v): v is string => Boolean(v)),
    )

    for (const targetId of nextIds) {
      if (targetId === doc.id || prevIds.has(targetId)) continue
      const target = await req.payload.findByID({
        collection: 'plants',
        id: targetId,
        depth: 0,
        overrideAccess: true,
        req,
        disableErrors: true,
      })
      if (!target) continue
      const existing = Array.isArray(target[field])
        ? target[field].map(idOf).filter((v): v is string => Boolean(v))
        : []
      if (!existing.includes(doc.id)) {
        await req.payload.update({
          collection: 'plants',
          id: targetId,
          data: { [field]: [...existing, doc.id] },
          context: { skipCompanionSync: true, skipRevalidate: true },
          overrideAccess: true,
          req,
        })
      }
    }
  }

  return doc
}

const revalidatePlantCatalog: CollectionAfterChangeHook = async ({ doc, context }) => {
  if (context.skipRevalidate) return doc
  if (doc.status === 'published') {
    try {
      revalidateTag('plants', { expire: 0 })
      if (doc.slug) revalidateTag(`plant-${doc.slug}`, { expire: 0 })
    } catch {
      // Safe outside Next.js request runtime (CLI / tests).
    }
  }
  return doc
}

const enforceFreeTierGardenLimit: CollectionBeforeChangeHook = async ({
  data,
  operation,
  req,
  context,
}) => {
  if (operation !== 'create' || context.bypassFreeTierLimit) return data
  if (adminOnly({ req })) return data

  const ownerId = idOf(data?.user) ?? req.user?.id
  if (!ownerId) return data

  const owner = await req.payload.findByID({
    collection: 'users',
    id: ownerId,
    depth: 0,
    overrideAccess: true,
    req,
    disableErrors: true,
  })
  const entitlements = (owner as { entitlements?: UserEntitlements } | null)?.entitlements
  if (isPaidEntitlement(entitlements)) return data

  const existing = await req.payload.count({
    collection: 'gardens',
    where: { user: { equals: ownerId } },
    overrideAccess: true,
    req,
  })
  if (existing.totalDocs >= FREE_MAX_GARDENS) {
    throw new APIError(
      `Free plan allows ${FREE_MAX_GARDENS} garden. Upgrade to Trellis Pro for unlimited gardens.`,
      403,
    )
  }
  return data
}

const enforceFreeTierAndComputeHarvest: CollectionBeforeChangeHook = async ({
  data,
  operation,
  originalDoc,
  req,
  context,
}) => {
  const ownerId = idOf(data?.user) ?? idOf(originalDoc?.user) ?? req.user?.id
  const plantId = idOf(data?.plant) ?? idOf(originalDoc?.plant)
  const gardenId = idOf(data?.garden) ?? idOf(originalDoc?.garden)

  if (operation === 'create' && ownerId && plantId && !context.bypassFreeTierLimit && !adminOnly({ req })) {
    const owner = await req.payload.findByID({
      collection: 'users',
      id: ownerId,
      depth: 0,
      overrideAccess: true,
      req,
      disableErrors: true,
    })
    const entitlements = (owner as { entitlements?: UserEntitlements } | null)?.entitlements
    if (!isPaidEntitlement(entitlements)) {
      const existing = await req.payload.find({
        collection: 'plantings',
        where: {
          and: [
            { user: { equals: ownerId } },
            { status: { in: ['planned', 'active'] } },
          ],
        },
        depth: 0,
        limit: 200,
        overrideAccess: true,
        req,
      })
      const distinctPlantIds = new Set(
        existing.docs.map((p) => idOf(p.plant)).filter((v): v is string => Boolean(v)),
      )
      if (!distinctPlantIds.has(plantId) && distinctPlantIds.size >= FREE_MAX_DISTINCT_PLANTS) {
        throw new APIError(
          `Free plan allows up to ${FREE_MAX_DISTINCT_PLANTS} distinct plants. Upgrade to Trellis Pro to grow more varieties.`,
          403,
        )
      }
    }
  }

  if (plantId) {
    const plant = await req.payload.findByID({
      collection: 'plants',
      id: plantId,
      depth: 0,
      overrideAccess: true,
      req,
      disableErrors: true,
    })
    const garden = gardenId
      ? await req.payload.findByID({
          collection: 'gardens',
          id: gardenId,
          depth: 0,
          overrideAccess: true,
          req,
          disableErrors: true,
        })
      : null

    if (plant) {
      const qty = Number(data?.quantity ?? originalDoc?.quantity ?? 1)
      const plantedDate = (data?.plantedDate ?? originalDoc?.plantedDate) as string | undefined
      const lastFrostDate =
        ((garden as { lastFrostDate?: string } | null)?.lastFrostDate) ||
        `${new Date().getUTCFullYear()}-04-15`
      const estimate = computeHarvestEstimate(
        plant as unknown as PlantCalendarSpec,
        qty,
        plantedDate,
        lastFrostDate,
      )
      data.expectedHarvestStart = estimate.expectedHarvestStart
      data.expectedHarvestEnd = estimate.expectedHarvestEnd
    }
  }

  if (operation === 'update' && originalDoc) {
    data.revision = ((originalDoc.revision as number | undefined) ?? 1) + 1
  }

  return data
}

const syncPlantingReminders: CollectionAfterChangeHook = async ({
  doc,
  operation,
  req,
  context,
}) => {
  if (context.skipReminderSync || operation !== 'create') return doc

  const ownerId = idOf(doc.user)
  const plantId = idOf(doc.plant)
  const gardenId = idOf(doc.garden)
  if (!ownerId || !plantId) return doc

  const [plant, garden] = await Promise.all([
    req.payload.findByID({
      collection: 'plants',
      id: plantId,
      depth: 0,
      overrideAccess: true,
      req,
      disableErrors: true,
    }),
    gardenId
      ? req.payload.findByID({
          collection: 'gardens',
          id: gardenId,
          depth: 0,
          overrideAccess: true,
          req,
          disableErrors: true,
        })
      : Promise.resolve(null),
  ])
  if (!plant) return doc

  const year = new Date().getUTCFullYear()
  const lastFrostDate =
    ((garden as { lastFrostDate?: string } | null)?.lastFrostDate) || `${year}-04-15`
  const firstFrostDate =
    ((garden as { firstFrostDate?: string } | null)?.firstFrostDate) || `${year}-11-01`

  const win = computePlantingWindow(
    plant as unknown as PlantCalendarSpec,
    lastFrostDate,
    firstFrostDate,
  )

  const candidates: Array<{
    type: 'seed-start' | 'sow' | 'harvest'
    title: string
    dueDate: string
  }> = []

  if (win.indoorStartDate) {
    candidates.push({
      type: 'seed-start',
      title: `Start ${plant.name} seeds indoors`,
      dueDate: win.indoorStartDate,
    })
  }
  candidates.push({
    type: 'sow',
    title: `${win.primaryAction}: ${plant.name}`,
    dueDate: win.transplantDate ?? win.directSowStartDate ?? win.primaryDate,
  })
  candidates.push({
    type: 'harvest',
    title: `Begin harvesting ${plant.name}`,
    dueDate: doc.expectedHarvestStart || win.harvestStartDate,
  })

  for (const item of candidates) {
    await req.payload.create({
      collection: 'reminders',
      data: {
        user: ownerId,
        garden: gardenId ?? undefined,
        planting: doc.id,
        type: item.type,
        title: item.title,
        dueDate: item.dueDate,
        source: 'auto',
      },
      overrideAccess: true,
      req,
    })
  }

  return doc
}

const cascadeGardenChildren: CollectionAfterDeleteHook = async ({ doc, req }) => {
  for (const collection of ['plantings', 'beds', 'journal-entries', 'reminders'] as const) {
    const found = await req.payload.find({
      collection,
      where: { garden: { equals: doc.id } },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    })
    for (const child of found.docs) {
      await req.payload.delete({ collection, id: child.id, overrideAccess: true, req })
    }
  }
  return doc
}

export const trellisCollections: CollectionConfig[] = [
  {
    slug: 'plant-families',
    admin: {
      group: 'Trellis Catalog',
      useAsTitle: 'name',
      defaultColumns: ['name', 'slug'],
    },
    access: {
      read: () => true,
      create: adminOnly,
      update: adminOnly,
      delete: adminOnly,
    },
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'slug', type: 'text', required: true, unique: true, index: true },
      { name: 'description', type: 'textarea' },
      {
        name: 'defaultCompanions',
        type: 'relationship',
        relationTo: 'plant-families',
        hasMany: true,
      },
      {
        name: 'defaultAvoid',
        type: 'relationship',
        relationTo: 'plant-families',
        hasMany: true,
      },
    ],
  },
  {
    slug: 'plants',
    admin: {
      group: 'Trellis Catalog',
      useAsTitle: 'name',
      defaultColumns: ['name', 'type', 'source', 'adminReviewStatus', 'aiReviewCount', 'status'],
    },
    access: {
      read: publishedOrAdmin,
      create: adminOnly,
      update: adminOnly,
      delete: adminOnly,
    },
    hooks: {
      beforeChange: [({ data, req, context, originalDoc }) => {
        if (!data || context.skipAdminReviewStamp) return data
        const status = data.adminReviewStatus ?? originalDoc?.adminReviewStatus ?? 'unreviewed'
        if (status === 'unreviewed') { data.adminReviewedBy = null; data.adminReviewedAt = null }
        else if (data.adminReviewStatus !== undefined && data.adminReviewStatus !== originalDoc?.adminReviewStatus) {
          data.adminReviewedBy = req.user?.id ?? null
          data.adminReviewedAt = new Date().toISOString()
        }
        return data
      }],
      afterChange: [syncSymmetricCompanions, revalidatePlantCatalog],
    },
    fields: [
      { name: 'source', type: 'select', options: ['seed', 'ai', 'manual'], defaultValue: 'manual', index: true },
      { name: 'aiEnrichedAt', type: 'date' },
      { name: 'aiModel', type: 'text' },
      { name: 'adminReviewStatus', type: 'select', options: ['unreviewed', 'approved', 'needs-changes'], defaultValue: 'unreviewed', index: true },
      { name: 'adminReviewedBy', type: 'relationship', relationTo: 'users', access: { read: adminOnly, update: adminOnly }, admin: { readOnly: true, position: 'sidebar' } },
      { name: 'adminReviewedAt', type: 'date', access: { read: adminOnly, update: adminOnly }, admin: { readOnly: true, position: 'sidebar' } },
      { name: 'adminReviewNotes', type: 'textarea', access: { read: adminOnly }, admin: { position: 'sidebar' } },
      { name: 'aiReviewCount', type: 'number', defaultValue: 0, min: 0, index: true, access: { read: adminOnly, update: adminOnly }, admin: { readOnly: true, position: 'sidebar' } },
      { name: 'aiLastReviewedAt', type: 'date', access: { read: adminOnly, update: adminOnly }, admin: { readOnly: true, position: 'sidebar' } },
      { name: 'aiReviews', type: 'array', maxRows: 10, access: { read: adminOnly, update: adminOnly }, admin: { readOnly: true }, fields: [
        { name: 'reviewNumber', type: 'number' }, { name: 'reviewedAt', type: 'date' },
        { name: 'model', type: 'relationship', relationTo: 'ai-models' }, { name: 'modelLabel', type: 'text' },
        { name: 'verdict', type: 'select', options: ['looks-accurate', 'updated', 'needs-attention'] },
        { name: 'confidence', type: 'select', options: ['high', 'medium', 'low'] },
        { name: 'opinion', type: 'textarea' }, { name: 'notesForNextReview', type: 'textarea' },
        { name: 'appliedFields', type: 'text', hasMany: true }, { name: 'changesSummary', type: 'textarea' },
      ] },
      { name: 'aiReviewTimeline', type: 'ui', admin: { components: { Field: '@/components/Admin/PlantAIReviewTimeline' } } },
      { name: 'name', type: 'text', required: true },
      { name: 'slug', type: 'text', required: true, unique: true, index: true },
      { name: 'botanicalName', type: 'text' },
      { name: 'icon', type: 'text', defaultValue: '🌱' },
      { name: 'family', type: 'relationship', relationTo: 'plant-families', index: true },
      {
        name: 'type',
        type: 'select',
        required: true,
        defaultValue: 'vegetable',
        options: ['vegetable', 'herb', 'flower', 'fruit', 'tree', 'shrub'],
      },
      {
        name: 'sunlight',
        type: 'select',
        required: true,
        defaultValue: 'full-sun',
        options: ['full-sun', 'partial', 'shade'],
      },
      { name: 'sunHoursText', type: 'text' },
      { name: 'sunHoursRequired', type: 'number', defaultValue: 6 },
      { name: 'spacingIn', type: 'number', required: true, defaultValue: 12 },
      { name: 'rowSpacingIn', type: 'number', defaultValue: 18 },
      { name: 'depthIn', type: 'number', defaultValue: 0.25 },
      { name: 'daysToMaturityMin', type: 'number', required: true, defaultValue: 55 },
      { name: 'daysToMaturityMax', type: 'number', required: true, defaultValue: 75 },
      {
        name: 'plantingMethod',
        type: 'select',
        required: true,
        defaultValue: 'direct-sow',
        options: ['direct-sow', 'transplant', 'indoor-start'],
      },
      { name: 'startIndoorsWeeksBeforeFrost', type: 'number' },
      { name: 'directSowWeeksAfterFrost', type: 'number' },
      { name: 'directSowWeeksBeforeFrost', type: 'number' },
      {
        name: 'daysToHarvestWindow',
        type: 'group',
        fields: [
          { name: 'minDays', type: 'number' },
          { name: 'maxDays', type: 'number' },
          { name: 'notes', type: 'text' },
        ],
      },
      {
        name: 'companionPlants',
        type: 'relationship',
        relationTo: 'plants',
        hasMany: true,
      },
      {
        name: 'avoidCompanions',
        type: 'relationship',
        relationTo: 'plants',
        hasMany: true,
      },
      {
        name: 'pests',
        type: 'array',
        fields: [
          { name: 'name', type: 'text', required: true },
          { name: 'prevention', type: 'textarea' },
        ],
      },
      {
        name: 'commonProblems',
        type: 'array',
        fields: [
          { name: 'symptom', type: 'text', required: true },
          { name: 'remedy', type: 'textarea' },
        ],
      },
      { name: 'zonesMin', type: 'number', defaultValue: 3 },
      { name: 'zonesMax', type: 'number', defaultValue: 10 },
      { name: 'heatZones', type: 'text' },
      { name: 'coldHardiness', type: 'text' },
      {
        name: 'waterNeeds',
        type: 'select',
        defaultValue: 'medium',
        options: ['low', 'medium', 'high'],
      },
      { name: 'wateringIntervalDays', type: 'number', defaultValue: 3 },
      { name: 'soilPHMin', type: 'number', defaultValue: 6.0 },
      { name: 'soilPHMax', type: 'number', defaultValue: 7.0 },
      { name: 'soilNotes', type: 'textarea' },
      { name: 'yieldPerPlantLb', type: 'number', defaultValue: 1 },
      { name: 'storageLife', type: 'text' },
      {
        name: 'preservingIdeas',
        type: 'array',
        fields: [{ name: 'idea', type: 'text', required: true }],
      },
      { name: 'images', type: 'upload', relationTo: 'media', hasMany: true },
      { name: 'summary', type: 'textarea' },
      { name: 'careTip', type: 'text' },
      {
        name: 'seo',
        type: 'group',
        fields: [
          { name: 'title', type: 'text' },
          { name: 'description', type: 'textarea' },
        ],
      },
      {
        name: 'status',
        type: 'select',
        required: true,
        defaultValue: 'draft',
        options: ['draft', 'published'],
        index: true,
      },
    ],
  },
  {
    slug: 'zones',
    admin: {
      group: 'Trellis Catalog',
      useAsTitle: 'name',
      defaultColumns: ['zoneId', 'name', 'avgLastFrostMonthDay', 'avgFirstFrostMonthDay'],
    },
    access: {
      read: () => true,
      create: adminOnly,
      update: adminOnly,
      delete: adminOnly,
    },
    fields: [
      { name: 'zoneId', type: 'text', required: true, unique: true, index: true },
      { name: 'slug', type: 'text', required: true, unique: true, index: true },
      { name: 'name', type: 'text', required: true },
      { name: 'minTempF', type: 'number' },
      { name: 'maxTempF', type: 'number' },
      { name: 'avgLastFrostMonthDay', type: 'text', required: true },
      { name: 'avgFirstFrostMonthDay', type: 'text', required: true },
      { name: 'hardinessNotes', type: 'textarea' },
      { name: 'bounds', type: 'json' },
    ],
  },
  {
    slug: 'task-templates',
    admin: {
      group: 'Trellis Catalog',
      useAsTitle: 'title',
      defaultColumns: ['title', 'plantType', 'zoneBand', 'month', 'taskKind'],
    },
    access: {
      read: () => true,
      create: adminOnly,
      update: adminOnly,
      delete: adminOnly,
    },
    fields: [
      { name: 'title', type: 'text', required: true },
      { name: 'description', type: 'textarea' },
      {
        name: 'plantType',
        type: 'select',
        defaultValue: 'all',
        options: ['all', 'vegetable', 'herb', 'flower', 'fruit'],
      },
      { name: 'zoneBand', type: 'text', defaultValue: 'all' },
      { name: 'month', type: 'number', min: 1, max: 12, required: true },
      {
        name: 'taskKind',
        type: 'select',
        defaultValue: 'task',
        options: ['seed-start', 'sow', 'transplant', 'water', 'fertilize', 'harvest', 'prune', 'task'],
      },
    ],
  },
  {
    slug: 'gardens',
    admin: {
      group: 'Trellis Gardens',
      useAsTitle: 'name',
      defaultColumns: ['name', 'user', 'locationLabel', 'zone'],
    },
    access: {
      admin: adminOnly,
      read: ownOrAdmin,
      create: ({ req }) => Boolean(req.user),
      update: ownOrAdmin,
      delete: ownOrAdmin,
    },
    hooks: {
      beforeChange: [enforceFreeTierGardenLimit],
      afterDelete: [cascadeGardenChildren],
    },
    fields: [
      { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
      { name: 'name', type: 'text', required: true },
      { name: 'locationLabel', type: 'text' },
      { name: 'lat', type: 'number' },
      { name: 'lng', type: 'number' },
      { name: 'zone', type: 'text' },
      { name: 'lastFrostDate', type: 'text' },
      { name: 'firstFrostDate', type: 'text' },
      { name: 'sunExposureNotes', type: 'textarea' },
      { name: 'spaceProfile', type: 'json' },
      { name: 'revision', type: 'number', defaultValue: 1 },
    ],
  },
  {
    slug: 'beds',
    admin: {
      group: 'Trellis Gardens',
      useAsTitle: 'name',
      defaultColumns: ['name', 'garden', 'shape', 'widthFt', 'lengthFt'],
    },
    access: {
      admin: adminOnly,
      read: ownOrAdmin,
      create: ({ req }) => Boolean(req.user),
      update: ownOrAdmin,
      delete: ownOrAdmin,
    },
    fields: [
      { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
      { name: 'garden', type: 'relationship', relationTo: 'gardens', required: true, index: true },
      { name: 'name', type: 'text', required: true },
      {
        name: 'shape',
        type: 'select',
        required: true,
        defaultValue: 'rect',
        options: ['rect', 'circle', 'polygon'],
      },
      { name: 'widthFt', type: 'number', defaultValue: 4 },
      { name: 'lengthFt', type: 'number', defaultValue: 8 },
      { name: 'cols', type: 'number', defaultValue: 4 },
      { name: 'rows', type: 'number', defaultValue: 3 },
      { name: 'polygonPoints', type: 'json' },
      { name: 'soilAmendment', type: 'text' },
      { name: 'sunHoursActual', type: 'number' },
      { name: 'raisedHeightIn', type: 'number' },
      { name: 'revision', type: 'number', defaultValue: 1 },
    ],
  },
  {
    slug: 'plantings',
    admin: {
      group: 'Trellis Gardens',
      defaultColumns: ['plant', 'bed', 'quantity', 'status', 'expectedHarvestStart'],
    },
    access: {
      admin: adminOnly,
      read: ownOrAdmin,
      create: ({ req }) => Boolean(req.user),
      update: ownOrAdmin,
      delete: ownOrAdmin,
    },
    hooks: {
      beforeChange: [enforceFreeTierAndComputeHarvest],
      afterChange: [syncPlantingReminders],
    },
    fields: [
      { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
      { name: 'garden', type: 'relationship', relationTo: 'gardens', required: true, index: true },
      { name: 'bed', type: 'relationship', relationTo: 'beds', required: true, index: true },
      { name: 'plant', type: 'relationship', relationTo: 'plants', required: true, index: true },
      { name: 'varietyName', type: 'text' },
      { name: 'quantity', type: 'number', required: true, defaultValue: 1, min: 1 },
      { name: 'gridIndex', type: 'number' },
      { name: 'rowOrBlockPosition', type: 'json' },
      { name: 'plantedDate', type: 'text' },
      { name: 'expectedHarvestStart', type: 'text' },
      { name: 'expectedHarvestEnd', type: 'text' },
      {
        name: 'status',
        type: 'select',
        required: true,
        defaultValue: 'planned',
        options: ['planned', 'active', 'harvested', 'failed'],
        index: true,
      },
      { name: 'successionGroup', type: 'text' },
      { name: 'notes', type: 'textarea' },
      { name: 'clientId', type: 'text', index: true },
      { name: 'revision', type: 'number', defaultValue: 1 },
    ],
  },
  {
    slug: 'journal-entries',
    admin: {
      group: 'Trellis Gardens',
      defaultColumns: ['entryDate', 'garden', 'note'],
    },
    access: {
      admin: adminOnly,
      read: ownOrAdmin,
      create: ({ req }) => Boolean(req.user),
      update: ownOrAdmin,
      delete: ownOrAdmin,
    },
    fields: [
      { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
      { name: 'garden', type: 'relationship', relationTo: 'gardens', required: true, index: true },
      { name: 'planting', type: 'relationship', relationTo: 'plantings', index: true },
      { name: 'entryDate', type: 'text', required: true, index: true },
      { name: 'note', type: 'textarea', required: true },
      { name: 'photos', type: 'upload', relationTo: 'media', hasMany: true },
      { name: 'weatherSnapshot', type: 'json' },
      { name: 'clientId', type: 'text', index: true },
      { name: 'lastModifiedAt', type: 'date' },
      { name: 'revision', type: 'number', defaultValue: 1 },
    ],
  },
  {
    slug: 'seed-inventory',
    admin: {
      group: 'Trellis Gardens',
      useAsTitle: 'cropName',
      defaultColumns: ['cropName', 'varietyName', 'packetQty', 'user'],
    },
    access: {
      admin: adminOnly,
      read: ownOrAdmin,
      create: ({ req }) => Boolean(req.user),
      update: ownOrAdmin,
      delete: ownOrAdmin,
    },
    fields: [
      { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
      { name: 'plant', type: 'relationship', relationTo: 'plants', index: true },
      { name: 'cropName', type: 'text', required: true },
      { name: 'varietyName', type: 'text' },
      { name: 'packetQty', type: 'number', required: true, defaultValue: 1, min: 0 },
      { name: 'openedOn', type: 'text' },
      { name: 'storedIn', type: 'text' },
      { name: 'viabilityYears', type: 'number' },
      { name: 'lotNumber', type: 'text' },
      { name: 'clientId', type: 'text', index: true },
      { name: 'revision', type: 'number', defaultValue: 1 },
    ],
  },
  {
    slug: 'reminders',
    admin: {
      group: 'Trellis Gardens',
      useAsTitle: 'title',
      defaultColumns: ['title', 'type', 'dueDate', 'completedAt', 'source'],
    },
    access: {
      admin: adminOnly,
      read: ownOrAdmin,
      create: ({ req }) => Boolean(req.user),
      update: ownOrAdmin,
      delete: ownOrAdmin,
    },
    fields: [
      { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
      { name: 'garden', type: 'relationship', relationTo: 'gardens', index: true },
      { name: 'planting', type: 'relationship', relationTo: 'plantings', index: true },
      {
        name: 'type',
        type: 'select',
        required: true,
        defaultValue: 'task',
        options: ['seed-start', 'sow', 'harvest', 'water', 'task'],
      },
      { name: 'title', type: 'text', required: true },
      { name: 'dueDate', type: 'text', required: true, index: true },
      { name: 'completedAt', type: 'date' },
      { name: 'snoozedUntil', type: 'text' },
      {
        name: 'source',
        type: 'select',
        required: true,
        defaultValue: 'manual',
        options: ['auto', 'manual'],
      },
      { name: 'revision', type: 'number', defaultValue: 1 },
    ],
  },
  {
    slug: 'plant-reports',
    admin: {
      group: 'Trellis Catalog',
      defaultColumns: ['plant', 'status', 'createdAt'],
    },
    access: {
      admin: adminOnly,
      read: adminOnly,
      create: ({ req }) => Boolean(req.user),
      update: adminOnly,
      delete: adminOnly,
    },
    fields: [
      { name: 'plant', type: 'relationship', relationTo: 'plants', required: true },
      { name: 'user', type: 'relationship', relationTo: 'users' },
      { name: 'message', type: 'textarea', required: true },
      {
        name: 'status',
        type: 'select',
        defaultValue: 'open',
        options: ['open', 'reviewed', 'resolved'],
      },
    ],
  },
  {
    slug: 'trellis-cache',
    admin: { hidden: true },
    graphQL: false,
    access: {
      create: () => false,
      read: () => false,
      update: () => false,
      delete: () => false,
    },
    fields: [
      { name: 'cacheKey', type: 'text', required: true, unique: true, index: true },
      {
        name: 'kind',
        type: 'select',
        options: ['zone', 'weather', 'calendar', 'job', 'ai'],
        required: true,
      },
      { name: 'payload', type: 'json', required: true },
      { name: 'expiresAt', type: 'date', required: true },
    ],
  },
]
