#!/usr/bin/env node
/**
 * Render variations of the photo-based Bindex Christmas QR video
 * (marketing/bindex-christmas-qr.mp4) with different bin backgrounds
 * (e.g., basement, garage, attic) and matching location text on both
 * the QR bin label and the Bindex app screens.
 *
 * Usage:
 *   node scripts/youtube-shorts/render-christmas-qr.mjs --location=basement
 *   node scripts/youtube-shorts/render-christmas-qr.mjs --location=garage
 *   node scripts/youtube-shorts/render-christmas-qr.mjs --all
 *   node scripts/youtube-shorts/render-christmas-qr.mjs --location=garage --room="Garage" --spot="North shelf" --code="BX-4K9M"
 *   node scripts/youtube-shorts/render-christmas-qr.mjs --location=basement --shots-only
 *   node scripts/youtube-shorts/render-christmas-qr.mjs --all --audio=original
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const QR_DIR = path.join(ROOT, 'marketing', 'qr')
const VARIANTS_DIR = path.join(QR_DIR, 'variants')
const ORIGINAL_VIDEO = path.join(ROOT, 'marketing', 'bindex-christmas-qr.mp4')
const DEFAULT_AUDIO = path.join(QR_DIR, 'upbeat-christmas-bells-24s.wav')
const AUDIO_GENERATOR = path.join(__dirname, 'generate-qr-audio.py')

const W = 1080
const H = 1920
const FPS = 30

// Built-in location presets. Add new presets by placing a 1080x1920 blank-front
// bin photo at marketing/qr/variants/<name>/pic1.png and adding an entry here.
const VARIANTS = {
  attic: {
    room: 'Attic',
    spot: 'West side',
    code: 'BX-7T2P',
    title: 'Christmas decor',
    openBinPhoto: path.join(QR_DIR, 'pic0.png'),
    binPhoto: path.join(QR_DIR, 'pic1.png'),
    items: ['Ornaments · 1', 'Tree lights · 1'],
    labelRect: { x: 245, y: 860, w: 570, h: 218 },
    outVideo: path.join(ROOT, 'marketing', 'bindex-christmas-qr-attic.mp4'),
  },
  basement: {
    room: 'Basement',
    spot: 'North rack',
    code: 'BX-7T2P',
    title: 'Christmas decor',
    openBinPhoto: path.join(VARIANTS_DIR, 'basement', 'pic0.png'),
    binPhoto: path.join(VARIANTS_DIR, 'basement', 'pic1.png'),
    items: ['Gold & star ornaments · 1', 'Multicolor C9 lights · 1'],
    labelRect: { x: 292, y: 942, w: 536, h: 205 },
    outVideo: path.join(ROOT, 'marketing', 'bindex-christmas-qr-basement.mp4'),
  },
  garage: {
    room: 'Garage',
    spot: 'East rack',
    code: 'BX-7T2P',
    title: 'Christmas decor',
    openBinPhoto: path.join(VARIANTS_DIR, 'garage', 'pic0.png'),
    binPhoto: path.join(VARIANTS_DIR, 'garage', 'pic1.png'),
    items: ['Plaid & wood ornaments · 1', 'White globe lights · 1'],
    labelRect: { x: 266, y: 942, w: 536, h: 205 },
    outVideo: path.join(ROOT, 'marketing', 'bindex-christmas-qr-garage.mp4'),
  },
}

// ---------------------------------------------------------------------------
// Pure JS ISO/IEC 18004 QR Code encoder (matching src/lib/bindex/qr.ts, EC-M)
// ---------------------------------------------------------------------------
const CODEWORDS_COUNT = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655]
const EC_PER_BLOCK_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24]
const NUM_BLOCKS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10]
const ALIGNMENT_CENTERS = [
  [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
  [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70],
]

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const root = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], root)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount)
  const rem = new Uint8Array(ecCount)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    rem.copyWithin(0, 1)
    rem[ecCount - 1] = 0
    for (let j = 0; j < ecCount; j++) rem[j] ^= gfMul(gen[j + 1], factor)
  }
  return rem
}

function chooseVersion(byteLength) {
  for (let v = 1; v < CODEWORDS_COUNT.length; v++) {
    const dataCap = CODEWORDS_COUNT[v] - EC_PER_BLOCK_M[v] * NUM_BLOCKS_M[v]
    const headerBits = 4 + (v < 10 ? 8 : 16)
    if (Math.ceil((headerBits + byteLength * 8) / 8) <= dataCap) return v
  }
  throw new Error('QR payload too long')
}

function encodeDataCodewords(bytes, version) {
  const totalData = CODEWORDS_COUNT[version] - EC_PER_BLOCK_M[version] * NUM_BLOCKS_M[version]
  const bits = []
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }
  push(0b0100, 4)
  push(bytes.length, version < 10 ? 8 : 16)
  for (const b of bytes) push(b, 8)
  const termLen = Math.min(4, totalData * 8 - bits.length)
  for (let i = 0; i < termLen; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)
  const out = new Uint8Array(totalData)
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i * 8 + j]
    out[i] = byte
  }
  const padBytes = [0xec, 0x11]
  let padIdx = 0
  for (let i = bits.length / 8; i < totalData; i++) {
    out[i] = padBytes[padIdx]
    padIdx ^= 1
  }
  return out
}

function interleaveBlocks(data, version) {
  const numBlocks = NUM_BLOCKS_M[version]
  const ecPerBlock = EC_PER_BLOCK_M[version]
  const totalCodewords = CODEWORDS_COUNT[version]
  const shortBlockLen = Math.floor(totalCodewords / numBlocks)
  const numShort = numBlocks - (totalCodewords % numBlocks)
  const shortDataLen = shortBlockLen - ecPerBlock
  const dataBlocks = []
  const ecBlocks = []
  let offset = 0
  for (let i = 0; i < numBlocks; i++) {
    const len = shortDataLen + (i >= numShort ? 1 : 0)
    const block = data.slice(offset, offset + len)
    offset += len
    dataBlocks.push(block)
    ecBlocks.push(rsRemainder(block, ecPerBlock))
  }
  const result = new Uint8Array(totalCodewords)
  let pos = 0
  for (let i = 0; i < shortDataLen + 1; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < dataBlocks[b].length) result[pos++] = dataBlocks[b][i]
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < numBlocks; b++) result[pos++] = ecBlocks[b][i]
  }
  return result
}

function createQrMatrix(text) {
  const bytes = new TextEncoder().encode(text)
  const version = chooseVersion(bytes.length)
  const size = version * 4 + 17
  const modules = Array.from({ length: size }, () => new Uint8Array(size))
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size))
  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    modules[r][c] = dark ? 1 : 0
    isFunc[r][c] = 1
  }
  const drawFinder = (cr, cc) => {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc))
        setFunc(cr + dr, cc + dc, dist !== 2 && dist !== 4)
      }
    }
  }
  drawFinder(3, 3)
  drawFinder(3, size - 4)
  drawFinder(size - 4, 3)
  for (let i = 0; i < size; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0)
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0)
  }
  const centers = ALIGNMENT_CENTERS[version]
  for (const r of centers) {
    for (const c of centers) {
      if (isFunc[r][c]) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setFunc(r + dr, c + dc, dist !== 1)
        }
      }
    }
  }
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false)
    if (!isFunc[i][8]) setFunc(i, 8, false)
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false)
    setFunc(i, 8, false)
  }
  setFunc(size - 8, 8, true)
  if (version >= 7) {
    let rem = version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }
  const codewords = interleaveBlocks(encodeDataCodewords(bytes, version), version)
  let bitIdx = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    const upward = ((right + 1) & 2) === 0
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert
      for (let j = 0; j < 2; j++) {
        const c = right - j
        if (isFunc[r][c]) continue
        let dark = false
        if (bitIdx < codewords.length * 8) {
          dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1
        }
        modules[r][c] = dark ? 1 : 0
        bitIdx++
      }
    }
  }
  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ]
  const applyMask = (m) => {
    const fn = maskFns[m]
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && fn(r, c)) modules[r][c] ^= 1
      }
    }
  }
  const drawFormat = (m) => {
    const data = (0b00 << 3) | m
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i++) modules[i][8] = (bits >>> i) & 1
    modules[7][8] = (bits >>> 6) & 1
    modules[8][8] = (bits >>> 7) & 1
    modules[8][7] = (bits >>> 8) & 1
    for (let i = 9; i < 15; i++) modules[8][14 - i] = (bits >>> i) & 1
    for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = (bits >>> i) & 1
    for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = (bits >>> i) & 1
    modules[size - 8][8] = 1
  }
  const penalty = () => {
    let score = 0
    for (let r = 0; r < size; r++) {
      let runC = modules[r][0], runL = 1
      for (let c = 1; c < size; c++) {
        if (modules[r][c] === runC) {
          runL++
          if (runL === 5) score += 3
          else if (runL > 5) score += 1
        } else {
          runC = modules[r][c]
          runL = 1
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let runC = modules[0][c], runL = 1
      for (let r = 1; r < size; r++) {
        if (modules[r][c] === runC) {
          runL++
          if (runL === 5) score += 3
          else if (runL > 5) score += 1
        } else {
          runC = modules[r][c]
          runL = 1
        }
      }
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = modules[r][c]
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) score += 3
      }
    }
    return score
  }
  let bestMask = 0, bestScore = Infinity
  for (let m = 0; m < 8; m++) {
    applyMask(m)
    drawFormat(m)
    const s = penalty()
    if (s < bestScore) { bestScore = s; bestMask = m }
    applyMask(m)
  }
  applyMask(bestMask)
  drawFormat(bestMask)
  return { size, modules }
}

function buildQrPath(text, quietZone = 0) {
  const { size, modules } = createQrMatrix(text)
  const parts = []
  for (let r = 0; r < size; r++) {
    let c = 0
    while (c < size) {
      if (!modules[r][c]) { c++; continue }
      const start = c
      while (c < size && modules[r][c]) c++
      parts.push(`M${start + quietZone} ${r + quietZone}h${c - start}v1h-${c - start}z`)
    }
  }
  return { viewBoxSize: size + quietZone * 2, d: parts.join('') }
}

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

// ---------------------------------------------------------------------------
// Asset compositors
// ---------------------------------------------------------------------------

/**
 * Composite a realistic matte white QR sticker onto a 1080x1920 bin photo.
 */
