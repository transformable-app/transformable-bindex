import type { Metadata } from 'next'
import Link from 'next/link'
import { PLANTS_SEED } from '@/lib/trellis/plantData'
import { lookupZoneByCode, parseZoneNumber, resolveFrostDatesForYear, USDA_ZONES } from '@/lib/trellis/zones'
import { computePlantingWindow } from '@/lib/trellis/calendar'

export const revalidate = 86400

export async function generateStaticParams() {
  return USDA_ZONES.map((z) => ({ zone: z.zoneId }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ zone: string }>
}): Promise<Metadata> {
  const { zone } = await params
  const record = lookupZoneByCode(zone)
  return {
    title: `What to Plant in USDA Zone ${record.zoneId} | Trellis`,
    description: `Average frost dates and personalized planting calendar for USDA Hardiness Zone ${record.zoneId}.`,
  }
}

export default async function ZoneWhatToPlantPage({
  params,
}: {
  params: Promise<{ zone: string }>
}) {
  const { zone } = await params
  const record = lookupZoneByCode(zone)
  const zoneNum = parseZoneNumber(record.zoneId)
  const frost = resolveFrostDatesForYear(record.zoneId)
  const suitable = PLANTS_SEED.filter(
    (p) => Math.floor(zoneNum) >= p.zonesMin && Math.floor(zoneNum) <= p.zonesMax,
  )

  return (
    <main className="min-h-screen bg-[#faf7e9] text-[#173f30] px-5 py-12">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/plants" className="text-sm font-semibold underline">
            ← Plant library
          </Link>
          <Link
            href="/#planner"
            className="rounded-full bg-[#173f30] px-5 py-2 text-sm font-bold text-[#faf7e9]"
          >
            Open web planner
          </Link>
        </div>

        <header className="rounded-3xl bg-[#cce891] p-8 text-[#16392b]">
          <p className="text-xs font-bold uppercase tracking-[0.16em]">USDA Hardiness Guide</p>
          <h1 className="mt-2 text-4xl sm:text-5xl" style={{ fontFamily: 'Georgia, serif' }}>
            What to plant in Zone {record.zoneId}
          </h1>
          <p className="mt-2 text-base">
            Average last spring frost: <strong>{frost.lastFrostDate}</strong> · Average first fall
            frost: <strong>{frost.firstFrostDate}</strong> · Winter lows {record.minTempF}°F to{' '}
            {record.maxTempF}°F.
          </p>
          <p className="mt-2 text-sm opacity-90">{record.hardinessNotes}</p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {suitable.slice(0, 24).map((plant) => {
            const win = computePlantingWindow(plant, frost.lastFrostDate, frost.firstFrostDate)
            return (
              <Link
                key={plant.slug}
                href={`/plants/${plant.slug}`}
                className="rounded-2xl border border-[#173f30]/15 bg-[#fffef8] p-5 hover:border-[#173f30]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-3xl">{plant.icon}</span>
                  <span className="rounded-full bg-[#cce891] px-2.5 py-0.5 text-xs font-bold text-[#16392b]">
                    {win.primaryAction}: {win.primaryDate.slice(5)}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-bold" style={{ fontFamily: 'Georgia, serif' }}>
                  {plant.name}
                </h2>
                <p className="mt-1 text-sm text-[#466153]">{plant.summary}</p>
              </Link>
            )
          })}
        </div>
      </div>
    </main>
  )
}
