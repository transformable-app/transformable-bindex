import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { PLANT_FAMILIES, PLANTS_SEED, type PlantSeed } from '@/lib/trellis/plantData'
import { computePlantingWindow } from '@/lib/trellis/calendar'

export const revalidate = 86400

async function findPlantBySlug(slug: string): Promise<PlantSeed | null> {
  try {
    const payload = await getPayload({ config: configPromise })
    const res = await payload.find({
      collection: 'plants',
      where: { slug: { equals: slug } },
      limit: 1,
      depth: 1,
      overrideAccess: true,
    })
    const doc = res.docs[0]
    if (doc) {
      return {
        slug: doc.slug,
        name: doc.name,
        botanicalName: doc.botanicalName || '',
        icon: doc.icon || '🌱',
        familySlug:
          doc.family && typeof doc.family === 'object'
            ? ((doc.family as { slug?: string }).slug ?? null)
            : null,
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
        preservingIdeas: Array.isArray(doc.preservingIdeas)
          ? doc.preservingIdeas.map((i) => i.idea)
          : [],
        pests: Array.isArray(doc.pests)
          ? doc.pests.map((p) => ({ name: p.name, prevention: p.prevention || '' }))
          : [],
        commonProblems: Array.isArray(doc.commonProblems)
          ? doc.commonProblems.map((c) => ({ symptom: c.symptom, remedy: c.remedy || '' }))
          : [],
        companionSlugs: Array.isArray(doc.companionPlants)
          ? doc.companionPlants
              .map((c) => (c && typeof c === 'object' ? (c as { slug?: string }).slug : undefined))
              .filter((v): v is string => Boolean(v))
          : [],
        avoidSlugs: Array.isArray(doc.avoidCompanions)
          ? doc.avoidCompanions
              .map((c) => (c && typeof c === 'object' ? (c as { slug?: string }).slug : undefined))
              .filter((v): v is string => Boolean(v))
          : [],
        summary: doc.summary || '',
        careTip: doc.careTip || '',
      }
    }
  } catch {
    // Fallback to built-in seed catalog.
  }

  return PLANTS_SEED.find((p) => p.slug === slug) ?? null
}

export async function generateStaticParams() {
  return PLANTS_SEED.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const plant = await findPlantBySlug(slug)
  if (!plant) return { title: 'Plant Not Found | Trellis' }
  return {
    title: `How to Grow ${plant.name} (${plant.botanicalName}) | Trellis`,
    description: plant.summary,
  }
}

