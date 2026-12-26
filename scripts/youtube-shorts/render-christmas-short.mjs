#!/usr/bin/env node
/**
 * Renders the 28-second (1080x1920, 30fps) Lifestyle & Home-Oriented
 * YouTube Shorts marketing video for Bindex (https://bindex.formable.app)
 * — Putting Away Christmas Decorations.
 *
 * Usage:
 *   node scripts/youtube-shorts/render-christmas-short.mjs --preview --location=garage
 *   node scripts/youtube-shorts/render-christmas-short.mjs --location=basement
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const locationArg = process.argv.find((arg) => arg.startsWith('--location='))?.split('=')[1] ?? 'attic'
const LOCATION_VARIANTS = {
  attic: { room: 'Attic', spot: 'West shelf', tag: 'Attic · West shelf', roomFill: '#f4eddd', shelf: '#b78a5c' },
  garage: { room: 'Garage', spot: 'North rack', tag: 'Garage · North rack', roomFill: '#d9e0dc', shelf: '#737c78' },
  basement: { room: 'Basement', spot: 'Utility shelf', tag: 'Basement · Utility shelf', roomFill: '#d8d7d1', shelf: '#77736b' },
}
if (!LOCATION_VARIANTS[locationArg]) throw new Error(`Unknown --location=${locationArg}; choose attic, garage, or basement`)
const LOCATION = LOCATION_VARIANTS[locationArg]
const FRAMES_DIR = path.join(ROOT, 'marketing', '.tmp', locationArg, 'frames')
const PREVIEW_DIR = path.join(ROOT, 'marketing', '.tmp', locationArg, 'previews')
const THUMB_PATH = path.join(ROOT, 'marketing', `bindex-christmas-shorts-${locationArg}-thumb.png`)

const W = 1080
const H = 1920
const FPS = 30
const DURATION = 28.0
const TOTAL_FRAMES = Math.round(DURATION * FPS) // 840 frames

// ---------------------------------------------------------------------------
// Pure JS ISO/IEC 18004 QR Code encoder (matching src/lib/bindex/qr.ts, EC-M)
// ---------------------------------------------------------------------------
const CODEWORDS_COUNT = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655]
const EC_BLOCKS_M = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10]
const EC_CODEWORDS_M = [10, 16, 26, 36, 48, 64, 72, 88, 110, 130, 150, 176, 198, 216, 240]
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}
const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]])
function polyMul(p1, p2) {
  const res = new Uint8Array(p1.length + p2.length - 1)
  for (let i = 0; i < p1.length; i++) {
    for (let j = 0; j < p2.length; j++) res[i + j] ^= gfMul(p1[i], p2[j])
  }
  return res
}
function rsEncode(data, ecLen) {
  let gen = new Uint8Array([1])
  for (let i = 0; i < ecLen; i++) gen = polyMul(gen, new Uint8Array([1, GF_EXP[i]]))
  const buf = new Uint8Array(data.length + ecLen)
  buf.set(data)
  for (let i = 0; i < data.length; i++) {
    const c = buf[i]
    if (c !== 0) for (let j = 0; j < gen.length; j++) buf[i + j] ^= gfMul(gen[j], c)
  }
  return buf.subarray(data.length)
}
const bchDigit = (v) => {
  let d = 0
  let n = v >>> 0
  while (n) {
    d++
    n >>>= 1
  }
  return d
}
function formatBitsM(mask) {
  const G15 = 0b10100110111
  let d = mask << 10
  while (bchDigit(d) - bchDigit(G15) >= 0) d ^= G15 << (bchDigit(d) - bchDigit(G15))
  return ((mask << 10) | d) ^ 0b101010000010010
}
function qrMask(m, r, c) {
  switch (m) {
    case 0: return (r + c) % 2 === 0
    case 1: return r % 2 === 0
    case 2: return c % 3 === 0
    case 3: return (r + c) % 3 === 0
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    default: return (((r * c) % 3) + ((r + c) % 2)) % 2 === 0
  }
}
function alignmentCoords(version) {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const size = version * 4 + 17
  const step = Math.ceil((size - 13) / (2 * count - 2)) * 2
  const pos = [size - 7]
  for (let i = 1; i < count - 1; i++) pos[i] = pos[i - 1] - step
  pos.push(6)
  pos.reverse()
  const out = []
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) continue
      out.push([pos[i], pos[j]])
    }
  }
  return out
}
function buildQrPath(text, margin = 2) {
  const bytes = new TextEncoder().encode(text)
  let version = 0
  for (let v = 1; v <= 15; v++) {
    const capBits = (CODEWORDS_COUNT[v] - EC_CODEWORDS_M[v - 1]) * 8
    const hdr = 4 + (v < 10 ? 8 : 16)
    if (hdr + bytes.length * 8 <= capBits) {
      version = v
      break
    }
  }
  const totalCw = CODEWORDS_COUNT[version]
  const ecTotal = EC_CODEWORDS_M[version - 1]
  const dataCwCount = totalCw - ecTotal
  const bits = []
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }
  push(0b0100, 4)
  push(bytes.length, version < 10 ? 8 : 16)
  for (const b of bytes) push(b, 8)
  const term = Math.min(4, dataCwCount * 8 - bits.length)
  for (let i = 0; i < term; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)
  const dataBytes = new Uint8Array(dataCwCount)
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]
    dataBytes[i] = b
  }
  for (let i = bits.length / 8, p = 0; i < dataCwCount; i++, p++) dataBytes[i] = p % 2 === 0 ? 0xec : 0x11

  const blocks = EC_BLOCKS_M[version - 1]
  const g2 = totalCw % blocks
  const g1 = blocks - g2
  const s1 = Math.floor(dataCwCount / blocks)
  const s2 = s1 + 1
  const ecSize = Math.floor(totalCw / blocks) - s1
  const dcs = []
  const ecs = []
  let off = 0
  for (let b = 0; b < blocks; b++) {
    const sz = b < g1 ? s1 : s2
    const chunk = dataBytes.subarray(off, off + sz)
    dcs.push(chunk)
    ecs.push(rsEncode(chunk, ecSize))
    off += sz
  }
  const cws = new Uint8Array(totalCw)
  let ci = 0
  const maxD = g2 > 0 ? s2 : s1
  for (let i = 0; i < maxD; i++) for (let b = 0; b < blocks; b++) if (i < dcs[b].length) cws[ci++] = dcs[b][i]
  for (let i = 0; i < ecSize; i++) for (let b = 0; b < blocks; b++) cws[ci++] = ecs[b][i]

  const size = version * 4 + 17
  const data = new Uint8Array(size * size)
  const res = new Uint8Array(size * size)
  const set = (r, c, dark, lock = false) => {
    data[r * size + c] = dark ? 1 : 0
    if (lock) res[r * size + c] = 1
  }
  for (const [fr, fc] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    for (let r = -1; r <= 7; r++) {
      if (fr + r < 0 || fr + r >= size) continue
      for (let c = -1; c <= 7; c++) {
        if (fc + c < 0 || fc + c >= size) continue
        const dk =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        set(fr + r, fc + c, dk, true)
      }
    }
  }
  for (let r = 8; r < size - 8; r++) {
    set(r, 6, r % 2 === 0, true)
    set(6, r, r % 2 === 0, true)
  }
  for (const [ar, ac] of alignmentCoords(version)) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        set(ar + r, ac + c, r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0), true)
      }
    }
  }
  const applyFmt = (mask) => {
    const fb = formatBitsM(mask)
    for (let i = 0; i < 15; i++) {
      const dk = ((fb >> i) & 1) === 1
      if (i < 6) set(i, 8, dk, true)
      else if (i < 8) set(i + 1, 8, dk, true)
      else set(size - 15 + i, 8, dk, true)
      if (i < 8) set(8, size - i - 1, dk, true)
      else if (i < 9) set(8, 15 - i, dk, true)
      else set(8, 15 - i - 1, dk, true)
    }
    set(size - 8, 8, true, true)
  }
  applyFmt(0)

  let dir = -1
  let row = size - 1
  let bitIdx = 7
  let byteIdx = 0
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--
    while (true) {
      for (let c = 0; c < 2; c++) {
        if (!res[row * size + (col - c)]) {
          const dk = byteIdx < cws.length ? ((cws[byteIdx] >>> bitIdx) & 1) === 1 : false
          set(row, col - c, dk)
          bitIdx--
          if (bitIdx < 0) {
            byteIdx++
            bitIdx = 7
          }
        }
      }
      row += dir
      if (row < 0 || row >= size) {
        row -= dir
        dir = -dir
        break
      }
    }
  }
  const chosenMask = 2
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!res[r * size + c] && qrMask(chosenMask, r, c)) data[r * size + c] ^= 1
    }
  }
  applyFmt(chosenMask)

  const parts = []
  for (let r = 0; r < size; r++) {
    let c = 0
    while (c < size) {
      if (data[r * size + c]) {
        const s = c
        while (c < size && data[r * size + c]) c++
        parts.push(`M${s + margin} ${r + margin}h${c - s}v1h-${c - s}z`)
      } else c++
    }
  }
  return { viewBoxSize: size + margin * 2, path: parts.join('') }
}

const QR_BIN = buildQrPath('https://bindex.formable.app/?code=BX-7T2P', 2)
const QR_LIGHTS = buildQrPath('https://bindex.formable.app/?code=BX-8M4K', 2)
const QR_WREATHS = buildQrPath('https://bindex.formable.app/?code=BX-3P9R', 2)
const QR_SITE = buildQrPath('https://bindex.formable.app', 2)

// ---------------------------------------------------------------------------
// Animation helpers
// ---------------------------------------------------------------------------
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a, b, t) => a + (b - a) * t
const prog = (t, start, dur) => clamp01((t - start) / dur)
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3)
const easeInOutCubic = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
const easeOutBack = (x) => {
  const t = clamp01(x)
  const c1 = 1.65
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}
const easeOutQuint = (x) => 1 - Math.pow(1 - clamp01(x), 5)
const f = (n) => Number(n.toFixed(2))

// ---------------------------------------------------------------------------
// Warm Home & Lifestyle Palette (from src/app/(bindex)/bindex.css + cozy home tones)
// ---------------------------------------------------------------------------
const C = {
  linen: '#faf7e9',        // Warm cream wall / paper
  ivory: '#fffef8',        // Soft warm white
  oat: '#efe7d2',          // Warm oat / cardboard / basket
  sand: '#e2d6bc',         // Textured kraft / rug
  oakLight: '#d8b48a',     // Honey oak wood shelf / floor
  oak: '#b98b5b',          // Warm wood grain
  oakDark: '#8a623c',      // Deep wood edge
  forest: '#173f30',       // Signature Bindex pine ink
  forestSoft: '#245845',   // Soft botanical pine
  sage: '#e3edd9',         // Warm sage tile
  sprout: '#cce891',       // Fresh sprout highlight
  muted: '#4e6659',        // Cozy sage-gray text
  rule: '#d8d3c4',         // Warm linen divider
  terra: '#bc512f',        // Cozy terracotta
  terraWarm: '#d66a48',    // Holiday terracotta
  berry: '#a93b33',        // Winter cranberry red
  gold: '#dca032',         // Warm brass / candlelight
  goldGlow: '#fbe39b',     // Cozy fairy light glow
  creamBin: '#f5efe0',     // Cream canvas / storage tote
  sageBin: '#dce7d3',      // Sage storage tote
}

// ---------------------------------------------------------------------------
// Warm Tactile Home Illustrations
// ---------------------------------------------------------------------------
function bindexMarkSvg(x, y, size, bgFill = C.forest, strokeFill = '#fffef8', rxRatio = 0.25) {
  const scale = size / 32
  const rx = size * rxRatio
  return `
  <g transform="translate(${f(x)},${f(y)})">
    <rect width="${f(size)}" height="${f(size)}" rx="${f(rx)}" fill="${bgFill}"/>
    <g transform="scale(${f(scale)}) translate(4,4)" fill="none" stroke="${strokeFill}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z"/>
      <path d="m7 16.5-4.74-2.85"/><path d="m7 16.5 5-3"/><path d="M7 16.5v5.17"/>
      <path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z"/>
      <path d="m17 16.5-5-3"/><path d="m17 16.5 4.74-2.85"/><path d="M17 16.5v5.17"/>
      <path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z"/>
      <path d="M12 8 7.26 5.15"/><path d="m12 8 4.74-2.85"/><path d="M12 13.5V8"/>
    </g>
  </g>`
}

function qrSvg(qr, x, y, size, darkColor = C.forest, lightColor = C.ivory) {
  const s = size / qr.viewBoxSize
  return `
  <g transform="translate(${f(x)},${f(y)})">
    <rect width="${f(size)}" height="${f(size)}" rx="8" fill="${lightColor}"/>
    <g transform="scale(${f(s)})">
      <path d="${qr.path}" fill="${darkColor}"/>
    </g>
  </g>`
}

function topHomeHeader(y = 84) {
  return `
  <g transform="translate(76, ${y})">
    ${bindexMarkSvg(0, 0, 44, C.forest, C.ivory)}
    <text x="58" y="34" font-family="Georgia, serif" font-size="35" font-weight="700" letter-spacing="-1" fill="${C.forest}">Bindex</text>
    <text x="928" y="31" text-anchor="end" font-family="Georgia, serif" font-style="italic" font-size="23" fill="${C.muted}">bindex.formable.app</text>
  </g>`
}

function editorialBadge(text, y = 180, bg = C.sage, fg = C.forest) {
  return `
  <g transform="translate(540, ${y})">
    <rect x="-175" y="-24" width="350" height="48" rx="24" fill="${bg}"/>
    <text x="0" y="8" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="700" letter-spacing="1.2" fill="${fg}">${text}</text>
  </g>`
}

function warmHomeRoomBackdrop(t, { winterWindow = true, floorY = 1410, sunWarmth = 0.35 } = {}) {
  let windowSvg = ''
  if (winterWindow) {
    // Cozy paned cottage window with soft winter sky & gentle falling snow outside
    let snow = ''
    for (let i = 0; i < 10; i++) {
      const sx = 640 + ((i * 37) % 330) + Math.sin(t * 1.3 + i) * 10
      const sy = 560 + ((i * 53 + t * 28) % 390)
      snow += `<circle cx="${f(sx)}" cy="${f(sy)}" r="${2.5 + (i % 3)}" fill="#ffffff" opacity="0.7"/>`
    }
    windowSvg = `
    <g opacity="0.58">
      <!-- Window winter sky -->
      <rect x="615" y="535" width="380" height="470" rx="22" fill="#d9e5e1"/>
      <path d="M 615 880 Q 760 850, 995 895 L 995 1005 L 615 1005 Z" fill="#eef4f1"/>
      ${snow}
      <!-- Pine silhouettes outside -->
      <polygon points="700,885 660,960 740,960" fill="#9fb9ad"/>
      <polygon points="880,870 835,965 925,965" fill="#89a799"/>
      <!-- Warm cream window frame & muntins -->
      <rect x="615" y="535" width="380" height="470" rx="22" fill="none" stroke="${C.ivory}" stroke-width="18"/>
      <line x1="805" y1="535" x2="805" y2="1005" stroke="${C.ivory}" stroke-width="12"/>
      <line x1="615" y1="765" x2="995" y2="765" stroke="${C.ivory}" stroke-width="12"/>
      <!-- Window sill -->
      <rect x="595" y="998" width="420" height="22" rx="8" fill="${C.oakLight}"/>
    </g>`
  }

  return `
  <!-- Warm linen living-room wall -->
  <rect width="${W}" height="${H}" fill="url(#linenWall)"/>
  <!-- Subtle diagonal winter sunlight beam -->
  <polygon points="580,450 1080,620 1080,1520 160,1360" fill="url(#sunBeam)" opacity="${f(sunWarmth)}"/>
  ${windowSvg}
  <!-- Subtle wainscoting / baseboard -->
  <rect x="0" y="${floorY - 46}" width="${W}" height="46" fill="${C.ivory}"/>
  <line x1="0" y1="${floorY - 46}" x2="${W}" y2="${floorY - 46}" stroke="${C.rule}" stroke-width="3"/>
  <!-- Warm honey oak hardwood floor -->
  <rect x="0" y="${floorY}" width="${W}" height="${H - floorY}" fill="url(#oakFloor)"/>
  <line x1="0" y1="${floorY}" x2="${W}" y2="${floorY}" stroke="${C.oakDark}" stroke-width="3" opacity="0.35"/>
  <!-- Soft floor plank lines -->
  <line x1="0" y1="${floorY + 75}" x2="${W}" y2="${floorY + 75}" stroke="${C.oakDark}" stroke-width="2" opacity="0.16"/>
  <line x1="0" y1="${floorY + 165}" x2="${W}" y2="${floorY + 165}" stroke="${C.oakDark}" stroke-width="2" opacity="0.16"/>
  <line x1="0" y1="${floorY + 265}" x2="${W}" y2="${floorY + 265}" stroke="${C.oakDark}" stroke-width="2" opacity="0.16"/>
  <line x1="290" y1="${floorY}" x2="220" y2="${floorY + 75}" stroke="${C.oakDark}" stroke-width="2" opacity="0.15"/>
  <line x1="720" y1="${floorY + 75}" x2="660" y2="${floorY + 165}" stroke="${C.oakDark}" stroke-width="2" opacity="0.15"/>
  <line x1="420" y1="${floorY + 165}" x2="360" y2="${floorY + 265}" stroke="${C.oakDark}" stroke-width="2" opacity="0.15"/>
  <!-- Cozy woven rug -->
  <ellipse cx="540" cy="${floorY + 110}" rx="470" ry="90" fill="${C.oat}" stroke="${C.sand}" stroke-width="4"/>
  `
}

function warmPineGarland(t, yBase = 86) {
  // Festive pine bough garland with warm candlelight bulbs
  let needles = ''
  for (let x = 20; x <= 1060; x += 36) {
    const sag = Math.sin((x / 1080) * Math.PI) * 34
    const y = yBase + sag
    needles += `<ellipse cx="${x}" cy="${f(y)}" rx="24" ry="11" transform="rotate(${f(((x % 72) - 36) * 0.6)} ${x} ${f(y)})" fill="${x % 72 === 0 ? C.forest : C.forestSoft}" opacity="0.88"/>`
  }
  const lights = [120, 260, 400, 540, 680, 820, 960]
  let bulbs = ''
  lights.forEach((lx, i) => {
    const sag = Math.sin((lx / 1080) * Math.PI) * 34
    const ly = yBase + sag + 14
    const glow = 0.6 + 0.4 * Math.sin(t * 3.2 + i * 1.1)
    bulbs += `
      <circle cx="${lx}" cy="${f(ly)}" r="${f(26 + glow * 10)}" fill="url(#candleGlow)" opacity="${f(glow * 0.7)}"/>
      <circle cx="${lx}" cy="${f(ly)}" r="8" fill="${i % 3 === 0 ? C.terraWarm : C.goldGlow}"/>
    `
  })
  return `<g opacity="0.92">${needles}${bulbs}</g>`
}

function homeBinSvg(x, y, w, h, {
  bodyColor = C.creamBin,
  lidColor = C.forestSoft,
  borderColor = '#cfc6b0',
  handleColor = '#9b8d74',
  tagHtml = '',
  ribbon = false,
} = {}) {
  const lidH = Math.round(h * 0.21)
  return `
  <g transform="translate(${f(x)},${f(y)})">
    <!-- Ground contact shadow -->
    <ellipse cx="${f(w / 2)}" cy="${h + 6}" rx="${f(w * 0.44)}" ry="14" fill="#4f3c28" opacity="0.16"/>
    <!-- Home storage tote / canvas-linen bin -->
    <path d="M ${f(w * 0.035)} ${lidH} L ${f(w * 0.965)} ${lidH} L ${f(w * 0.93)} ${h - 14} Q ${f(w * 0.92)} ${h} ${f(w * 0.87)} ${h} L ${f(w * 0.13)} ${h} Q ${f(w * 0.08)} ${h} ${f(w * 0.07)} ${h - 14} Z"
          fill="${bodyColor}" stroke="${borderColor}" stroke-width="3"/>
    <!-- Woven seam / tactile detail -->
    <line x1="${f(w * 0.07)}" y1="${lidH + 22}" x2="${f(w * 0.93)}" y2="${lidH + 22}" stroke="${borderColor}" stroke-width="2" stroke-dasharray="6 6" opacity="0.7"/>
    <!-- Warm handles on sides -->
    <rect x="-8" y="${f(lidH * 0.42)}" width="20" height="${f(lidH * 0.72)}" rx="8" fill="${handleColor}"/>
    <rect x="${f(w - 12)}" y="${f(lidH * 0.42)}" width="20" height="${f(lidH * 0.72)}" rx="8" fill="${handleColor}"/>
    <!-- Snug fitting lid -->
    <rect x="0" y="0" width="${f(w)}" height="${lidH}" rx="16" fill="${lidColor}"/>
    <rect x="0" y="${f(lidH - 8)}" width="${f(w)}" height="8" rx="4" fill="#000000" opacity="0.12"/>
    ${ribbon ? `<rect x="${f(w * 0.46)}" y="0" width="${f(w * 0.08)}" height="${h}" fill="${C.terra}" opacity="0.22"/>` : ''}
    ${tagHtml}
  </g>`
}

function ornamentSvg(cx, cy, r, fill) {
  return `
  <g transform="translate(${f(cx)},${f(cy)})">
    <rect x="${f(-r * 0.22)}" y="${f(-r - r * 0.25)}" width="${f(r * 0.44)}" height="${f(r * 0.28)}" rx="4" fill="${C.gold}"/>
    <circle cx="0" cy="${f(-r - r * 0.30)}" r="${f(r * 0.16)}" fill="none" stroke="${C.gold}" stroke-width="3"/>
    <circle cx="0" cy="0" r="${f(r)}" fill="${fill}"/>
    <ellipse cx="${f(-r * 0.28)}" cy="${f(-r * 0.28)}" rx="${f(r * 0.25)}" ry="${f(r * 0.15)}" transform="rotate(-32 ${f(-r * 0.28)} ${f(-r * 0.28)})" fill="#ffffff" opacity="0.45"/>
  </g>`
}

function starSvg(cx, cy, outerR, fill = C.gold) {
  const pts = []
  const innerR = outerR * 0.44
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const r = i % 2 === 0 ? outerR : innerR
    pts.push(`${f(cx + Math.cos(a) * r)},${f(cy + Math.sin(a) * r)}`)
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`
}

function pineTreeSvg(cx, cy, scale = 1, fill = C.forestSoft) {
  return `
  <g transform="translate(${f(cx)},${f(cy)}) scale(${f(scale)})">
    <rect x="-7" y="24" width="14" height="16" rx="3" fill="${C.oakDark}"/>
    <polygon points="0,-42 -24,-8 24,-8" fill="${fill}"/>
    <polygon points="0,-24 -30,10 30,10" fill="${fill}"/>
    <polygon points="0,-6 -35,28 35,28" fill="${fill}"/>
    ${starSvg(0, -45, 9, C.gold)}
    <circle cx="-10" cy="2" r="3.5" fill="${C.terraWarm}"/>
    <circle cx="11" cy="14" r="3.5" fill="${C.goldGlow}"/>
    <circle cx="-6" cy="19" r="3.5" fill="#fffef8"/>
  </g>`
}

function cocoaMugSvg(cx, cy, t) {
  const steamOffset = Math.sin(t * 2.5) * 6
  return `
  <g transform="translate(${f(cx)},${f(cy)})">
    <ellipse cx="0" cy="48" rx="38" ry="8" fill="#4f3c28" opacity="0.16"/>
    <!-- Gentle steam curls -->
    <path d="M -10 -12 Q ${f(-18 + steamOffset)} -32, -8 -48" fill="none" stroke="${C.ivory}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>
    <path d="M 10 -16 Q ${f(18 - steamOffset)} -36, 8 -54" fill="none" stroke="${C.ivory}" stroke-width="4" stroke-linecap="round" opacity="0.6"/>
    <!-- Mug handle & body -->
    <path d="M 28 8 C 46 8, 46 34, 28 34" fill="none" stroke="${C.terra}" stroke-width="8" stroke-linecap="round"/>
    <rect x="-30" y="-4" width="60" height="52" rx="14" fill="${C.terra}"/>
    <ellipse cx="0" cy="-4" rx="28" ry="7" fill="#5e3a28"/>
    <ellipse cx="-6" cy="-5" rx="6" ry="3.5" fill="#fffef8"/>
    <ellipse cx="7" cy="-3" rx="5" ry="3" fill="#fffef8"/>
  </g>`
}

function warmPhoneShell(x, y, w, h, { screenBg = C.linen, content = '', clipId = 'phoneClip' } = {}) {
  const pad = 16
  const sw = w - pad * 2
  const sh = h - pad * 2
  return `
  <g transform="translate(${f(x)},${f(y)})">
    <defs>
      <clipPath id="${clipId}">
        <rect x="${pad}" y="${pad}" width="${sw}" height="${sh}" rx="46"/>
      </clipPath>
    </defs>
    <!-- Warm bronze/charcoal friendly phone frame -->
    <rect x="0" y="0" width="${w}" height="${h}" rx="60" fill="#2b2722" filter="url(#warmShadow)"/>
    <rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="56" fill="none" stroke="#5a5146" stroke-width="2.5"/>
    <rect x="${pad}" y="${pad}" width="${sw}" height="${sh}" rx="46" fill="${screenBg}"/>
    <g clip-path="url(#${clipId})">
      <g transform="translate(${pad},${pad})">
        ${content}
      </g>
    </g>
    <rect x="${f(w / 2 - 74)}" y="${pad + 16}" width="148" height="30" rx="15" fill="#1e1b18"/>
    <text x="${pad + 42}" y="${pad + 40}" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="700" fill="${C.forest}">9:41</text>
    <rect x="${w - pad - 68}" y="${pad + 23}" width="36" height="18" rx="4" fill="none" stroke="${C.forest}" stroke-width="2.2"/>
    <rect x="${w - pad - 64}" y="${pad + 27}" width="26" height="10" rx="2" fill="${C.forest}"/>
    <rect x="${f(w / 2 - 86)}" y="${h - pad - 18}" width="172" height="6" rx="3" fill="${C.forest}" opacity="0.22"/>
  </g>`
}

function woodenShelfUnit(x, y, w, shelfYs) {
  let shelves = `
    <!-- Left & Right vertical oak posts -->
    <rect x="${x}" y="${y}" width="26" height="${shelfYs[shelfYs.length - 1] - y + 40}" rx="6" fill="${C.oak}"/>
    <rect x="${x + w - 26}" y="${y}" width="26" height="${shelfYs[shelfYs.length - 1] - y + 40}" rx="6" fill="${C.oak}"/>
  `
  shelfYs.forEach((sy) => {
    shelves += `
      <rect x="${x - 10}" y="${sy}" width="${w + 20}" height="24" rx="6" fill="${C.oakLight}" stroke="${C.oakDark}" stroke-width="2" stroke-opacity="0.25"/>
      <rect x="${x - 10}" y="${sy + 18}" width="${w + 20}" height="6" rx="3" fill="${C.oakDark}" opacity="0.18"/>
    `
  })
  return shelves
}

// ---------------------------------------------------------------------------
// SCENE 1 (0.0s - 4.2s): COZY LIVING ROOM — "Putting away Christmas?"
// ---------------------------------------------------------------------------
function renderScene1(lt) {
  const h1p = easeOutCubic(prog(lt, 0.08, 0.55))
  const h2p = easeOutCubic(prog(lt, 0.45, 0.55))
  const b1p = easeOutBack(prog(lt, 0.25, 0.6))
  const b2p = easeOutBack(prog(lt, 0.52, 0.6))
  const b3p = easeOutBack(prog(lt, 0.80, 0.6))
  const note1 = easeOutBack(prog(lt, 1.35, 0.5))
  const note2 = easeOutBack(prog(lt, 1.95, 0.5))
  const sway = Math.sin(lt * 3.8) * 1.8

  return `
  ${warmHomeRoomBackdrop(lt, { winterWindow: true, floorY: 1350, sunWarmth: 0.42 })}
  ${warmPineGarland(lt, 54)}

  <!-- Cozy editorial header -->
  <g transform="translate(540, ${f(212 - (1 - h1p) * 24)})" opacity="${f(h1p)}">
    <rect x="-155" y="-23" width="310" height="46" rx="23" fill="${C.oat}" stroke="${C.sand}" stroke-width="2"/>
    <text x="0" y="7" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="700" fill="${C.terra}">January Pack-Up</text>
  </g>

  <g transform="translate(540, ${f(340 + (1 - h1p) * 35)})" opacity="${f(h1p)}">
    <text x="0" y="0" text-anchor="middle" font-family="Georgia, serif" font-size="88" font-weight="700" letter-spacing="-2.5" fill="${C.forest}">Putting away</text>
    <text x="0" y="98" text-anchor="middle" font-family="Georgia, serif" font-size="96" font-weight="700" letter-spacing="-2.5" fill="${C.terra}">Christmas?</text>
  </g>

  <g transform="translate(540, ${f(520 + (1 - h2p) * 24)})" opacity="${f(h2p)}">
    <text x="0" y="0" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="35" font-weight="600" fill="${C.muted}">Don't play mystery box next year.</text>
  </g>

  <!-- Cozy Living Room Floor with Stacked Unlabeled Holiday Totes -->
  <g transform="translate(0, 30)">
    <!-- Bottom Left Tote -->
    <g transform="translate(105, ${f(1105 + (1 - b1p) * 90)}) rotate(${f(-1.5 + sway * 0.2)} 195 120)" opacity="${f(clamp01(b1p))}">
      ${homeBinSvg(0, 0, 405, 240, {
        bodyColor: C.creamBin,
        lidColor: C.berry,
        borderColor: '#cec3aa',
        tagHtml: `<circle cx="202" cy="145" r="46" fill="${C.oat}"/><text x="202" y="168" text-anchor="middle" font-family="Georgia, serif" font-size="66" font-weight="700" fill="${C.terra}">?</text>`,
      })}
    </g>

    <!-- Bottom Right Tote -->
    <g transform="translate(550, ${f(1120 + (1 - b2p) * 90)}) rotate(${f(1.4 - sway * 0.2)} 195 120)" opacity="${f(clamp01(b2p))}">
      ${homeBinSvg(0, 0, 405, 240, {
        bodyColor: C.sageBin,
        lidColor: C.forestSoft,
        borderColor: '#b7c7ab',
        tagHtml: `<circle cx="202" cy="145" r="46" fill="${C.ivory}"/><text x="202" y="168" text-anchor="middle" font-family="Georgia, serif" font-size="66" font-weight="700" fill="${C.forest}">?</text>`,
      })}
    </g>

    <!-- Top Center Tote -->
    <g transform="translate(305, ${f(858 + (1 - b3p) * 110)}) rotate(${f(sway * 0.5)} 230 125)" opacity="${f(clamp01(b3p))}">
      ${homeBinSvg(0, 0, 460, 255, {
        bodyColor: C.ivory,
        lidColor: C.terraWarm,
        borderColor: '#d4cab3',
        tagHtml: `<circle cx="230" cy="152" r="50" fill="${C.oat}"/><text x="230" y="176" text-anchor="middle" font-family="Georgia, serif" font-size="72" font-weight="700" fill="${C.forest}">?</text>`,
      })}
      <!-- Holiday keepsakes resting around the bin -->
      ${ornamentSvg(-18, 56 + Math.sin(lt * 2.5) * 6, 30, C.berry)}
      ${ornamentSvg(480, 48 + Math.cos(lt * 2.7) * 6, 26, C.gold)}
      ${starSvg(445, -24, 28, C.gold)}
    </g>

    <!-- Warm mug of cocoa on the rug -->
    ${cocoaMugSvg(145, 1365, lt)}
  </g>

  <!-- Soft warm handwritten-style speech cards -->
  <g transform="translate(295, ${f(690 + (1 - note1) * 28)}) scale(${f(0.9 + 0.1 * note1)})" opacity="${f(clamp01(note1))}">
    <rect x="-200" y="-34" width="400" height="68" rx="34" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2.5" filter="url(#warmShadow)"/>
    <text x="0" y="10" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="27" fill="${C.forest}">"Which bin has the lights?"</text>
  </g>

  <g transform="translate(715, ${f(780 + (1 - note2) * 28)}) scale(${f(0.9 + 0.1 * note2)})" opacity="${f(clamp01(note2))}">
    <rect x="-210" y="-34" width="420" height="68" rx="34" fill="${C.sprout}" filter="url(#warmShadow)"/>
    <text x="0" y="10" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="27" fill="${C.forest}">"Where's the star topper?"</text>
  </g>

  <!-- Gentle bridge caption -->
  <g transform="translate(540, 1525)" opacity="${f(easeOutCubic(prog(lt, 2.4, 0.5)))}">
    <rect x="-245" y="-28" width="490" height="56" rx="28" fill="${C.ivory}" stroke="${C.sand}" stroke-width="2" filter="url(#warmShadow)"/>
    <text x="0" y="9" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="26" font-weight="700" fill="${C.forest}">Keep every holiday box organized →</text>
  </g>
  `
}

// ---------------------------------------------------------------------------
// SCENE 2 (4.2s - 9.8s): PACK AS YOU GO (Warm Home Lifestyle UI)
// ---------------------------------------------------------------------------
function renderScene2(lt) {
  const headP = easeOutCubic(prog(lt, 0.1, 0.5))
  const phoneP = easeOutQuint(prog(lt, 0.15, 0.65))

  const fullName = 'Christmas decor'
  const typedCount = Math.floor(clamp01((lt - 0.75) / 0.85) * fullName.length)
  const shownName = fullName.slice(0, typedCount)
  const showCursor = lt > 0.75 && lt < 1.8 && Math.floor(lt * 7) % 2 === 0

  const items = [
    { label: 'Warm white tree lights', t: 1.85, color: C.gold },
    { label: 'Glass ornaments', t: 2.35, color: C.terra },
    { label: 'Gold star topper', t: 2.85, color: C.gold },
    { label: 'Mantel garland', t: 3.35, color: C.forestSoft },
  ]

  const tapP = prog(lt, 4.05, 0.22)
  const btnScale = tapP > 0 && tapP < 1 ? 1 - 0.05 * Math.sin(tapP * Math.PI) : 1
  const savedP = easeOutBack(prog(lt, 4.25, 0.55))

  const phoneW = 730
  const phoneH = 1040
  const sw = phoneW - 32

  let itemsHtml = ''
  items.forEach((it, idx) => {
    const ip = easeOutBack(prog(lt, it.t, 0.36))
    if (ip <= 0.01) return
    const iy = 508 + idx * 60
    itemsHtml += `
      <g transform="translate(36, ${f(iy + (1 - ip) * 16)})" opacity="${f(clamp01(ip))}">
        <rect x="0" y="0" width="${sw - 72}" height="48" rx="14" fill="${C.sage}"/>
        <circle cx="26" cy="24" r="8" fill="${it.color}"/>
        <text x="50" y="32" font-family="Avenir Next, Helvetica Neue, Arial" font-size="24" font-weight="600" fill="${C.forest}">${it.label}</text>
        <circle cx="${sw - 104}" cy="24" r="13" fill="${C.forest}"/>
        <path d="M ${sw - 110} 24 l 4 5 l 9 -9" fill="none" stroke="${C.ivory}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`
  })

  const screenContent = `
    <rect x="0" y="0" width="${sw}" height="152" fill="${C.ivory}"/>
    <line x1="0" y1="152" x2="${sw}" y2="152" stroke="${C.rule}" stroke-width="2"/>
    <text x="36" y="96" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" letter-spacing="0.6" fill="${C.muted}">MY HOME · ATTIC</text>
    <text x="36" y="136" font-family="Georgia, serif" font-size="38" font-weight="700" fill="${C.forest}">Pack a new bin</text>
    ${bindexMarkSvg(sw - 86, 86, 48, C.forest, C.ivory)}

    <text x="36" y="196" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" fill="${C.muted}">Bin name</text>
    <rect x="36" y="210" width="${sw - 72}" height="68" rx="16" fill="${C.ivory}" stroke="${lt > 0.7 ? C.forest : C.rule}" stroke-width="3"/>
    <rect x="50" y="224" width="40" height="40" rx="10" fill="${C.terraWarm}"/>
    <g transform="translate(70, 244) scale(0.38)">${pineTreeSvg(0, 4, 1, C.ivory)}</g>
    <text x="106" y="254" font-family="Avenir Next, Helvetica Neue, Arial" font-size="28" font-weight="700" fill="${C.forest}">${shownName}${showCursor ? '|' : ''}</text>

    <text x="36" y="320" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" fill="${C.muted}">Room &amp; shelf</text>
    <rect x="36" y="334" width="290" height="62" rx="14" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2.5"/>
    <text x="60" y="374" font-family="Avenir Next, Helvetica Neue, Arial" font-size="25" font-weight="700" fill="${C.forest}">${LOCATION.room}</text>
    <text x="292" y="373" font-family="Avenir Next, Helvetica Neue, Arial" font-size="22" fill="${C.muted}">▾</text>

    <rect x="344" y="334" width="${sw - 380}" height="62" rx="14" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2.5"/>
    <text x="368" y="374" font-family="Avenir Next, Helvetica Neue, Arial" font-size="25" font-weight="600" fill="${C.forest}">West shelf</text>

    <text x="36" y="444" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" fill="${C.muted}">What's going inside</text>
    <rect x="36" y="456" width="${sw - 72}" height="38" rx="10" fill="${C.oat}"/>
    <text x="54" y="482" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" fill="${C.muted}">Add items as you wrap them up…</text>

    ${itemsHtml}

    <g transform="translate(${sw / 2}, 796) scale(${f(btnScale)})">
      <rect x="${-(sw - 72) / 2}" y="-34" width="${sw - 72}" height="68" rx="34" fill="${C.forest}"/>
      <text x="0" y="10" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="27" font-weight="700" fill="${C.ivory}">Save bin to ${LOCATION.room}</text>
    </g>

    ${savedP > 0.01 ? `
    <g transform="translate(36, ${f(880 - savedP * 22)})" opacity="${f(clamp01(savedP))}">
      <rect x="0" y="0" width="${sw - 72}" height="92" rx="22" fill="${C.sprout}" filter="url(#warmShadow)"/>
      <circle cx="46" cy="46" r="21" fill="${C.forest}"/>
      <path d="M 37 46 l 7 7 l 13 -14" fill="none" stroke="${C.ivory}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="82" y="41" font-family="Georgia, serif" font-size="25" font-weight="700" fill="${C.forest}">Saved to ${LOCATION.tag}</text>
      <text x="82" y="70" font-family="Avenir Next, Helvetica Neue, Arial" font-size="22" font-weight="600" fill="${C.forestSoft}">Christmas decor · 4 keepsakes logged</text>
    </g>` : ''}
  `

  return `
  <!-- Warm sunlit linen & oak tabletop backdrop -->
  <rect width="${W}" height="${H}" fill="url(#linenWall)"/>
  <!-- Cozy oak tabletop at bottom -->
  <rect x="0" y="1380" width="${W}" height="540" fill="url(#oakFloor)"/>
  <line x1="0" y1="1380" x2="${W}" y2="1380" stroke="${C.oakDark}" stroke-width="3" opacity="0.28"/>
  <!-- Decorative pine sprig & ornament peeking beside the phone -->
  <g transform="translate(110, 1285) rotate(-18)">${pineTreeSvg(0, 0, 1.4, C.forestSoft)}</g>
  ${ornamentSvg(955, 1345, 42, C.terra)}
  ${ornamentSvg(140, 1410, 32, C.gold)}

  ${topHomeHeader(84)}

  <g transform="translate(0, ${f((1 - headP) * 30)})" opacity="${f(headP)}">
    ${editorialBadge('Step 1 · Pack as you go', 194, C.sage, C.forest)}
    <text x="540" y="314" text-anchor="middle" font-family="Georgia, serif" font-size="78" font-weight="700" letter-spacing="-2" fill="${C.forest}">List what goes in</text>
    <text x="540" y="396" text-anchor="middle" font-family="Georgia, serif" font-size="78" font-weight="700" letter-spacing="-2" fill="${C.terra}">as you pack it away.</text>
  </g>

  <g transform="translate(0, ${f((1 - phoneP) * 160)})" opacity="${f(clamp01(phoneP * 1.4))}">
    ${warmPhoneShell((W - phoneW) / 2, 456, phoneW, phoneH, {
      screenBg: C.linen,
      content: screenContent,
      clipId: 'phoneS2',
    })}
  </g>
  `
}

// ---------------------------------------------------------------------------
// SCENE 3 (9.8s - 15.0s): PRINT A NEAT LABEL & STICK IT ON THE BIN
// ---------------------------------------------------------------------------
function renderScene3(lt) {
  const headP = easeOutCubic(prog(lt, 0.08, 0.5))
  const labelDrop = easeOutCubic(prog(lt, 0.35, 0.85))
  const stickP = easeInOutCubic(prog(lt, 2.25, 0.72))
  const sealFlash = Math.sin(prog(lt, 2.88, 0.45) * Math.PI)
  const shelfBinsP = easeOutBack(prog(lt, 3.2, 0.65))

  // Hero bin sits on lower oak shelf (shelf top at y=1355 -> bin top at y=975, label center at y=1185)
  const labelX = 540
  const labelY = lerp(670, 1185, stickP)
  const labelScale = lerp(1.0, 0.62, stickP)
  const labelRot = lerp(-1.5, -0.8, stickP)
  const binRise = easeOutCubic(prog(lt, 1.25, 0.75))

  return `
  <rect width="${W}" height="${H}" fill="${LOCATION.roomFill}"/>
  ${locationArg === 'garage' ? `<g opacity="0.28" stroke="#87918b" stroke-width="5"><line x1="0" y1="470" x2="1080" y2="470"/><line x1="0" y1="520" x2="1080" y2="520"/><rect x="80" y="430" width="900" height="72" fill="#b7c0ba" stroke="none"/></g>` : ''}
  ${locationArg === 'basement' ? `<g opacity="0.27" fill="none" stroke="#827e75" stroke-width="10"><path d="M0 520 H1080 M0 575 H1080 M850 0 V480 Q850 520 900 520 H1080"/><path d="M90 0 V210 H180 V350 H270 V500"/></g>` : ''}
  <polygon points="480,380 1080,550 1080,1500 80,1320" fill="url(#sunBeam)" opacity="0.35"/>
  <!-- Cozy wooden attic/closet shelving -->
  ${woodenShelfUnit(70, 560, 940, [865, 1345])}

  ${topHomeHeader(84)}

  <g transform="translate(0, ${f((1 - headP) * 28)})" opacity="${f(headP)}">
    ${editorialBadge('Step 2 · Label your bins', 194, C.oat, C.terra)}
    <text x="540" y="314" text-anchor="middle" font-family="Georgia, serif" font-size="78" font-weight="700" letter-spacing="-2" fill="${C.forest}">Print a neat label.</text>
    <text x="540" y="396" text-anchor="middle" font-family="Georgia, serif" font-size="78" font-weight="700" letter-spacing="-2" fill="${C.terra}">Stick it right on.</text>
  </g>

  <!-- Upper oak shelf with neatly labeled sibling bins -->
  <g opacity="${f(clamp01(shelfBinsP))}">
    <g transform="translate(${f(-220 + shelfBinsP * 335)}, 645)">
      ${homeBinSvg(0, 0, 395, 220, {
        bodyColor: C.sageBin,
        lidColor: C.forestSoft,
        borderColor: '#b5c4a8',
        tagHtml: `
          <rect x="46" y="72" width="303" height="106" rx="12" fill="${C.ivory}" stroke="${C.sand}" stroke-width="2"/>
          ${qrSvg(QR_LIGHTS, 60, 84, 82, C.forest, C.ivory)}
          <text x="156" y="110" font-family="Georgia, serif" font-size="22" font-weight="700" fill="${C.forest}">Outdoor lights</text>
          <text x="156" y="138" font-family="Avenir Next, Helvetica Neue, Arial" font-size="16" font-weight="600" fill="${C.muted}">${LOCATION.room} · ${LOCATION.spot}</text>
          <text x="156" y="162" font-family="Avenir Next, Helvetica Neue, Arial" font-size="14" font-weight="700" fill="${C.terra}">BX-8M4K</text>
        `,
      })}
    </g>

    <g transform="translate(${f(905 - shelfBinsP * 335)}, 645)">
      ${homeBinSvg(0, 0, 395, 220, {
        bodyColor: C.creamBin,
        lidColor: C.gold,
        borderColor: '#cfc5ad',
        tagHtml: `
          <rect x="46" y="72" width="303" height="106" rx="12" fill="${C.ivory}" stroke="${C.sand}" stroke-width="2"/>
          ${qrSvg(QR_WREATHS, 60, 84, 82, C.forest, C.ivory)}
          <text x="156" y="110" font-family="Georgia, serif" font-size="19.5" font-weight="700" fill="${C.forest}">Holiday wreaths</text>
          <text x="156" y="138" font-family="Avenir Next, Helvetica Neue, Arial" font-size="16" font-weight="600" fill="${C.muted}">${LOCATION.room} · ${LOCATION.spot}</text>
          <text x="156" y="162" font-family="Avenir Next, Helvetica Neue, Arial" font-size="14" font-weight="700" fill="${C.terra}">BX-3P9R</text>
        `,
      })}
    </g>
  </g>

  <!-- Center Hero Christmas Storage Bin resting on the lower oak shelf -->
  <g transform="translate(215, ${f(955 + (1 - binRise) * 180)})" opacity="${f(clamp01(binRise))}">
    ${homeBinSvg(0, 0, 650, 390, {
      bodyColor: C.ivory,
      lidColor: C.terraWarm,
      borderColor: '#d3c9b2',
      ribbon: true,
      tagHtml: `
        <rect x="115" y="130" width="420" height="196" rx="18" fill="${C.oat}" stroke="${C.sand}" stroke-width="2.5" stroke-dasharray="10 8"/>
      `,
    })}
    ${pineTreeSvg(565, -34, 0.92, C.forestSoft)}
    ${ornamentSvg(85, -12, 24, C.gold)}
  </g>

  <!-- Printable warm cream Bindex Home Label -->
  <g transform="translate(${f(labelX)}, ${f(labelY - (1 - labelDrop) * 150)}) rotate(${f(labelRot)}) scale(${f(labelScale)})" opacity="${f(clamp01(labelDrop * 1.4))}">
    <rect x="-335" y="-142" width="670" height="284" rx="22" fill="${C.ivory}" stroke="${C.sand}" stroke-width="3" filter="url(#warmShadow)"/>
    <rect x="-319" y="-126" width="638" height="252" rx="14" fill="none" stroke="${C.rule}" stroke-width="2.5" stroke-dasharray="10 8"/>
    <!-- Kraft paper tape accents at top corners -->
    <rect x="-270" y="-154" width="84" height="26" rx="4" transform="rotate(-6 -228 -141)" fill="${C.oakLight}" opacity="0.65"/>
    <rect x="186" y="-154" width="84" height="26" rx="4" transform="rotate(6 228 -141)" fill="${C.oakLight}" opacity="0.65"/>

    ${qrSvg(QR_BIN, -294, -104, 208, C.forest, '#ffffff')}
    <text x="-56" y="-48" font-family="Avenir Next, Helvetica Neue, Arial" font-size="24" font-weight="700" letter-spacing="1.5" fill="${C.terra}">BIN BX-7T2P</text>
    <text x="-56" y="10" font-family="Georgia, serif" font-size="40" font-weight="700" fill="${C.forest}">Christmas decor</text>
    <text x="-56" y="54" font-family="Avenir Next, Helvetica Neue, Arial" font-size="25" font-weight="600" fill="${C.muted}">${LOCATION.tag}</text>
    <rect x="-56" y="76" width="186" height="36" rx="18" fill="${C.sage}"/>
    <text x="37" y="100" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="18" font-weight="700" fill="${C.forest}">4 items inside</text>
  </g>

  ${sealFlash > 0.02 ? `
  <g transform="translate(540, 1185)" opacity="${f(sealFlash)}">
    <rect x="-215" y="-95" width="430" height="190" rx="20" fill="none" stroke="${C.sprout}" stroke-width="${f(7 * sealFlash)}"/>
    ${starSvg(-242, -98, 20 * sealFlash, C.gold)}
    ${starSvg(244, -92, 24 * sealFlash, C.terraWarm)}
    ${starSvg(235, 102, 18 * sealFlash, C.gold)}
  </g>` : ''}

  <g transform="translate(540, 1480)" opacity="${f(easeOutCubic(prog(lt, 3.1, 0.5)))}">
    <rect x="-285" y="-32" width="570" height="64" rx="32" fill="${C.ivory}" stroke="${C.sand}" stroke-width="2" filter="url(#warmShadow)"/>
    <text x="0" y="9" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="27" fill="${C.forest}">Prints right on regular paper or sticker sheets</text>
  </g>
  `
}

// ---------------------------------------------------------------------------
// SCENE 4 (15.0s - 19.8s): COME DECEMBER — FIND IT BEFORE THE COCOA COOLS
// ---------------------------------------------------------------------------
function renderScene4(lt) {
  const flipP = easeInOutCubic(prog(lt, 0.15, 0.75))
  const headP = easeOutCubic(prog(lt, 0.25, 0.5))
  const phoneP = easeOutQuint(prog(lt, 0.2, 0.65))

  const query = 'star topper'
  const qChars = Math.floor(clamp01((lt - 1.05) / 1.1) * query.length)
  const shownQ = query.slice(0, qChars)
  const matchP = easeOutBack(prog(lt, 2.3, 0.55))
  const othersFade = 1 - easeOutCubic(prog(lt, 1.55, 0.6))

  const phoneW = 730
  const phoneH = 1020
  const sw = phoneW - 32

  const screenContent = `
    <rect x="0" y="0" width="${sw}" height="150" fill="${C.ivory}"/>
    <line x1="0" y1="150" x2="${sw}" y2="150" stroke="${C.rule}" stroke-width="2"/>
    <text x="36" y="96" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" letter-spacing="0.6" fill="${C.muted}">MY HOME · 6 BINS</text>
    <text x="36" y="136" font-family="Georgia, serif" font-size="38" font-weight="700" fill="${C.forest}">Home inventory</text>

    <rect x="36" y="176" width="${sw - 72}" height="74" rx="20" fill="${C.ivory}" stroke="${qChars > 0 ? C.forest : C.rule}" stroke-width="3.5"/>
    <circle cx="76" cy="210" r="13" fill="none" stroke="${C.forest}" stroke-width="3.2"/>
    <line x1="86" y1="220" x2="96" y2="230" stroke="${C.forest}" stroke-width="3.2" stroke-linecap="round"/>
    <text x="114" y="222" font-family="Avenir Next, Helvetica Neue, Arial" font-size="28" font-weight="${qChars > 0 ? 700 : 500}" fill="${qChars > 0 ? C.forest : C.muted}">${qChars > 0 ? shownQ : 'Search an item or room'}${lt > 1.0 && lt < 2.35 && Math.floor(lt * 7) % 2 === 0 ? '|' : ''}</text>

    <rect x="36" y="274" width="160" height="46" rx="23" fill="${C.forest}"/>
    <text x="116" y="304" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="700" fill="${C.ivory}">All rooms</text>
    <rect x="208" y="274" width="114" height="46" rx="23" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2"/>
    <text x="265" y="304" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="600" fill="${C.muted}">${LOCATION.room}</text>
    <rect x="334" y="274" width="134" height="46" rx="23" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2"/>
    <text x="401" y="304" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="600" fill="${C.muted}">Garage</text>
    <rect x="480" y="274" width="130" height="46" rx="23" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2"/>
    <text x="545" y="304" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="21" font-weight="600" fill="${C.muted}">Closet</text>

    ${othersFade > 0.02 ? `
    <g opacity="${f(othersFade)}">
      <rect x="36" y="348" width="298" height="230" rx="20" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2"/>
      <rect x="52" y="364" width="266" height="114" rx="14" fill="${C.sage}"/>
      <text x="56" y="512" font-family="Avenir Next, Helvetica Neue, Arial" font-size="16" font-weight="700" fill="${C.muted}">GARAGE</text>
      <text x="56" y="544" font-family="Georgia, serif" font-size="24" font-weight="700" fill="${C.forest}">Camping gear</text>
      <text x="56" y="568" font-family="Avenir Next, Helvetica Neue, Arial" font-size="18" fill="${C.muted}">North rack · Shelf 2</text>

      <rect x="358" y="348" width="298" height="230" rx="20" fill="${C.ivory}" stroke="${C.rule}" stroke-width="2"/>
      <rect x="374" y="364" width="266" height="114" rx="14" fill="${C.oat}"/>
      <text x="378" y="512" font-family="Avenir Next, Helvetica Neue, Arial" font-size="16" font-weight="700" fill="${C.muted}">GARAGE</text>
      <text x="378" y="544" font-family="Georgia, serif" font-size="24" font-weight="700" fill="${C.forest}">Winter blankets</text>
      <text x="378" y="568" font-family="Avenir Next, Helvetica Neue, Arial" font-size="18" fill="${C.muted}">Cedar chest</text>
    </g>` : ''}

    <g transform="translate(36, ${f(lerp(600, 352, clamp01(matchP)))})" opacity="${f(clamp01(0.4 + matchP * 0.6))}">
      <rect x="0" y="0" width="${sw - 72}" height="520" rx="26" fill="${C.ivory}" stroke="${matchP > 0.3 ? C.forest : C.rule}" stroke-width="${matchP > 0.3 ? 3.5 : 2}" filter="url(#warmShadow)"/>
      <rect x="18" y="18" width="${sw - 108}" height="156" rx="18" fill="#faece4"/>
      ${pineTreeSvg((sw - 72) / 2 - 48, 102, 1.35, C.forestSoft)}
      ${starSvg((sw - 72) / 2 + 58, 96, 36, C.gold)}
      <rect x="${sw - 294}" y="34" width="190" height="40" rx="20" fill="${C.terra}"/>
      <text x="${sw - 199}" y="61" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="19" font-weight="700" fill="${C.ivory}">Found it!</text>

      <text x="32" y="218" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" fill="${C.terra}">BIN BX-7T2P</text>
      <text x="32" y="264" font-family="Georgia, serif" font-size="40" font-weight="700" fill="${C.forest}">Christmas decor</text>

      <rect x="32" y="286" width="${sw - 136}" height="68" rx="18" fill="${C.sprout}"/>
      <circle cx="68" cy="320" r="14" fill="${C.forest}"/>
      <circle cx="68" cy="320" r="5" fill="${C.sprout}"/>
      <text x="98" y="329" font-family="Avenir Next, Helvetica Neue, Arial" font-size="27" font-weight="800" fill="${C.forest}">${LOCATION.tag}</text>

      <rect x="32" y="374" width="${sw - 136}" height="60" rx="14" fill="${C.sage}"/>
      ${starSvg(66, 404, 15, C.gold)}
      <text x="98" y="413" font-family="Avenir Next, Helvetica Neue, Arial" font-size="26" font-weight="700" fill="${C.forest}">Gold star topper</text>
      <text x="${sw - 130}" y="412" text-anchor="end" font-family="Georgia, serif" font-style="italic" font-size="21" font-weight="700" fill="${C.forestSoft}">right here</text>

      <text x="32" y="478" font-family="Avenir Next, Helvetica Neue, Arial" font-size="22" fill="${C.muted}">+ Tree lights · Glass ornaments · Mantel garland</text>
    </g>
  `

  return `
  ${warmHomeRoomBackdrop(lt + 4, { winterWindow: true, floorY: 1410, sunWarmth: 0.45 })}
  ${topHomeHeader(84)}

  <!-- Warm seasonal calendar flip pill -->
  <g transform="translate(540, 194)">
    <rect x="-215" y="-26" width="430" height="52" rx="26" fill="${C.oat}" stroke="${C.sand}" stroke-width="2"/>
    <text x="-126" y="8" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-weight="700" fill="${C.muted}" opacity="${f(1 - flipP * 0.35)}">January</text>
    <text x="-12" y="8" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="24" font-weight="700" fill="${C.terra}">→</text>
    <rect x="26" y="-20" width="174" height="40" rx="20" fill="${C.forest}" opacity="${f(flipP)}"/>
    <text x="113" y="8" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-weight="700" fill="${C.sprout}">December</text>
  </g>

  <g transform="translate(0, ${f((1 - headP) * 28)})" opacity="${f(headP)}">
    <text x="540" y="314" text-anchor="middle" font-family="Georgia, serif" font-size="76" font-weight="700" letter-spacing="-2" fill="${C.forest}">Next December?</text>
    <text x="540" y="396" text-anchor="middle" font-family="Georgia, serif" font-size="74" font-weight="700" letter-spacing="-2" fill="${C.terra}">Find it in 2 seconds.</text>
  </g>

  <g transform="translate(0, ${f((1 - phoneP) * 140)})" opacity="${f(clamp01(phoneP * 1.4))}">
    ${warmPhoneShell((W - phoneW) / 2, 460, phoneW, phoneH, {
      screenBg: C.linen,
      content: screenContent,
      clipId: 'phoneS4',
    })}
  </g>
  `
}

// ---------------------------------------------------------------------------
// SCENE 5 (19.8s - 23.6s): POINT YOUR PHONE AT A BIN — PEEK INSIDE!
// ---------------------------------------------------------------------------
function renderScene5(lt) {
  const headP = easeOutCubic(prog(lt, 0.08, 0.45))
  const phoneP = easeOutQuint(prog(lt, 0.12, 0.55))
  const locked = lt >= 1.2
  const cardP = easeOutBack(prog(lt, 1.3, 0.55))

  const phoneW = 730
  const phoneH = 1020
  const sw = phoneW - 32

  // Warm daylight camera viewfinder looking at the physical bin on a sunlit oak shelf!
  const screenContent = `
    <!-- Location tinted storage room seen through phone camera -->
    <rect x="0" y="0" width="${sw}" height="${phoneH - 32}" fill="${LOCATION.roomFill}"/>
    <!-- Wooden shelf inside camera view -->
    <rect x="20" y="470" width="${sw - 40}" height="24" rx="6" fill="${LOCATION.shelf}"/>
    <!-- Physical Christmas Tote sitting on shelf inside camera -->
    <g transform="translate(76, 175)">
      ${homeBinSvg(0, 0, 546, 305, {
        bodyColor: C.ivory,
        lidColor: C.terraWarm,
        borderColor: '#d3c9b2',
        ribbon: true,
        tagHtml: `
          <g transform="translate(273, 170)">
            <rect x="-192" y="-76" width="384" height="152" rx="16" fill="#ffffff" stroke="${C.sand}" stroke-width="2"/>
            ${qrSvg(QR_BIN, -172, -55, 110, C.forest, '#ffffff')}
            <text x="-46" y="-18" font-family="Avenir Next, Helvetica Neue, Arial" font-size="16" font-weight="700" fill="${C.terra}">BIN BX-7T2P</text>
            <text x="-46" y="14" font-family="Georgia, serif" font-size="23" font-weight="700" fill="${C.forest}">Christmas decor</text>
            <text x="-46" y="42" font-family="Avenir Next, Helvetica Neue, Arial" font-size="16" fill="${C.muted}">${LOCATION.tag}</text>
          </g>
        `,
      })}
    </g>

    <!-- Soft white cozy camera focus corners around the label -->
    <g fill="none" stroke="${locked ? C.sprout : '#ffffff'}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">
      <path d="M 140 295 L 140 258 L 177 258"/>
      <path d="M ${sw - 140} 295 L ${sw - 140} 258 L ${sw - 177} 258"/>
      <path d="M 140 402 L 140 439 L 177 439"/>
      <path d="M ${sw - 140} 402 L ${sw - 140} 439 L ${sw - 177} 439"/>
    </g>

    <!-- Cozy Warm Cream Bottom Card sliding up to reveal contents -->
    <g transform="translate(0, ${f(lerp(1000, 515, clamp01(cardP)))})">
      <rect x="14" y="0" width="${sw - 28}" height="470" rx="34" fill="${C.ivory}" stroke="${C.sand}" stroke-width="2.5" filter="url(#warmShadow)"/>
      <rect x="${sw / 2 - 36}" y="16" width="72" height="7" rx="3.5" fill="${C.sand}"/>

      <text x="48" y="66" font-family="Avenir Next, Helvetica Neue, Arial" font-size="20" font-weight="700" fill="${C.terra}">${LOCATION.tag.toUpperCase()}</text>
      <text x="48" y="114" font-family="Georgia, serif" font-size="38" font-weight="700" fill="${C.forest}">Christmas decor</text>

      ${[
        { name: 'Warm white tree lights', c: C.gold },
        { name: 'Glass ornaments', c: C.terra },
        { name: 'Gold star topper', c: C.gold },
        { name: 'Mantel garland', c: C.forestSoft },
      ].map((item, i) => `
        <g transform="translate(48, ${142 + i * 64})">
          <rect x="0" y="0" width="${sw - 96}" height="52" rx="14" fill="${C.sage}"/>
          <circle cx="28" cy="26" r="10" fill="${item.c}"/>
          <text x="54" y="34" font-family="Avenir Next, Helvetica Neue, Arial" font-size="24" font-weight="600" fill="${C.forest}">${item.name}</text>
          <circle cx="${sw - 128}" cy="26" r="13" fill="${C.forest}"/>
          <path d="M ${sw - 134} 26 l 4 4 l 8 -8" fill="none" stroke="${C.ivory}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      `).join('')}

      <text x="${sw / 2}" y="432" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="23" fill="${C.muted}">See inside without lifting a lid</text>
    </g>
  `

  return `
  ${warmHomeRoomBackdrop(lt + 8, { winterWindow: false, floorY: 1420, sunWarmth: 0.4 })}
  ${topHomeHeader(84)}

  <g transform="translate(0, ${f((1 - headP) * 28)})" opacity="${f(headP)}">
    ${editorialBadge('Step 3 · Peek inside', 194, C.sage, C.forest)}
    <text x="540" y="314" text-anchor="middle" font-family="Georgia, serif" font-size="76" font-weight="700" letter-spacing="-2" fill="${C.forest}">Scan the label.</text>
    <text x="540" y="396" text-anchor="middle" font-family="Georgia, serif" font-size="72" font-weight="700" letter-spacing="-2" fill="${C.terra}">Skip opening every box.</text>
  </g>

  <g transform="translate(0, ${f((1 - phoneP) * 140)})" opacity="${f(clamp01(phoneP * 1.4))}">
    ${warmPhoneShell((W - phoneW) / 2, 460, phoneW, phoneH, {
      screenBg: '#efe7d5',
      content: screenContent,
      clipId: 'phoneS5',
    })}
  </g>
  `
}

// ---------------------------------------------------------------------------
// SCENE 6 (23.6s - 28.0s): WARM HOME FINALE & CTA — bindex.formable.app
// ---------------------------------------------------------------------------
function renderScene6(lt) {
  const logoP = easeOutBack(prog(lt, 0.08, 0.55))
  const textP = easeOutCubic(prog(lt, 0.35, 0.55))
  const shelfP = easeOutBack(prog(lt, 0.55, 0.6))
  const cardP = easeOutBack(prog(lt, 0.78, 0.55))
  const ctaPulse = 1 + 0.022 * Math.sin(lt * 4.8)

  return `
  <!-- Warm sunlit linen & sage home editorial finale -->
  <rect width="${W}" height="${H}" fill="url(#linenWall)"/>
  <polygon points="500,0 1080,280 1080,1480 60,1150" fill="url(#sunBeam)" opacity="0.45"/>
  ${warmPineGarland(lt + 6, 48)}

  <!-- Bindex Brand Mark -->
  <g transform="translate(540, ${f(280 + (1 - logoP) * 35)}) scale(${f(logoP)})" opacity="${f(clamp01(logoP))}">
    <rect x="-86" y="-86" width="172" height="172" rx="44" fill="${C.ivory}" stroke="${C.sand}" stroke-width="3" filter="url(#warmShadow)"/>
    ${bindexMarkSvg(-70, -70, 140, C.forest, C.ivory, 0.22)}
  </g>

  <!-- Warm Editorial Headline -->
  <g transform="translate(540, ${f(470 + (1 - textP) * 30)})" opacity="${f(textP)}">
    <text x="0" y="0" text-anchor="middle" font-family="Georgia, serif" font-size="94" font-weight="700" letter-spacing="-3" fill="${C.forest}">Bindex</text>
    <text x="0" y="84" text-anchor="middle" font-family="Georgia, serif" font-size="58" font-weight="700" letter-spacing="-1.5" fill="${C.terra}">Know what's in every bin.</text>
    <text x="0" y="142" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="32" font-weight="600" fill="${C.muted}">A calmer, organized home every season.</text>
  </g>

  <!-- Cozy mini shelf of neatly labeled holiday bins -->
  <g transform="translate(0, ${f((1 - shelfP) * 40)})" opacity="${f(clamp01(shelfP))}">
    <rect x="110" y="886" width="860" height="22" rx="8" fill="${C.oakLight}" stroke="${C.oakDark}" stroke-width="2" stroke-opacity="0.25"/>
    <g transform="translate(155, 725)">
      ${homeBinSvg(0, 0, 235, 160, {
        bodyColor: C.sageBin,
        lidColor: C.forestSoft,
        borderColor: '#b5c4a8',
        tagHtml: `<rect x="52" y="56" width="131" height="62" rx="8" fill="${C.ivory}"/><text x="117" y="84" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="700" fill="${C.forest}">Lights</text><text x="117" y="106" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="13" fill="${C.muted}">Garage</text>`,
      })}
    </g>
    <g transform="translate(422, 715)">
      ${homeBinSvg(0, 0, 235, 170, {
        bodyColor: C.ivory,
        lidColor: C.terraWarm,
        borderColor: '#d3c9b2',
        ribbon: true,
        tagHtml: `<rect x="48" y="60" width="139" height="66" rx="8" fill="${C.ivory}" stroke="${C.sand}" stroke-width="1.5"/><text x="117" y="90" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="700" fill="${C.forest}">Christmas</text><text x="117" y="112" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="13" fill="${C.terra}">${LOCATION.room} · ${LOCATION.spot}</text>`,
      })}
    </g>
    <g transform="translate(690, 725)">
      ${homeBinSvg(0, 0, 235, 160, {
        bodyColor: C.creamBin,
        lidColor: C.gold,
        borderColor: '#cfc5ad',
        tagHtml: `<rect x="52" y="56" width="131" height="62" rx="8" fill="${C.ivory}"/><text x="117" y="84" text-anchor="middle" font-family="Georgia, serif" font-size="18" font-weight="700" fill="${C.forest}">Wreaths</text><text x="117" y="106" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="13" fill="${C.muted}">${LOCATION.room}</text>`,
      })}
    </g>
  </g>

  <!-- Warm Invitation Card with bindex.formable.app + QR -->
  <g transform="translate(540, ${f(1148 + (1 - cardP) * 45)}) scale(${f(0.92 + 0.08 * cardP)})" opacity="${f(clamp01(cardP))}">
    <rect x="-410" y="-185" width="820" height="370" rx="36" fill="${C.ivory}" stroke="${C.sand}" stroke-width="3" filter="url(#warmShadow)"/>

    <g transform="translate(-340, -110)">
      <rect x="-10" y="-10" width="220" height="220" rx="22" fill="#ffffff" stroke="${C.rule}" stroke-width="2.5"/>
      ${qrSvg(QR_SITE, 0, 0, 200, C.forest, '#ffffff')}
    </g>

    <g transform="translate(-76, -88)">
      <text x="0" y="12" font-family="Georgia, serif" font-size="36" font-weight="700" fill="${C.forest}">bindex.formable.app</text>
      ${[
        'Free for up to 6 home bins',
        'Printable paper or sticker labels',
        'On Web &amp; iPhone · Works offline',
      ].map((line, i) => `
        <g transform="translate(0, ${52 + i * 46})">
          <circle cx="13" cy="11" r="13" fill="${C.sprout}"/>
          <path d="M 7 11 l 4 4 l 8 -8" fill="none" stroke="${C.forest}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="38" y="20" font-family="Avenir Next, Helvetica Neue, Arial" font-size="25" font-weight="600" fill="${C.muted}">${line}</text>
        </g>
      `).join('')}
    </g>
  </g>

  <!-- Cozy CTA Pill -->
  <g transform="translate(540, 1438) scale(${f(ctaPulse)})" opacity="${f(clamp01(cardP))}">
    <rect x="-310" y="-44" width="620" height="88" rx="44" fill="${C.forest}" filter="url(#warmShadow)"/>
    <text x="0" y="11" text-anchor="middle" font-family="Avenir Next, Helvetica Neue, Arial" font-size="33" font-weight="700" fill="${C.linen}">Start organizing free →</text>
  </g>
  `
}

// ---------------------------------------------------------------------------
// Master Frame Compositor with Smooth Cross-Dissolves
// ---------------------------------------------------------------------------
const SCENES = [
  { start: 0.0, end: 4.2, render: renderScene1 },
  { start: 4.2, end: 9.8, render: renderScene2 },
  { start: 9.8, end: 15.0, render: renderScene3 },
  { start: 15.0, end: 19.8, render: renderScene4 },
  { start: 19.8, end: 23.6, render: renderScene5 },
  { start: 23.6, end: 28.0, render: renderScene6 },
]

const TRANS_DUR = 0.34

function composeSvg(t) {
  let layers = ''
  for (let i = 0; i < SCENES.length; i++) {
    const s = SCENES[i]
    const inStart = i === 0 ? 0 : s.start - TRANS_DUR / 2
    const outEnd = i === SCENES.length - 1 ? DURATION + 1 : s.end + TRANS_DUR / 2
    if (t < inStart || t > outEnd) continue

    let alpha = 1
    if (i > 0 && t < s.start + TRANS_DUR / 2) {
      alpha = easeInOutCubic((t - inStart) / TRANS_DUR)
    } else if (i < SCENES.length - 1 && t > s.end - TRANS_DUR / 2) {
      alpha = 1 - easeInOutCubic((t - (s.end - TRANS_DUR / 2)) / TRANS_DUR)
    }

    const lt = Math.max(0, t - s.start)
    if (alpha > 0.995) {
      layers += `<g>${s.render(lt)}</g>`
    } else if (alpha > 0.005) {
      layers += `<g opacity="${f(alpha)}">${s.render(lt)}</g>`
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="linenWall" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stop-color="#fcf9ee"/>
      <stop offset="60%" stop-color="#faf7e9"/>
      <stop offset="100%" stop-color="#f2ecda"/>
    </linearGradient>
    <linearGradient id="oakFloor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#d7b185"/>
      <stop offset="100%" stop-color="#c39869"/>
    </linearGradient>
    <linearGradient id="sunBeam" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff9e2" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#fff9e2" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="candleGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fbe39b" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#fbe39b" stop-opacity="0"/>
    </radialGradient>
    <filter id="warmShadow" x="-15%" y="-15%" width="130%" height="140%">
      <feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#4a3926" flood-opacity="0.16"/>
    </filter>
  </defs>
  ${layers}
</svg>`
}

async function renderFrameToFile(frameIdx, outPath, asPng = false) {
  const t = frameIdx / FPS
  const svgBuf = Buffer.from(composeSvg(t))
  const pipeline = sharp(svgBuf, { density: 72 })
  if (asPng) {
    await pipeline.png({ compressionLevel: 6 }).toFile(outPath)
  } else {
    await pipeline.jpeg({ quality: 94, chromaSubsampling: '4:4:4' }).toFile(outPath)
  }
}

async function main() {
  const previewMode = process.argv.includes('--preview')
  if (previewMode) {
    await fs.mkdir(PREVIEW_DIR, { recursive: true })
    await fs.mkdir(path.dirname(THUMB_PATH), { recursive: true })
    const previewTimes = [
      { name: 'scene1-hook.png', t: 2.8 },
      { name: 'scene2-pack.png', t: 8.9 },
      { name: 'scene3-label-print.png', t: 11.3 },
      { name: 'scene3-label-stuck.png', t: 13.7 },
      { name: 'scene4-search.png', t: 18.4 },
      { name: 'scene5-scan.png', t: 22.3 },
      { name: 'scene6-finale.png', t: 26.2 },
    ]
    await Promise.all(
      previewTimes.map(({ name, t }) =>
        renderFrameToFile(Math.round(t * FPS), path.join(PREVIEW_DIR, name), true),
      ),
    )
    await renderFrameToFile(Math.round(13.7 * FPS), THUMB_PATH, true)
    console.log(`Rendered ${previewTimes.length} previews to ${PREVIEW_DIR} and thumbnail to ${THUMB_PATH}`)
    return
  }

  await fs.mkdir(FRAMES_DIR, { recursive: true })
  await fs.mkdir(path.dirname(THUMB_PATH), { recursive: true })

  const concurrency = Math.max(4, Math.min(12, os.cpus().length))
  console.log(`Rendering ${TOTAL_FRAMES} frames (${DURATION}s @ ${FPS}fps) with concurrency=${concurrency}...`)
  const t0 = Date.now()
  let next = 0
  let done = 0

  async function worker() {
    while (next < TOTAL_FRAMES) {
      const idx = next++
      const file = path.join(FRAMES_DIR, `frame_${String(idx).padStart(4, '0')}.jpg`)
      await renderFrameToFile(idx, file, false)
      done++
      if (done % 120 === 0 || done === TOTAL_FRAMES) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1)
        console.log(`  ${done}/${TOTAL_FRAMES} frames (${elapsed}s)`)
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  await renderFrameToFile(Math.round(13.7 * FPS), THUMB_PATH, true)
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s.`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
