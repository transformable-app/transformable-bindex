import type { Metadata } from 'next'
import Link from 'next/link'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { PlantsDirectory } from '@/components/Trellis/PlantsDirectory'
import { PLANTS_SEED, type PlantSeed } from '@/lib/trellis/plantData'

export const revalidate = 86400

export const metadata: Metadata = {
  title: 'Plant Library | Trellis Garden Planner',
  description:
    'Growing guides, frost-date planting windows, spacing specs, and companion planting advice for 50+ vegetables, herbs, fruits, and flowers.',
}

async function loadPlants(): Promise<PlantSeed[]> {
  try {
    const payload = await getPayload({ config: configPromise })
    const res = await payload.find({
      collection: 'plants',
      where: { status: { equals: 'published' } },
      limit: 200,
      depth: 1,
      overrideAccess: true,
    })
    if (res.docs.length > 0) {
      return res.docs.map((doc) => ({
        slug: doc.slug,
        name: doc.name,
        botanicalName: doc.botanicalName || '',
        icon: doc.icon || '🌱',
        familySlug:
          doc.family && typeof doc.family === 'object' ? (doc.family as { slug?: string }).slug ?? null : null,
        type: (doc.type as PlantSeed['type']) || 'vegetable',
        sunlight: (doc.sunlight as PlantSeed['sunlight']) || 'full-sun',
        sunHoursText: doc.sunHoursText || '6+ hours',
        sunHoursRequired: doc.sunHoursRequired ?? 6,
        spacingIn: doc.spacingIn,
        rowSpacingIn: doc.rowSpacingIn ?? 18,
        depthIn: doc.depthIn ?? 0.25,
        daysToMaturityMin: doc.daysToMaturityMin,
        daysToMaturityMax: doc.daysToMaturityMax,
        plantingMethod: (doc.plantingMethod as PlantSeed['plantingMethod']) || 'direct-sow',
        startIndoorsWeeksBeforeFrost: doc.startIndoorsWeeksBeforeFrost ?? null,
        directSowWeeksAfterFrost: doc.directSowWeeksAfterFrost ?? null,
        directSowWeeksBeforeFrost: doc.directSowWeeksBeforeFrost ?? null,
        zonesMin: doc.zonesMin ?? 3,
        zonesMax: doc.zonesMax ?? 10,
        waterNeeds: (doc.waterNeeds as PlantSeed['waterNeeds']) || 'medium',
        wateringIntervalDays: doc.wateringIntervalDays ?? 3,
        soilPHMin: doc.soilPHMin ?? 6.0,
        soilPHMax: doc.soilPHMax ?? 7.0,
        soilNotes: doc.soilNotes || '',
        yieldPerPlantLb: doc.yieldPerPlantLb ?? 1,
        storageLife: doc.storageLife || '',
        preservingIdeas: [],
        pests: [],
        commonProblems: [],
        summary: doc.summary || '',
        careTip: doc.careTip || '',
      }))
    }
  } catch {
    // Fallback to built-in plant dataset when DB is not initialized.
  }
  return PLANTS_SEED
}

export default async function PlantsIndexPage() {
  const plants = await loadPlants()

  return (
    <main className="min-h-screen bg-[#faf7e9] text-[#173f30] px-5 py-12">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#173f30]/20 pb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#466153]">
              Trellis Plant Reference
            </p>
            <h1 className="mt-2 text-4xl sm:text-5xl" style={{ fontFamily: 'Georgia, serif' }}>
              Plant library
            </h1>
            <p className="mt-2 max-w-2xl text-base text-[#466153]">
              Spacing, sun, frost windows, harvest estimates, and companion pairings for your
              garden beds.
            </p>
          </div>
          <Link
            href="/#planner"
            className="rounded-full bg-[#173f30] px-5 py-2.5 text-sm font-bold text-[#faf7e9]"
          >
            Open web planner
          </Link>
        </div>

        <PlantsDirectory plants={plants} />
      </div>
    </main>
  )
}
