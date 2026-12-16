import 'dotenv/config'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { seedTrellisCatalog } from '../src/lib/trellis/plantData'

async function main() {
  const payload = await getPayload({ config })
  const result = await seedTrellisCatalog(payload, {
    includeDemoGarden: process.argv.includes('demo'),
    syncSeeded: process.argv.includes('sync'),
  })
  console.log('Seeded Trellis catalog:', result)
  for (const collection of ['plants', 'plant-families', 'zones', 'task-templates'] as const) {
    const { totalDocs } = await payload.count({ collection, overrideAccess: true })
    console.log(`${collection}: ${totalDocs} editable records`)
  }
  process.exit(0)
}

await main().catch((err) => {
  console.error(err)
  process.exit(1)
})
