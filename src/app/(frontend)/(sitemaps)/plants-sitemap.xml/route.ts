import { getServerSideSitemap } from 'next-sitemap'
import { PLANT_FAMILIES, PLANTS_SEED } from '@/lib/trellis/plantData'
import { USDA_ZONES } from '@/lib/trellis/zones'
import { getRuntimePublicSiteURL } from '@/utilities/getURL'

export async function GET() {
  const siteUrl = getRuntimePublicSiteURL()
  const now = new Date().toISOString()

  const urls = [
    `${siteUrl}/`,
    `${siteUrl}/plants`,
    `${siteUrl}/pricing`,
    ...PLANTS_SEED.map((p) => `${siteUrl}/plants/${p.slug}`),
    ...PLANT_FAMILIES.map((f) => `${siteUrl}/plants/family/${f.slug}`),
    ...USDA_ZONES.map((z) => `${siteUrl}/zones/${z.zoneId}/what-to-plant`),
  ]

  return getServerSideSitemap(
    urls.map((loc) => ({
      loc,
      lastmod: now,
    })),
  )
}