async function renderBinWithLabel(binPhotoPath, outPath, { code, title, locationTag, labelRect }) {
  const { x, y, w, h } = labelRect
  const qrData = buildQrPath(`https://bindex.formable.app/?code=${encodeURIComponent(code)}`, 0)
  const scale = h / 218
  const qrSize = Math.round(158 * scale)
  const qrX = Math.round(x + 30 * scale)
  const qrY = Math.round(y + (h - qrSize) / 2)
  const textX = Math.round(qrX + qrSize + 30 * scale)
  const codeFontSize = Math.round(28 * scale)
  const titleFontSize = Math.round(40 * scale)
  const locFontSize = Math.round(28 * scale)

  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <filter id="stickerShadow" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0a101a" flood-opacity="0.22"/>
      </filter>
      <linearGradient id="stickerShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ebebeb"/>
        <stop offset="100%" stop-color="#dfdfdf"/>
      </linearGradient>
    </defs>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#stickerShade)" filter="url(#stickerShadow)"/>
    <svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}" shape-rendering="crispEdges">
      <path d="${qrData.d}" fill="#0a0a0a"/>
    </svg>
    <text x="${textX}" y="${Math.round(y + 66 * scale)}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${codeFontSize}" font-weight="400" fill="#2c2c2c">${escapeXml(code)}</text>
    <text x="${textX}" y="${Math.round(y + 121 * scale)}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${titleFontSize}" font-weight="400" fill="#101010">${escapeXml(title)}</text>
    <text x="${textX}" y="${Math.round(y + 172 * scale)}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${locFontSize}" font-weight="400" fill="#2c2c2c">${escapeXml(locationTag)}</text>
  </svg>`

  await sharp(binPhotoPath)
    .resize(W, H, { fit: 'cover', position: 'center' })
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Render Shot 0 ("Which bin has / the tree lights?") over the variant open-bin photo (pic0.png).
 */
async function renderShot0(openBinPhotoPath, outPath) {
  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="bottomDark0" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#06080a" stop-opacity="0"/>
        <stop offset="38%" stop-color="#06080a" stop-opacity="0.58"/>
        <stop offset="100%" stop-color="#06080a" stop-opacity="0.92"/>
      </linearGradient>
    </defs>
    <rect x="0" y="960" width="${W}" height="960" fill="url(#bottomDark0)"/>
    <text x="78" y="1242" font-family="Georgia, Times New Roman, serif" font-size="84" font-weight="400" fill="#ffffff">Which bin has</text>
    <text x="78" y="1338" font-family="Georgia, Times New Roman, serif" font-size="84" font-weight="400" fill="#ffe5ac">the tree lights?</text>
  </svg>`

  await sharp(openBinPhotoPath)
    .resize(W, H, { fit: 'cover', position: 'center' })
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Render Shot 5 ("There they are.") over the variant open-bin photo (pic0.png).
 */
