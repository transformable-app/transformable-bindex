import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import sharp from 'sharp'

const assetsDir = fileURLToPath(new URL('../assets/', import.meta.url))
const mark = await readFile(path.join(assetsDir, 'trellis-mark.svg'))
const adaptiveMark = await readFile(path.join(assetsDir, 'trellis-adaptive.svg'))
const icon = await sharp(mark).resize(1024, 1024).png().toBuffer()

await sharp({
  create: {
    width: 1024,
    height: 1024,
    channels: 4,
    background: '#cce891',
  },
})
  .composite([{ input: icon }])
  .png()
  .toFile(path.join(assetsDir, 'icon.png'))

await sharp(mark).resize(1024, 1024).png().toFile(path.join(assetsDir, 'splash-icon.png'))
await sharp(path.resolve(assetsDir, '../../../public/favicon.svg'), { density: 576 })
  .resize(48, 48)
  .png()
  .toFile(path.join(assetsDir, 'favicon.png'))
await sharp(adaptiveMark)
  .resize(1024, 1024)
  .png()
  .toFile(path.join(assetsDir, 'adaptive-icon.png'))

console.log('Generated Trellis 1024px app, splash, and adaptive icons plus the 48px favicon.')
