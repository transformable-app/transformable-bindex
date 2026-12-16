import type { BasePayload } from 'payload'
import { getStaticDemoSnapshot, type DemoPlantSummary, type DemoSnapshot } from './demoGarden'

export async function buildDemoSnapshot(payload?: BasePayload): Promise<DemoSnapshot> {
  const fallback = getStaticDemoSnapshot()
  if (!payload) return fallback

  try {
    const published = await payload.find({
      collection: 'plants',
      where: { status: { equals: 'published' } },
      limit: 12,
      depth: 0,
      overrideAccess: true,
    })
    if (published.docs.length > 0) {
      const plants: DemoPlantSummary[] = published.docs.map((doc) => ({
        slug: doc.slug,
        name: doc.name,
        icon: doc.icon || '🌱',
        sunlight:
          doc.sunlight === 'full-sun'
            ? 'Full sun'
            : doc.sunlight === 'partial'
              ? 'Partial sun'
              : 'Shade',
        spacingIn: doc.spacingIn,
        summary: doc.summary || '',
        careTip: doc.careTip || '',
        daysToMaturityMin: doc.daysToMaturityMin,
        daysToMaturityMax: doc.daysToMaturityMax,
      }))
      return { ...fallback, plants }
    }
  } catch {
    // Fall back to static seed dataset when DB is empty or unavailable.
  }

  return fallback
}
