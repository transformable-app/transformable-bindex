import { z } from 'zod'

export const objectId = z.string().regex(/^[a-f0-9]{24}$/)
export const isoDate = z.iso.date()
export const isoDatetime = z.iso.datetime()
export const clientIdSchema = z.uuid()

export const zoneLookupInput = z.strictObject({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  query: z.string().trim().min(1).max(120).optional(),
  zone: z.string().trim().min(1).max(8).optional(),
})

export const spaceProfileSchema = z.strictObject({
  raisedBedsCount: z.number().int().min(0).max(50).default(1),
  bedWidthFt: z.number().min(1).max(40).default(4),
  bedLengthFt: z.number().min(1).max(100).default(8),
  inGroundRows: z.number().int().min(0).max(50).default(0),
  containersCount: z.number().int().min(0).max(100).default(0),
  sunExposure: z.enum(['full-sun', 'partial', 'shade']).default('full-sun'),
})

export const onboardingInput = z.strictObject({
  locationLabel: z.string().trim().min(1).max(120),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  zone: z.string().trim().min(1).max(8).optional(),
  lastFrostDate: isoDate.optional(),
  firstFrostDate: isoDate.optional(),
  units: z.enum(['imperial', 'metric']).default('imperial'),
  gardenName: z.string().trim().min(1).max(100).default('Kitchen garden'),
  spaceProfile: spaceProfileSchema.optional(),
  goals: z
    .array(z.enum(['eat-more', 'flowers', 'kids-education', 'pollinators', 'herbs']))
    .max(5)
    .optional(),
  plantSlugs: z.array(z.string().trim().min(1).max(80)).max(5).optional(),
})

export const gardenCreate = z.strictObject({
  name: z.string().trim().min(1).max(100),
  locationLabel: z.string().trim().min(1).max(120).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  zone: z.string().trim().min(1).max(8).optional(),
  lastFrostDate: isoDate.optional(),
  firstFrostDate: isoDate.optional(),
  sunExposureNotes: z.string().trim().max(500).optional(),
})

export const gardenPatch = gardenCreate.partial()

export const bedCreate = z.strictObject({
  name: z.string().trim().min(1).max(100),
  shape: z.enum(['rect', 'circle', 'polygon']).default('rect'),
  widthFt: z.number().min(1).max(100).default(4),
  lengthFt: z.number().min(1).max(200).default(8),
  cols: z.number().int().min(1).max(24).default(4),
  rows: z.number().int().min(1).max(24).default(3),
  raisedHeightIn: z.number().min(0).max(48).optional(),
  sunHoursActual: z.number().min(0).max(16).optional(),
  soilAmendment: z.string().trim().max(240).optional(),
  polygonPoints: z.array(z.tuple([z.number(), z.number()])).max(50).optional(),
})

export const bedPatch = bedCreate.partial()

export const plantingCreate = z.strictObject({
  bedId: objectId,
  plantId: objectId.optional(),
  plantSlug: z.string().trim().min(1).max(80).optional(),
  varietyName: z.string().trim().max(100).optional(),
  quantity: z.number().int().min(1).max(1000).default(1),
  gridIndex: z.number().int().min(0).max(576).optional(),
  rowOrBlockPosition: z
    .strictObject({
      x: z.number().min(0),
      y: z.number().min(0),
      col: z.number().int().min(0).optional(),
      row: z.number().int().min(0).optional(),
    })
    .optional(),
  plantedDate: isoDate.optional(),
  status: z.enum(['planned', 'active', 'harvested', 'failed']).default('planned'),
  successionGroup: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(1000).optional(),
  clientId: clientIdSchema.optional(),
})

export const plantingPatch = z.strictObject({
  bedId: objectId.optional(),
  varietyName: z.string().trim().max(100).optional(),
  quantity: z.number().int().min(1).max(1000).optional(),
  gridIndex: z.number().int().min(0).max(576).optional(),
  rowOrBlockPosition: plantingCreate.shape.rowOrBlockPosition,
  plantedDate: isoDate.optional(),
  status: z.enum(['planned', 'active', 'harvested', 'failed']).optional(),
  notes: z.string().trim().max(1000).optional(),
})

export const journalCreate = z.strictObject({
  plantingId: objectId.optional(),
  entryDate: isoDate.optional(),
  note: z.string().trim().min(1).max(4000),
  photoIds: z.array(objectId).max(10).optional(),
  weatherSnapshot: z
    .strictObject({
      tempF: z.number().optional(),
      condition: z.string().max(80).optional(),
      skyKind: z.string().max(32).optional(),
    })
    .optional(),
  clientId: clientIdSchema.optional(),
  lastModifiedAt: isoDatetime.optional(),
})

export const journalPatch = z.strictObject({
  note: z.string().trim().min(1).max(4000).optional(),
  entryDate: isoDate.optional(),
  photoIds: z.array(objectId).max(10).optional(),
  lastModifiedAt: isoDatetime.optional(),
})

export const seedCreate = z.strictObject({
  plantId: objectId.optional(),
  plantSlug: z.string().trim().max(80).optional(),
  cropName: z.string().trim().min(1).max(100),
  varietyName: z.string().trim().max(100).optional(),
  packetQty: z.number().int().min(0).max(999).default(1),
  openedOn: isoDate.optional(),
  storedIn: z.string().trim().max(120).optional(),
  viabilityYears: z.number().int().min(1).max(15).optional(),
  lotNumber: z.string().trim().max(80).optional(),
  clientId: clientIdSchema.optional(),
})

export const seedPatch = z.strictObject({
  packetQty: z.number().int().min(0).max(999).optional(),
  varietyName: z.string().trim().max(100).optional(),
  openedOn: isoDate.optional(),
  storedIn: z.string().trim().max(120).optional(),
  viabilityYears: z.number().int().min(1).max(15).optional(),
})

export const reminderCreate = z.strictObject({
  gardenId: objectId.optional(),
  plantingId: objectId.optional(),
  type: z.enum(['seed-start', 'sow', 'harvest', 'water', 'task']).default('task'),
  title: z.string().trim().min(1).max(160),
  dueDate: isoDate,
})

export const reminderPatch = z.strictObject({
  completed: z.boolean().optional(),
  completedAt: isoDatetime.nullable().optional(),
  snoozedUntil: isoDate.nullable().optional(),
  dueDate: isoDate.optional(),
  title: z.string().trim().min(1).max(160).optional(),
})

export const calendarGenerateInput = z.strictObject({
  gardenId: objectId.optional(),
  zone: z.string().trim().max(8).optional(),
  lastFrostDate: isoDate.optional(),
  firstFrostDate: isoDate.optional(),
  plantSlugs: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
})

export const companionCheckInput = z.strictObject({
  candidateSlug: z.string().trim().min(1).max(80),
  bedPlantSlugs: z.array(z.string().trim().min(1).max(80)).max(100),
})

export const revenuecatWebhookInput = z.object({
  event: z.object({
    type: z.string().min(1),
    app_user_id: z.string().min(1),
    product_id: z.string().optional(),
    entitlement_ids: z.array(z.string()).optional(),
    expiration_at_ms: z.number().nullable().optional(),
  }),
})