async function renderShot5(openBinPhotoPath, outPath) {
  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="bottomDark5" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#06080a" stop-opacity="0"/>
        <stop offset="38%" stop-color="#06080a" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#06080a" stop-opacity="0.90"/>
      </linearGradient>
    </defs>
    <rect x="0" y="960" width="${W}" height="960" fill="url(#bottomDark5)"/>
    <text x="78" y="1242" font-family="Georgia, Times New Roman, serif" font-size="84" font-weight="400" fill="#ffffff">There they are.</text>
  </svg>`

  await sharp(openBinPhotoPath)
    .resize(W, H, { fit: 'cover', position: 'center' })
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Update the location, item names, (and optional bin code) on the dark app UI shots (1-shot / 4-shot).
 */
async function renderAppShot(baseShotPath, outPath, { code, locationTag, items }) {
  const item0 = items && items[0] ? items[0] : null
  const item1 = items && items[1] ? items[1] : null
  const patchSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <!-- Replace location text cleanly on #131716 background -->
    <rect x="65" y="810" width="760" height="54" fill="#131716"/>
    <text x="78" y="847" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="33" font-weight="400" fill="#9fb0a8">${escapeXml(locationTag)}</text>
    ${item0 ? `
    <rect x="65" y="1004" width="640" height="54" fill="#131716"/>
    <text x="78" y="1042" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="34" font-weight="400" fill="#e8eeeb">${escapeXml(item0)}</text>` : ''}
    ${item1 ? `
    <rect x="65" y="1120" width="640" height="54" fill="#131716"/>
    <text x="78" y="1158" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="34" font-weight="400" fill="#e8eeeb">${escapeXml(item1)}</text>` : ''}
    ${code !== 'BX-7T2P' ? `
    <rect x="65" y="608" width="320" height="44" fill="#131716"/>
    <text x="78" y="642" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="33" font-weight="400" fill="#9fb0a8">${escapeXml(code)}</text>` : ''}
  </svg>`

  await sharp(baseShotPath)
    .composite([{ input: Buffer.from(patchSvg), top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Render Shot 2 ("Print the QR label. Stick it on the bin.") over the variant bin.png.
 */
async function renderShot2(binWithLabelPath, outPath) {
  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="topDark" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0a0c0a" stop-opacity="0.88"/>
        <stop offset="48%" stop-color="#0a0c0a" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="#0a0c0a" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${W}" height="860" fill="url(#topDark)"/>
    <text x="80" y="288" font-family="Georgia, Times New Roman, serif" font-size="84" font-weight="400" fill="#ffffff">Print the QR label.</text>
    <text x="80" y="384" font-family="Georgia, Times New Roman, serif" font-size="84" font-weight="400" fill="#ffe5ac">Stick it on the bin.</text>
  </svg>`

  await sharp(binWithLabelPath)
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Render Shot 3 static still ("Next December, scan the label.") with the variant bin inside the viewfinder.
 */
async function renderShot3Still(binWithLabelPath, outPath, labelRect) {
  const vfSize = 978
  const vfX = 51
  const vfY = 642

  // Crop a square region from binWithLabelPath centered on the QR label
  const cropSize = 760
  const labelCx = labelRect.x + labelRect.w / 2
  const labelCy = labelRect.y + labelRect.h / 2
  const cropLeft = Math.max(0, Math.min(W - cropSize, Math.round(labelCx - cropSize / 2)))
  const cropTop = Math.max(0, Math.min(H - cropSize, Math.round(labelCy - cropSize / 2)))

  const viewfinderBuf = await sharp(binWithLabelPath)
    .extract({ left: cropLeft, top: cropTop, width: cropSize, height: cropSize })
    .resize(vfSize, vfSize)
    .png()
    .toBuffer()

  const scanFrameSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect x="219" y="902" width="640" height="454" rx="44" ry="44" fill="none" stroke="#ffffff" stroke-width="8"/>
  </svg>`

  await sharp(path.join(QR_DIR, '3-shot.png'))
    .composite([
      { input: viewfinderBuf, left: vfX, top: vfY },
      { input: Buffer.from(scanFrameSvg), left: 0, top: 0 },
    ])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Render Shot 3 foreground mask (header + dark surround + white scan box, transparent inside viewfinder)
 * so ffmpeg can smoothly pan/zoom the variant bin.png behind the viewfinder!
 */
async function renderShot3OverlayMask(outPath) {
  const vfX = 51
  const vfY = 642
  const vfW = 978
  const vfH = 978

  // Cut a transparent hole in marketing/qr/3-shot.png at the viewfinder rectangle
  const baseRaw = await sharp(path.join(QR_DIR, '3-shot.png'))
    .ensureAlpha()
    .raw()
    .toBuffer()

  for (let y = vfY; y < vfY + vfH; y++) {
    for (let x = vfX; x < vfX + vfW; x++) {
      baseRaw[(y * W + x) * 4 + 3] = 0
    }
  }

  const scanFrameSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect x="219" y="902" width="640" height="454" rx="44" ry="44" fill="none" stroke="#ffffff" stroke-width="8"/>
  </svg>`

  await sharp(baseRaw, { raw: { width: W, height: H, channels: 4 } })
    .composite([{ input: Buffer.from(scanFrameSvg), left: 0, top: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

/**
 * Render Shot 6 ("Bindex / Less searching. / More Christmas. / bindex.formable.app") over darkened bin.png.
 */
async function renderShot6(binWithLabelPath, outPath) {
  const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="finaleShade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0d1710" stop-opacity="0.90"/>
        <stop offset="55%" stop-color="#0d1710" stop-opacity="0.68"/>
        <stop offset="100%" stop-color="#0d1710" stop-opacity="0.72"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#finaleShade)"/>
    <text x="92" y="558" font-family="Georgia, Times New Roman, serif" font-size="146" font-weight="400" fill="#ffffff">Bindex</text>
    <text x="92" y="722" font-family="Georgia, Times New Roman, serif" font-size="86" font-weight="400" fill="#ffffff">Less searching.</text>
    <text x="92" y="818" font-family="Georgia, Times New Roman, serif" font-size="86" font-weight="400" fill="#ffe5ac">More Christmas.</text>
    <text x="92" y="1342" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="56" font-weight="400" fill="#ffffff">bindex.formable.app</text>
  </svg>`

  await sharp(binWithLabelPath)
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .png({ compressionLevel: 6 })
    .toFile(outPath)
}

async function ensureAudioTrack(audioOverride) {
  if (audioOverride === 'original') {
    return { audioPath: ORIGINAL_VIDEO, copyAudio: true }
  }
  if (audioOverride) {
    const resolved = path.resolve(audioOverride)
    await fs.access(resolved)
    return { audioPath: resolved, copyAudio: false }
  }
  try {
    await fs.access(DEFAULT_AUDIO)
  } catch {
    console.log(`Generating upbeat Christmas bell soundtrack at ${path.relative(ROOT, DEFAULT_AUDIO)}...`)
    await execFileAsync('python3', [AUDIO_GENERATOR, '--out', DEFAULT_AUDIO])
  }
  return { audioPath: DEFAULT_AUDIO, copyAudio: false }
}

// ---------------------------------------------------------------------------
// Video assembly with ffmpeg (exact 24s timing: 3, 4, 3, 3, 4, 3, 4)
// ---------------------------------------------------------------------------
async function renderVideo(variantDir, outVideoPath, labelRect, { audioPath, copyAudio }) {
  const s0 = path.join(variantDir, '0-shot.png')
  const s1 = path.join(variantDir, '1-shot.png')
  const s2 = path.join(variantDir, '2-shot.png')
  const binPng = path.join(variantDir, 'bin.png')
  const s3Mask = path.join(variantDir, '3-shot-mask.png')
  const s4 = path.join(variantDir, '4-shot.png')
  const s5 = path.join(variantDir, '5-shot.png')
  const s6 = path.join(variantDir, '6-shot.png')

  // Compute smooth pan inside Shot 3 viewfinder (978x978 at x=51, y=642)
  // Start slightly shifted so QR enters from lower-left and locks onto center of scan frame
  const vfW = 978
  const vfH = 978
  const vfX = 51
  const vfY = 642
  const zoomScale = 1.48
  const scaledW = Math.round(W * zoomScale) // 1598
  const scaledH = Math.round(H * zoomScale) // 2842
  const qrCenterX = (labelRect.x + labelRect.w * 0.28) * zoomScale
  const qrCenterY = (labelRect.y + labelRect.h * 0.50) * zoomScale
  // Target crop origin so QR sits nicely inside the white scan box
  const targetX = Math.max(0, Math.min(scaledW - vfW, Math.round(qrCenterX - vfW * 0.42)))
  const targetY = Math.max(0, Math.min(scaledH - vfH, Math.round(qrCenterY - vfH * 0.49)))
  // Start slightly higher & right (bin appears lower-left, then camera moves down-left onto QR)
  const startX = Math.max(0, Math.min(scaledW - vfW, targetX + 120))
  const startY = Math.max(0, Math.min(scaledH - vfH, targetY - 140))

  // Ease-out cubic over first 1.6s of the 3.0s scan shot, then hold steady on QR
  const pExpr = `min(1\\,t/1.6)`
  const easeExpr = `(1-pow(1-${pExpr}\\,3))`
  const cropXExpr = `${startX}+(${targetX - startX})*${easeExpr}`
  const cropYExpr = `${startY}+(${targetY - startY})*${easeExpr}`

  const filterComplex = [
    // Shot 0 (3s): gentle zoom-in
    `[0:v]scale=2160:3840,zoompan=z='1+0.045*on/90':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=90:s=${W}x${H}:fps=${FPS},setsar=1[v0]`,
    // Shot 1 (4s): subtle zoom-in on app UI
    `[1:v]scale=2160:3840,zoompan=z='1+0.025*on/120':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=120:s=${W}x${H}:fps=${FPS},setsar=1[v1]`,
    // Shot 2 (3s): gentle zoom-in on bin + QR label
    `[2:v]scale=2160:3840,zoompan=z='1+0.045*on/90':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=90:s=${W}x${H}:fps=${FPS},setsar=1[v2]`,
    // Shot 3 (3s): animated scan viewfinder panning onto QR label
    `[3:v]scale=${scaledW}:${scaledH},crop=${vfW}:${vfH}:x='${cropXExpr}':y='${cropYExpr}',pad=${W}:${H}:${vfX}:${vfY}:#131716[v3bg]`,
    `[v3bg][4:v]overlay=0:0:shortest=1,setsar=1,trim=duration=3,setpts=PTS-STARTPTS[v3]`,
    // Shot 4 (4s): subtle zoom-in on app items view
    `[5:v]scale=2160:3840,zoompan=z='1+0.025*on/120':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=120:s=${W}x${H}:fps=${FPS},setsar=1[v4]`,
    // Shot 5 (3s): gentle zoom-in on open bin ("There they are.")
    `[6:v]scale=2160:3840,zoompan=z='1+0.045*on/90':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=90:s=${W}x${H}:fps=${FPS},setsar=1[v5]`,
    // Shot 6 (4s): gentle zoom-in on finale CTA
    `[7:v]scale=2160:3840,zoompan=z='1+0.035*on/120':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=120:s=${W}x${H}:fps=${FPS},setsar=1[v6]`,
    // Concatenate all 7 shots (24.0s total)
    `[v0][v1][v2][v3][v4][v5][v6]concat=n=7:v=1:a=0,format=yuv420p[vout]`,
  ].join(';')

  const args = [
    '-y',
    '-i', s0,
    '-i', s1,
    '-i', s2,
    '-framerate', String(FPS), '-loop', '1', '-t', '3', '-i', binPng,
    '-framerate', String(FPS), '-loop', '1', '-t', '3', '-i', s3Mask,
    '-i', s4,
    '-i', s5,
    '-i', s6,
    '-i', audioPath,
    '-filter_complex', filterComplex,
    '-map', '[vout]',
    '-map', '8:a:0',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    ...(copyAudio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']),
    '-movflags', '+faststart',
    '-shortest',
    outVideoPath,
  ]

  await execFileAsync('ffmpeg', args, { maxBuffer: 10 * 1024 * 1024 })
}

// ---------------------------------------------------------------------------
// CLI & Main
// ---------------------------------------------------------------------------
function getArg(name) {
  const prefix = `--${name}=`
  const hit = process.argv.find((a) => a.startsWith(prefix))
  return hit ? hit.slice(prefix.length) : null
}

async function buildVariant(locationKey, overrides = {}) {
  const preset = VARIANTS[locationKey]
  if (!preset) {
    throw new Error(`Unknown location "${locationKey}". Supported: ${Object.keys(VARIANTS).join(', ')}`)
  }

  const room = overrides.room || preset.room
  const spot = overrides.spot || preset.spot
  const code = overrides.code || preset.code
  const title = overrides.title || preset.title
  const openBinPhoto = overrides.openBinImage ? path.resolve(overrides.openBinImage) : preset.openBinPhoto
  const binPhoto = overrides.binImage ? path.resolve(overrides.binImage) : preset.binPhoto
  const items = preset.items
  const labelRect = preset.labelRect
  const locationTag = `${room} · ${spot}`

  const variantDir = path.join(VARIANTS_DIR, locationKey)
  await fs.mkdir(variantDir, { recursive: true })

  // Verify source bin photos exist
  await fs.access(openBinPhoto)
  await fs.access(binPhoto)

  const binOut = path.join(variantDir, 'bin.png')
  console.log(`[${locationKey}] Compositing QR label ("${code} / ${title} / ${locationTag}") onto ${path.relative(ROOT, binPhoto)}...`)
  await renderBinWithLabel(binPhoto, binOut, { code, title, locationTag, labelRect })

  // Render variant open-bin shots (0-shot and 5-shot) with distinct lights & ornaments
  await renderShot0(openBinPhoto, path.join(variantDir, '0-shot.png'))
  await renderShot5(openBinPhoto, path.join(variantDir, '5-shot.png'))

  // Render updated app UI shots (1-shot and 4-shot) with new location & matching item descriptions
  await renderAppShot(path.join(QR_DIR, '1-shot.png'), path.join(variantDir, '1-shot.png'), { code, locationTag, items })
  await renderAppShot(path.join(QR_DIR, '4-shot.png'), path.join(variantDir, '4-shot.png'), { code, locationTag, items })

  // Render updated bin-based shots (2-shot, 3-shot + mask, 6-shot)
  await renderShot2(binOut, path.join(variantDir, '2-shot.png'))
  await renderShot3Still(binOut, path.join(variantDir, '3-shot.png'), labelRect)
  await renderShot3OverlayMask(path.join(variantDir, '3-shot-mask.png'))
  await renderShot6(binOut, path.join(variantDir, '6-shot.png'))

  console.log(`[${locationKey}] Wrote bin.png and 0-shot.png..6-shot.png to ${path.relative(ROOT, variantDir)}`)

  if (!overrides.shotsOnly) {
    const audioSpec = await ensureAudioTrack(overrides.audio)
    const outVideo = overrides.out ? path.resolve(overrides.out) : preset.outVideo
    console.log(`[${locationKey}] Rendering 24s MP4 to ${path.relative(ROOT, outVideo)} (audio: ${path.relative(ROOT, audioSpec.audioPath)})...`)
    await renderVideo(variantDir, outVideo, labelRect, audioSpec)
    console.log(`[${locationKey}] Done: ${outVideo}`)
  }
}

async function main() {
  const allMode = process.argv.includes('--all')
  const shotsOnly = process.argv.includes('--shots-only')
  const overrides = {
    room: getArg('room'),
    spot: getArg('spot'),
    code: getArg('code'),
    title: getArg('title'),
    openBinImage: getArg('open-bin-image'),
    binImage: getArg('bin-image'),
    audio: getArg('audio'),
    out: getArg('out'),
    shotsOnly,
  }

  if (allMode) {
    for (const key of ['basement', 'garage']) {
      await buildVariant(key, { shotsOnly, audio: overrides.audio })
    }
    return
  }

  const locationKey = (getArg('location') || 'basement').toLowerCase()
  await buildVariant(locationKey, overrides)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
