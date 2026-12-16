import type { TaskConfig } from 'payload'
import { z } from 'zod'
import { generateStructuredJson, resolveTextAIModel } from '@/lib/aiModelClient'
import { plantAIItem } from '@/lib/trellis/plantAiSchema'
import { setCached } from '@/lib/trellis/cache'

const batchResponse = z.object({ plants: z.array(z.unknown()).max(20) })
export const ingestTrellisPlantsTask: TaskConfig<{ input: { batchKey: string; topic: string; targetCount?: number; modelId?: string; autoPublish?: boolean; customPrompt?: string }; output: { createdCount: number; skippedCount: number; invalidCount: number; batchKey: string } }> = {
  slug: 'ingestTrellisPlants', label: 'Load plants with AI',
  inputSchema: [
    { name: 'batchKey', type: 'text', required: true }, { name: 'topic', type: 'text', required: true },
    { name: 'targetCount', type: 'number' },
    { name: 'modelId', type: 'text' }, { name: 'autoPublish', type: 'checkbox' }, { name: 'customPrompt', type: 'textarea' },
  ],
  handler: async ({ input, req }) => {
    const { model, apiKey } = await resolveTextAIModel(req.payload, input.modelId)
    const cacheKey = `plant-ai-ingest:v1:${input.batchKey}:${model.id}`
    const [existing, families] = await Promise.all([
      req.payload.find({ collection: 'plants', limit: 10000, pagination: false, depth: 0, overrideAccess: true, select: { slug: true } }),
      req.payload.find({ collection: 'plant-families', limit: 500, pagination: false, depth: 0, overrideAccess: true, select: { slug: true } }),
    ])
    const known = new Set(existing.docs.map((plant) => plant.slug))
    const target = Math.max(1, Math.min(12, Number(input.targetCount) || 12))
    const raw = await generateStructuredJson({ model, apiKey, system: 'You are an expert horticulturist. Return accurate, conservative planting guidance in JSON. Never invent certainty; use typical ranges. Do not duplicate existing slugs. Return only the requested plants.', prompt: `${input.customPrompt || input.topic}\nReturn exactly ${target} plants. Existing plant slugs: ${[...known].join(', ')}. Canonical plant family slugs: ${families.docs.map((family) => family.slug).join(', ')}. Each plant must include every required field in the schema. Companion and avoid slugs may refer to existing plants or plants in this batch.`, zodSchema: batchResponse, useSearchGrounding: Boolean(model.supportsSearchGrounding), maxOutputTokens: 12000, signal: AbortSignal.timeout(55_000) })
    const valid = raw.plants.map((plant) => plantAIItem.safeParse(plant)).filter((result) => result.success).map((result) => result.data)
    let createdCount = 0
    let skippedCount = 0
    for (const plant of valid) {
      if (known.has(plant.slug)) { skippedCount++; continue }
      const family = plant.familySlug ? families.docs.find((item) => item.slug === plant.familySlug) : undefined
      const created = await req.payload.create({ collection: 'plants', overrideAccess: true, context: { skipCompanionSync: true, skipRevalidate: true }, data: {
        name: plant.name, slug: plant.slug, botanicalName: plant.botanicalName, icon: plant.icon || '🌱', family: family?.id,
        type: plant.type, sunlight: plant.sunlight, sunHoursRequired: plant.sunHoursRequired, spacingIn: plant.spacingIn, rowSpacingIn: plant.rowSpacingIn, depthIn: plant.depthIn,
        daysToMaturityMin: plant.daysToMaturityMin, daysToMaturityMax: plant.daysToMaturityMax, plantingMethod: plant.plantingMethod, zonesMin: plant.zonesMin, zonesMax: plant.zonesMax,
        waterNeeds: plant.waterNeeds, wateringIntervalDays: plant.wateringIntervalDays, soilPHMin: plant.soilPHMin, soilPHMax: plant.soilPHMax, soilNotes: plant.soilNotes,
        storageLife: plant.storageLife, summary: plant.summary, careTip: plant.careTip, pests: plant.pests, commonProblems: plant.commonProblems,
        preservingIdeas: plant.preservingIdeas.map((idea) => ({ idea })), heatZones: plant.heatZones, coldHardiness: plant.coldHardiness,
        status: input.autoPublish === false ? 'draft' : 'published', source: 'ai', aiModel: `${model.provider || 'openai-compatible'}:${model.modelID}`, aiEnrichedAt: new Date().toISOString(), adminReviewStatus: 'unreviewed', aiReviewCount: 0, aiReviews: [],
      } })
      known.add(plant.slug); createdCount++
      const idsFor = async (slugs: string[]) => {
        const ids: string[] = []
        for (const slug of slugs) {
          const found = slug === plant.slug ? created : await req.payload.find({ collection: 'plants', where: { slug: { equals: slug } }, limit: 1, depth: 0, overrideAccess: true }).then((result) => result.docs[0])
          if (found) ids.push(String(found.id))
        }
        return ids
      }
      const [companions, avoids] = await Promise.all([idsFor(plant.companionSlugs), idsFor(plant.avoidSlugs)])
      if (companions.length || avoids.length) await req.payload.update({ collection: 'plants', id: created.id, overrideAccess: true, context: { skipCompanionSync: true, skipRevalidate: true }, data: { companionPlants: companions, avoidCompanions: avoids } })
    }
    const invalidCount = raw.plants.length - valid.length
    await setCached(req.payload, cacheKey, 'ai', { createdCount, at: new Date().toISOString() }, 30 * 86400)
    return { output: { createdCount, skippedCount, invalidCount, batchKey: input.batchKey } }
  },
}
