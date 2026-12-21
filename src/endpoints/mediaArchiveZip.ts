import path from 'node:path'
import { Readable } from 'node:stream'
import { ZipFile } from 'yazl'
import type { Endpoint } from 'payload'
import { getMediaStaticDir } from '@/utilities/mediaStorage'

export const mediaArchive: Endpoint = {
  path: '/bindex/media/archive',
  method: 'get',
  handler: async (req) => {
    const user = req.user
    if (user?.collection !== 'users') return new Response(null, { status: 401 })
    const zip = new ZipFile()
    const output = zip.outputStream as Readable
    zip.on('error', (error: Error) => output.destroy(error))
    const stream = Readable.toWeb(output) as ReadableStream
    // Page by immutable ID to avoid skipping files when other uploads are added.
    async function populate(owner: string) {
      let cursor = ''
      let count = 0
      while (!output.destroyed) {
        const media = await req.payload.find({
          collection: 'media',
          where: {
            bindexUploader: { equals: owner },
            ...(cursor ? { id: { greater_than: cursor } } : {}),
          },
          select: { filename: true },
          sort: 'id',
          limit: 100,
          depth: 0,
          overrideAccess: true,
          req,
        })
        for (const doc of media.docs) {
          const name = doc.filename
          if (!name || name === '.' || name === '..' || /[\\/\x00]/.test(name))
            throw new Error('Invalid media filename')
          zip.addFile(
            path.join(getMediaStaticDir(), name),
            doc.id + '-' + name.replace(/[^a-zA-Z0-9_.-]/g, '_'),
            { compress: false },
          )
          cursor = doc.id
          count++
        }
        if (!media.hasNextPage || !media.docs.length) break
      }
      if (!count)
        zip.addBuffer(Buffer.from('There are no uploaded files in this account.'), 'README.txt')
      zip.end()
    }
    void populate(user.id).catch((error) => output.destroy(error))
    return new Response(stream, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="bindex-media.zip"',
        'Cache-Control': 'private, no-store',
      },
    })
  },
}
