import { access, copyFile, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import sharp from 'sharp'

const assetsDir = fileURLToPath(new URL('../assets/', import.meta.url))
const mark = await readFile(path.join(assetsDir, 'bindex-mark.svg'))
const adaptiveMark = await readFile(path.join(assetsDir, 'bindex-adaptive.svg'))
// iOS applies its own corner mask and requires an opaque app icon.
await sharp(mark).resize(1024, 1024).removeAlpha().png().toFile(path.join(assetsDir, 'icon.png'))

await sharp(mark).resize(1024, 1024).png().toFile(path.join(assetsDir, 'splash-icon.png'))
await sharp(adaptiveMark)
  .resize(1024, 1024)
  .png()
  .toFile(path.join(assetsDir, 'adaptive-icon.png'))

// Keep web and App Store exports tied to the same app artwork.
const root = path.resolve(assetsDir, '../../..')
const faviconSVG = mark.toString().replace('<rect width="32" height="32"', '<rect rx="8" width="32" height="32"')
await writeFile(path.join(root, 'public/favicon.svg'), faviconSVG)
const favicon = await sharp(Buffer.from(faviconSVG)).resize(48, 48).png().toBuffer()
await writeFile(path.join(assetsDir, 'favicon.png'), favicon)
// ICO directory containing a PNG image (supported by modern browsers).
const ico = Buffer.alloc(22)
ico.writeUInt16LE(1, 2)
ico.writeUInt16LE(1, 4)
ico[6] = 48
ico[7] = 48
ico.writeUInt16LE(1, 10)
ico.writeUInt16LE(32, 12)
ico.writeUInt32LE(favicon.length, 14)
ico.writeUInt32LE(22, 18)
await writeFile(path.join(root, 'public/favicon.ico'), Buffer.concat([ico, favicon]))
await copyFile(path.join(assetsDir, 'icon.png'), path.join(root, 'appstore-assets/Bindex-1024.png'))

// Refresh an existing native project without running prebuild or changing signing.
const catalog = path.resolve(assetsDir, '../ios/Trellis/Images.xcassets')
let hasNativeCatalog = false
try {
  await access(catalog)
  hasNativeCatalog = true
} catch {
  // Native projects are generated and may be absent on a fresh checkout.
}
if (hasNativeCatalog) {
  await copyFile(path.join(assetsDir, 'icon.png'), path.join(catalog, 'AppIcon.appiconset/App-Icon-1024x1024@1x.png'))
  for (const filename of ['image.png', 'image@2x.png', 'image@3x.png']) {
    const destination = path.join(catalog, 'SplashScreenLogo.imageset', filename)
    const { width, height } = await sharp(destination).metadata()
    await sharp(mark).resize(width, height).png().toFile(`${destination}.tmp`)
    await rename(`${destination}.tmp`, destination)
  }
}
console.log('Generated Bindex app, splash, adaptive, web favicon, App Store, and existing iOS assets.')