export default async function PlantDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const plant = await findPlantBySlug(slug)
  if (!plant) notFound()

  const family = PLANT_FAMILIES.find((f) => f.slug === plant.familySlug)
  const companions = (plant.companionSlugs ?? [])
    .map((s) => PLANTS_SEED.find((p) => p.slug === s))
    .filter((p): p is PlantSeed => Boolean(p))
  const avoids = (plant.avoidSlugs ?? [])
    .map((s) => PLANTS_SEED.find((p) => p.slug === s))
    .filter((p): p is PlantSeed => Boolean(p))

  const sampleWindow = computePlantingWindow(plant, '2026-04-15', '2026-11-01', '2026-05-18')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `How to Grow ${plant.name}`,
    description: plant.summary,
    about: plant.botanicalName,
  }

  return (
    <main className="min-h-screen bg-[#faf7e9] text-[#173f30] px-5 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto max-w-4xl space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/plants" className="text-sm font-semibold underline">
            ← Back to Plant library
          </Link>
          <div className="flex gap-3">
            <a
              href={`trellis://plant/${plant.slug}`}
              className="rounded-full bg-[#173f30] px-5 py-2.5 text-sm font-bold text-[#faf7e9]"
            >
              Plan this in Trellis app
            </a>
            <Link
              href={`/?plant=${plant.slug}#planner`}
              className="rounded-full border border-[#173f30]/30 bg-[#fffef8] px-5 py-2.5 text-sm font-bold text-[#173f30]"
            >
              Open web planner
            </Link>
          </div>
        </div>

        <header className="rounded-3xl bg-[#cce891] p-8 text-[#16392b]">
          <div className="flex items-center gap-4">
            <span className="text-5xl" aria-hidden="true">
              {plant.icon}
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em]">
                {plant.type}
                {family ? (
                  <>
                    {' · '}
                    <Link href={`/plants/family/${family.slug}`} className="underline">
                      {family.name}
                    </Link>
                  </>
                ) : null}
              </p>
              <h1 className="mt-1 text-4xl sm:text-5xl" style={{ fontFamily: 'Georgia, serif' }}>
                {plant.name}
              </h1>
              <p className="text-sm italic opacity-80">{plant.botanicalName}</p>
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-lg">{plant.summary}</p>
        </header>

        <section className="rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-6">
          <h2 className="text-2xl mb-4" style={{ fontFamily: 'Georgia, serif' }}>
            Growing specifications
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 text-sm">
            <div>
              <div className="text-[#466153] font-semibold">Sunlight</div>
              <div className="font-bold">
                {plant.sunlight === 'full-sun' ? 'Full sun' : 'Partial sun'} ({plant.sunHoursText})
              </div>
            </div>
            <div>
              <div className="text-[#466153] font-semibold">Spacing</div>
              <div className="font-bold">
                {plant.spacingIn} in apart · {plant.rowSpacingIn} in rows
              </div>
            </div>
            <div>
              <div className="text-[#466153] font-semibold">Seed depth</div>
              <div className="font-bold">{plant.depthIn} in</div>
            </div>
            <div>
              <div className="text-[#466153] font-semibold">Days to maturity</div>
              <div className="font-bold">
                {plant.daysToMaturityMin}–{plant.daysToMaturityMax} days
              </div>
            </div>
            <div>
              <div className="text-[#466153] font-semibold">USDA zones</div>
              <div className="font-bold">
                Zones {plant.zonesMin}–{plant.zonesMax}
              </div>
            </div>
            <div>
              <div className="text-[#466153] font-semibold">Watering & yield</div>
              <div className="font-bold">
                Every {plant.wateringIntervalDays}d · ~{plant.yieldPerPlantLb} lb/plant
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-6 space-y-3">
          <h2 className="text-2xl" style={{ fontFamily: 'Georgia, serif' }}>
            Example Zone 8b planting calendar
          </h2>
          <p className="text-sm text-[#466153]">
            Based on an April 15 average last frost and November 1 first fall frost:
          </p>
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            {sampleWindow.indoorStartDate && (
              <div className="rounded-xl bg-[#faf7e9] p-3">
                <div className="font-semibold text-[#466153]">Start indoors</div>
                <div className="font-bold">{sampleWindow.indoorStartDate}</div>
              </div>
            )}
            <div className="rounded-xl bg-[#faf7e9] p-3">
              <div className="font-semibold text-[#466153]">{sampleWindow.primaryAction}</div>
              <div className="font-bold">{sampleWindow.primaryDate}</div>
            </div>
            <div className="rounded-xl bg-[#cce891] p-3 text-[#16392b]">
              <div className="font-semibold">Estimated harvest</div>
              <div className="font-bold">
                {sampleWindow.harvestStartDate} – {sampleWindow.harvestEndDate}
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-6">
            <h2 className="text-xl mb-3" style={{ fontFamily: 'Georgia, serif' }}>
              Good companions
            </h2>
            {companions.length === 0 ? (
              <p className="text-sm text-[#466153]">Compatible with most kitchen garden herbs.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {companions.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/plants/${c.slug}`}
                    className="rounded-full bg-[#cce891] px-3 py-1 text-sm font-semibold text-[#16392b]"
                  >
                    {c.icon} {c.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-6">
            <h2 className="text-xl mb-3" style={{ fontFamily: 'Georgia, serif' }}>
              Avoid planting nearby
            </h2>
            {avoids.length === 0 ? (
              <p className="text-sm text-[#466153]">No major antagonistic neighbors recorded.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {avoids.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/plants/${c.slug}`}
                    className="rounded-full bg-[#f5ebd9] px-3 py-1 text-sm font-semibold text-[#bc512f]"
                  >
                    {c.icon} {c.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
