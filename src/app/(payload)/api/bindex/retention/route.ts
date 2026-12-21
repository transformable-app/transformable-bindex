import { createLocalReq, getPayload } from 'payload'
import config from '@payload-config'
import { expireBindexMedia } from '@/jobs/expireBindexMedia'

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret)
    return new Response(null, { status: 401 })
  const payload = await getPayload({ config })
  const req = await createLocalReq({}, payload)
  return Response.json(await expireBindexMedia(req))
}
