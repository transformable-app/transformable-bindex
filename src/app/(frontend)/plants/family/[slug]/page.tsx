import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PLANT_FAMILIES, PLANTS_SEED } from '@/lib/trellis/plantData'

export const revalidate = 86400

export async function generateStaticParams() {
  return PLANT_FAMILIES.map((f) => ({ slug: f.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const family = PLANT_FAMILIES.find((f) => f.slug === slug)
  if (!family) return { title: 'Plant Family Not Found | Trellis' }
  return {
    title: `${family.name} Crops & Companion Rules | Trellis`,
    description: family.description,
  }
}

export default async function PlantFamilyPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const family = PLANT_FAMILIES.find((f) => f.slug === slug)
  if (!family) notFound()

  const members = PLANTS_SEED.filter((p) => p.familySlug === family.slug)

  return (
    <main className="min-h-screen bg-[#faf7e9] text-[#173f30] px-5 py-12">
      <div className="mx-auto max-w-5xl space-y-8">
        <Link href="/plants" className="text-sm font-semibold underline">
          ← All plants
        </Link>
        <header className="rounded-3xl bg-[#cce891] p-8 text-[#16392b]">
          <p className="text-xs font-bold uppercase tracking-[0.16em]">Plant Family</p>
          <h1 className="mt-2 text-4xl" style={{ fontFamily: 'Georgia, serif' }}>
            {family.name}
          </h1>
          <p className="mt-2 max-w-2xl text-lg">{family.description}</p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((plant) => (
            <Link
              key={plant.slug}
              href={`/plants/${plant.slug}`}
              className="rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-5 hover:border-[#173f30]"
            >
              <div className="text-3xl">{plant.icon}</div>
              <h2 className="mt-2 text-xl font-bold" style={{ fontFamily: 'Georgia, serif' }}>
                {plant.name}
              </h2>
              <p className="mt-1 text-sm text-[#466153]">{plant.summary}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  )
}
