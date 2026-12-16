import { getPayload } from 'payload'
import config from '@payload-config'
import { MorningPlanner } from '@/components/Trellis/MorningPlanner'
import { getStaticDemoSnapshot, type DemoSnapshot } from '@/lib/trellis/demoGarden'
import { buildDemoSnapshot } from '@/lib/trellis/demoGardenServer'

export const dynamic = 'force-dynamic'

export default async function TrellisHomePage() {
  let initialDemo: DemoSnapshot
  try {
    const payload = await getPayload({ config })
    initialDemo = await buildDemoSnapshot(payload)
  } catch {
    initialDemo = getStaticDemoSnapshot()
  }

  return <MorningPlanner initialDemo={initialDemo} />
}
