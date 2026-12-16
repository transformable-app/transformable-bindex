import type { TaskConfig } from 'payload'
import { z } from 'zod'
import { generateStructuredJson, resolveTextAIModel } from '@/lib/aiModelClient'
import { plantAIReview } from '@/lib/trellis/plantAiSchema'

const responseSchema = z.object({ reviews: z.array(z.unknown()).max(10) })
const partialPlant = z.object({
  name: z.string().optional(), botanicalName: z.string().optional(), icon: z.string().optional(), type: z.enum(['vegetable','herb','flower','fruit','tree','shrub']).optional(), sunlight: z.enum(['full-sun','partial','shade']).optional(),
  sunHoursRequired: z.number().optional(), spacingIn: z.number().optional(), rowSpacingIn: z.number().optional(), depthIn: z.number().optional(), daysToMaturityMin: z.number().optional(), daysToMaturityMax: z.number().optional(), plantingMethod: z.enum(['direct-sow','transplant','indoor-start']).optional(), zonesMin: z.number().optional(), zonesMax: z.number().optional(), waterNeeds: z.enum(['low','medium','high']).optional(), wateringIntervalDays: z.number().optional(), soilPHMin: z.number().optional(), soilPHMax: z.number().optional(), soilNotes: z.string().optional(), storageLife: z.string().optional(), summary: z.string().optional(), careTip: z.string().optional(), pests: z.array(z.object({ name: z.string(), prevention: z.string() })).optional(), commonProblems: z.array(z.object({ symptom: z.string(), remedy: z.string() })).optional(), preservingIdeas: z.array(z.string()).optional(), heatZones: z.string().optional(), coldHardiness: z.string().optional(),
}).superRefine((plant, ctx) => {
  if (plant.daysToMaturityMin !== undefined && plant.daysToMaturityMax !== undefined && plant.daysToMaturityMin > plant.daysToMaturityMax) ctx.addIssue({ code: 'custom', message: 'Invalid maturity range' })
  if (plant.zonesMin !== undefined && plant.zonesMax !== undefined && plant.zonesMin > plant.zonesMax) ctx.addIssue({ code: 'custom', message: 'Invalid zone range' })
  if (plant.soilPHMin !== undefined && plant.soilPHMax !== undefined && plant.soilPHMin > plant.soilPHMax) ctx.addIssue({ code: 'custom', message: 'Invalid pH range' })
})

export const reviewTrellisPlantsTask: TaskConfig<{ input: { modelId?: string; maxReviews?: number; plantSlugs?: string[]; applyUpdates?: boolean }; output: { reviewed: number; skipped: number } }> = {
  slug: 'reviewTrellisPlants', label: 'Review plant entries with AI',
  inputSchema: [{ name: 'modelId', type: 'text' }, { name: 'maxReviews', type: 'number' }, { name: 'plantSlugs', type: 'json' }, { name: 'applyUpdates', type: 'checkbox' }],
  handler: async ({ input, req }) => {
    const maxReviews = Math.max(1, Math.min(10, Number(input.maxReviews) || 3))
    const { model, apiKey } = await resolveTextAIModel(req.payload, input.modelId)
    const filters: Record<string, unknown>[] = [{ aiReviewCount: { less_than: maxReviews } }, { aiReviewCount: { exists: false } }, { aiReviewCount: { equals: 0 } }]
    const where: any = { or: filters }
    if (input.plantSlugs?.length) where.and = [{ slug: { in: input.plantSlugs } }]
    const { docs } = await req.payload.find({ collection: 'plants', where, sort: 'aiReviewCount', limit: 5, pagination: false, depth: 1, overrideAccess: true, req })
    if (!docs.length) return { output: { reviewed: 0, skipped: 0 } }
    const plants = docs.map((plant) => ({ id: String(plant.id), slug: plant.slug, name: plant.name, botanicalName: plant.botanicalName, type: plant.type, sunlight: plant.sunlight, spacingIn: plant.spacingIn, rowSpacingIn: plant.rowSpacingIn, daysToMaturityMin: plant.daysToMaturityMin, daysToMaturityMax: plant.daysToMaturityMax, plantingMethod: plant.plantingMethod, zonesMin: plant.zonesMin, zonesMax: plant.zonesMax, soilPHMin: plant.soilPHMin, soilPHMax: plant.soilPHMax, soilNotes: plant.soilNotes, pests: plant.pests, commonProblems: plant.commonProblems, waterNeeds: plant.waterNeeds, family: plant.family, adminReviewStatus: plant.adminReviewStatus || 'unreviewed', adminReviewNotes: plant.adminReviewNotes, aiReviews: plant.aiReviews || [] }))
    const result = await generateStructuredJson({ model, apiKey, system: 'You are a careful horticultural reviewer. Review each plant against its current entry and prior review history. Build on prior notes, correct only clear errors, and leave useful specific notes for the next reviewer. Return JSON only.', prompt: `Review these plants. Each result must include slug, verdict, confidence, opinion, notesForNextReview, changesSummary, and optional updates containing corrected fields. ${JSON.stringify(plants)}`, zodSchema: responseSchema, useSearchGrounding: Boolean(model.supportsSearchGrounding), maxOutputTokens: 10000, signal: AbortSignal.timeout(55_000) })
    let reviewed = 0; let skipped = 0
    for (const value of result.reviews) {
      const parsed = plantAIReview.safeParse(value)
      if (!parsed.success) { skipped++; continue }
      const review = parsed.data
      const plant = docs.find((doc) => doc.slug === review.slug)
      if (!plant || Number(plant.aiReviewCount || 0) >= maxReviews) { skipped++; continue }
      const protectedRecord = plant.adminReviewStatus === 'approved' || plant.source === 'manual'
      const appliedFields: string[] = []
      if (!protectedRecord && input.applyUpdates !== false && review.updates) {
        const updates = partialPlant.safeParse(review.updates)
        if (updates.success) {
          const allowed = updates.data as Record<string, unknown>
          for (const key of Object.keys(allowed)) if (['name','botanicalName','icon','type','sunlight','sunHoursRequired','spacingIn','rowSpacingIn','depthIn','daysToMaturityMin','daysToMaturityMax','plantingMethod','zonesMin','zonesMax','waterNeeds','wateringIntervalDays','soilPHMin','soilPHMax','soilNotes','storageLife','summary','careTip','pests','commonProblems','preservingIdeas','heatZones','coldHardiness'].includes(key)) appliedFields.push(key)
          if (appliedFields.length) await req.payload.update({ collection: 'plants', id: plant.id, data: { ...Object.fromEntries(appliedFields.map((key) => [key, allowed[key]])), aiEnrichedAt: new Date().toISOString() }, overrideAccess: true, req })
        }
      }
      const history = Array.isArray(plant.aiReviews) ? [...plant.aiReviews] : []
      history.push({ reviewNumber: Number(plant.aiReviewCount || 0) + 1, reviewedAt: new Date().toISOString(), model: String(model.id), modelLabel: `${model.provider || 'openai-compatible'}:${model.modelID}`, verdict: review.verdict, confidence: review.confidence, opinion: review.opinion, notesForNextReview: review.notesForNextReview, appliedFields, changesSummary: review.changesSummary })
      await req.payload.update({ collection: 'plants', id: plant.id, data: { aiReviewCount: history.length, aiLastReviewedAt: new Date().toISOString(), aiReviews: history.slice(-10) }, context: { skipAdminReviewStamp: true, skipCompanionSync: true, skipRevalidate: true }, overrideAccess: true, req })
      reviewed++
    }
    return { output: { reviewed, skipped } }
  },
}
