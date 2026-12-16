import type { Endpoint } from 'payload'
import { adminOnly } from '@/access/adminOnly'
import { plantBatchPresets } from '@/lib/trellis/plantAiSchema'

export const loadPlantLibraryEndpoint: Endpoint = {
  path: '/trellis/load-plants', method: 'post',
  handler: async (req) => {
    if (!adminOnly({ req })) return Response.json({ error: 'Admin required' }, { status: 403 })
    const action = String(req.query.action || 'summary')
    if (action === 'summary') {
      const [plants, models] = await Promise.all([
        req.payload.find({ collection: 'plants', limit: 10000, pagination: false, depth: 0, overrideAccess: true }),
        req.payload.find({ collection: 'ai-models', where: { and: [{ enabled: { equals: true } }, { supportsText: { equals: true } }] }, limit: 100, pagination: false, depth: 0, overrideAccess: true }),
      ])
      const reviewCounts = plants.docs.reduce((counts, p) => { const status = p.adminReviewStatus || 'unreviewed'; counts[status] = (counts[status] || 0) + 1; counts.reviews += Number(p.aiReviewCount || 0); counts.eligible += Number(p.aiReviewCount || 0) < 3 ? 1 : 0; return counts }, { unreviewed: 0, approved: 0, 'needs-changes': 0, reviews: 0, eligible: 0 } as Record<string, number>)
      return Response.json({ count: plants.totalDocs, aiCount: plants.docs.filter((p) => p.source === 'ai').length, seedCount: plants.docs.filter((p) => p.source === 'seed').length, publishedCount: plants.docs.filter((p) => p.status === 'published').length, draftCount: plants.docs.filter((p) => p.status === 'draft').length, reviewCounts, models: models.docs.map((m) => ({ id: m.id, name: m.name, provider: m.provider || 'openai-compatible', modelID: m.modelID, isDefault: m.isDefault })), batches: plantBatchPresets, defaultMaxReviews: 3, maxReviewsCap: 10 })
    }
    if (action !== 'start') return Response.json({ error: 'Unknown action.' }, { status: 400 })
    let body: { modelId?: string; autoPublish?: boolean; batchKeys?: string[]; customPrompt?: string; mode?: 'seed' | 'review' | 'seed-and-review'; targetCount?: number; maxReviews?: number } = {}
    try { body = await req.json?.() as typeof body || {} } catch { body = {} }
    const mode = body.mode || 'seed'
    const count = Math.max(1, Math.min(200, Math.floor(Number(body.targetCount) || 12)))
    const selected = body.batchKeys?.length ? plantBatchPresets.filter((batch) => body.batchKeys?.includes(batch.key)) : [...plantBatchPresets]
    const tasks: Promise<any>[] = []
    if (mode !== 'review') {
      const topics = body.customPrompt?.trim() ? [{ key: `custom-${Date.now()}`, prompt: 'Custom plant request', customPrompt: body.customPrompt.trim() }] : selected
      for (let i = 0; i < count; i += 12) {
        const topic = topics[Math.floor(i / 12) % Math.max(1, topics.length)]
        if (!topic) break
        tasks.push(req.payload.jobs.queue({ task: 'ingestTrellisPlants', input: { batchKey: `${topic.key}-${Date.now()}-${i}`, topic: topic.prompt, customPrompt: 'customPrompt' in topic ? topic.customPrompt : undefined, targetCount: Math.min(12, count - i), modelId: body.modelId, autoPublish: body.autoPublish !== false }, overrideAccess: true, req }))
      }
    }
    if (mode !== 'seed') tasks.push(req.payload.jobs.queue({ task: 'reviewTrellisPlants', input: { modelId: body.modelId, maxReviews: Math.max(1, Math.min(10, Number(body.maxReviews) || 3)), applyUpdates: true }, overrideAccess: true, req }))
    const jobs = await Promise.all(tasks)
    return Response.json({ queued: jobs.length, ingestJobs: mode === 'review' ? 0 : Math.ceil(count / 12), reviewJobs: mode === 'seed' ? 0 : 1, jobIds: jobs.map((job) => job.id) }, { status: 202 })
  },
}
