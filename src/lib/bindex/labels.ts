import { binLink } from './links'
import { formatCode } from './codes'
import { qrSvgPath } from './qr'

export type LabelBin = {
  code: string
  codePrefix?: string
  name: string
  room: string
  zoneLabel?: string | null
  icon?: string
  color?: string
  items?: string[]
  createdAt?: string
}
export type LabelJob = {
  pages: string[]
  labels: string[]
  width: number
  height: number
  labelWidth: number
  labelHeight: number
  dpi: number
  test: string
  calibration: string
}
export const defaults = {
  paper: 'Letter',
  count: '10',
  design: 'Classic',
  landscape: false,
  margin: 8,
  gap: 2,
  width: 100,
  height: 50,
  start: 1,
  skip: '',
  x: 0,
  y: 0,
  dpi: '300',
  mono: false,
  border: false,
  cuts: true,
  name: true,
  code: true,
  room: true,
  zone: true,
  icon: false,
  qr: 'Left',
  size: 85,
  font: 100,
  fragile: false,
  contents: '',
  quantity: 1,
}
export type Settings = typeof defaults
export const rolls: Record<string, number[]> = {
  '1 × 3.5 in': [25.4, 88.9],
  '2 × 1 in': [50.8, 25.4],
  '2 × 2 in': [50.8, 50.8],
  '3 × 2 in': [76.2, 50.8],
  '4 × 2 in': [101.6, 50.8],
  '4 × 3 in': [101.6, 76.2],
  '4 × 6 in': [101.6, 152.4],
  '29 mm roll': [29, 80],
  '62 mm roll': [62, 100],
}
export const airPrintPresets = [
  { name: 'Simulated Label Printer', paper: '1 × 3.5 in', size: '1 × 3.5 in' },
  { name: 'Brother QL-810W / QL-820NWB', paper: '62 mm roll', size: '62 × 100 mm' },
  { name: 'Brother QL-1110NWB / Rollo Wireless', paper: '4 × 6 in', size: '4 × 6 in' },
] as const

// columns, rows, sticker width, height and horizontal pitch in inches
const stock: Record<string, number[]> = {
  'Avery 5160': [3, 10, 2.625, 1, 2.75],
  'Avery 5162': [2, 7, 4, 4 / 3, 4.1875],
  'Avery 5163': [2, 5, 4, 2, 4.1875],
  'Avery 5164': [2, 3, 4, 10 / 3, 4.1875],
}
export const papers = ['Letter', 'A4', ...Object.keys(stock), ...Object.keys(rolls), 'Custom']
export const designs = [
  'Classic',
  'Compact',
  'QR only',
  'Large print',
  'Icon',
  'Color coded',
  'Contents',
  'Moving',
  'Privacy',
  'Shelf strip',
]
const round = (v: number) => Number(v.toFixed(4))
export function geometry(s: Settings) {
  const a = stock[s.paper],
    roll = rolls[s.paper],
    single = !!roll || s.paper === 'Custom'
  let [width, height] =
    roll ?? (single ? [s.width, s.height] : s.paper === 'A4' ? [210, 297] : [215.9, 279.4])
  if (roll && s.paper.includes('mm')) height = s.height
  if (s.landscape && !a) [width, height] = [height, width]
  const n = Number(s.count)
  let cols = single ? 1 : (a?.[0] ?? (n === 1 || n === 2 ? 1 : n === 30 ? 3 : n === 20 ? 4 : 2))
  let rows = single ? 1 : (a?.[1] ?? n / cols)
  if (!a && s.landscape && !single) [cols, rows] = [rows, cols]
  const dx = a ? (a[4] - a[2]) * 25.4 : single ? 0 : s.gap,
    dy = a || single ? 0 : s.gap
  const w = a ? a[2] * 25.4 : single ? width : (width - 2 * s.margin - (cols - 1) * dx) / cols
  const h = a ? a[3] * 25.4 : single ? height : (height - 2 * s.margin - (rows - 1) * dy) / rows
  const left = (width - cols * w - (cols - 1) * dx) / 2 + s.x,
    top = (height - rows * h - (rows - 1) * dy) / 2 + s.y
  if (
    ![width, height, w, h, left, top].every(Number.isFinite) ||
    Math.min(w, h) < 16 ||
    Math.max(width, height) > 400
  )
    throw Error('Choose a larger label or reduce margins and spacing.')
  if (
    left < -0.001 ||
    top < -0.001 ||
    left + cols * w + (cols - 1) * dx > width + 0.001 ||
    top + rows * h + (rows - 1) * dy > height + 0.001
  )
    throw Error('Alignment moves labels off the page.')
  return { width, height, w, h, cols, slots: cols * rows, left, top, dx, dy }
}
const escapeXml = (text: string) =>
  text
    .replace(/\p{Cc}/gu, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
function svg(w: number, h: number, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${round(w)}mm" height="${round(h)}mm" viewBox="0 0 ${round(w)} ${round(h)}"><rect width="${round(w)}" height="${round(h)}" fill="white"/>${body}</svg>`
}
// Estimate advances conservatively across Arial, native fallback fonts and emoji.
const advance = (char: string) =>
  /[ilI .,'·]/.test(char)
    ? 0.35
    : /[MWmw@]/.test(char) || char.charCodeAt(0) > 127
      ? 1.06
      : /[A-Z]/.test(char)
        ? 0.78
        : 0.63

function locationLines(location: string, width: number) {
  const words = location.trim().split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? line + ' ' + word : word
    if (
      line &&
      word !== '·' &&
      lines.length < 2 &&
      Array.from(next).reduce((sum, c) => sum + advance(c), 0) * 4 > width
    ) {
      lines.push(line)
      line = word
    } else line = next
  }
  return [...lines, line]
}

function draw(b: LabelBin, s: Settings, w: number, h: number, index: number) {
  const d = s.design,
    privateLabel = d === 'Privacy' || d === 'QR only'
  const color = s.mono ? '#000000' : /^#[a-f0-9]{6}$/i.test(b.color ?? '') ? b.color! : '#17604b'
  const pad = Math.min(w, h) * 0.055
  const labelCode = formatCode(b.code, b.codePrefix)
  const lines: [string, number][] = []
  let locationIndex = -1
  if (!privateLabel) {
    const icon = s.icon
      ? s.mono && /\p{Extended_Pictographic}/u.test(b.icon ?? '')
        ? '◆'
        : b.icon || '◆'
      : ''
    if (d === 'Moving') lines.push(['#' + (index + 1) + ' · ' + b.room, 1.2])
    if (s.name || icon)
      lines.push([
        [icon, s.name ? b.name : ''].filter(Boolean).join(' '),
        d === 'Large print' ? 1.9 : d === 'Shelf strip' ? 1.45 : 1.15,
      ])
    if (d !== 'Moving' && d !== 'Compact' && d !== 'Shelf strip') {
      locationIndex = lines.length
      lines.push([[s.room && b.room, s.zone && b.zoneLabel].filter(Boolean).join(' · '), 0.78])
    }
    if (d === 'Contents') {
      const choices = s.contents.split(',').map((t) => Number(t.trim()) - 1)
      const items = s.contents.trim()
        ? choices.map((i) => b.items?.[i]).filter((v): v is string => !!v)
        : b.items
      for (const item of items?.slice(0, 4) ?? []) lines.push([item, 0.72])
    }
    if (d === 'Moving' && s.fragile) lines.push(['FRAGILE', 1])
  }
  if (s.code) lines.push([labelCode, 0.85])
  const rows = lines.filter(([v]) => v)
  const vertical = h > w || s.qr === 'Top' || (privateLabel && w / h < 1.4)
  const W = w - 2 * pad,
    H = h - 2 * pad
  const { path, viewBoxSize } = qrSvgPath(binLink(labelCode), 4)
  const dot = 25.4 / Number(s.dpi)
  const limit = Math.min(
    W,
    H,
    rows.length
      ? vertical
        ? H * (privateLabel ? 0.8 : 0.51)
        : W * (d === 'Compact' ? 0.33 : privateLabel ? 0.62 : 0.46)
      : Infinity,
  )
  const modules = Math.floor((limit * s.size) / 100 / viewBoxSize / dot)
  if (modules < Math.ceil(0.32 / dot))
    throw Error('QR too small to scan reliably. Increase QR size or choose larger stock.')
  const q = modules * dot * viewBoxSize
  const right = s.qr === 'Right'
  const x = vertical || !rows.length ? (w - q) / 2 : right ? w - pad - q : pad
  let y = vertical && rows.length ? pad : (h - q) / 2
  const tw = vertical ? W : W - q - pad,
    th = vertical ? H - q - pad : H
  const tx = vertical ? w / 2 : right ? pad : pad * 2 + q
  const location = lines[locationIndex]
  if (location?.[0]) {
    const wrapped = locationLines(location[0], tw)
    rows.splice(
      rows.indexOf(location),
      1,
      ...wrapped.map((part): [string, number] => [part, wrapped.length > 1 ? 0.56 : location[1]]),
    )
  }
  const total = rows.reduce((sum, [, weight]) => sum + weight, 0)
  const font = Math.min(th / (total * 1.38), (Math.min(w, h) * 0.116 * s.font) / 100)
  const textHeight = font * total * 1.38
  const compactPortraitRoll = s.paper === '1 × 3.5 in' && h > w && rows.length > 0
  if (compactPortraitRoll) y = (h - (q + pad + textHeight)) / 2
  let ty = compactPortraitRoll
    ? y + q + pad
    : (vertical ? pad * 2 + q : pad) + (th - textHeight) / 2
  let out = `<path transform="translate(${x} ${y}) scale(${modules * dot})" fill="#000" d="${path}"/>`
  for (const [line, weight] of rows) {
    const chars = Array.from(line)
    const units = chars.reduce((n, c) => n + advance(c), 0)
    const target = font * weight
    const size = Math.min(
      target,
      Math.max(line === labelCode ? 0 : Math.min(target * 0.66, 4), tw / units),
    )
    let str = line
    if (units * size > tw + 0.001) {
      let used = 1
      str = ''
      for (const c of chars) {
        used += advance(c)
        if (used * size > tw) break
        str += c
      }
      str += '…'
    }
    out += `<text x="${tx}" y="${ty + size}" text-anchor="${vertical ? 'middle' : 'start'}" font-size="${size}" font-family="Arial" font-weight="${weight >= 0.85 ? 'bold' : 'normal'}" fill="${s.mono ? '#000' : '#111'}">${escapeXml(str)}</text>`
    ty += target * 1.38
  }
  if (d === 'Color coded') out += `<rect width="${w}" height="${pad * 0.8}" fill="${color}"/>`
  if (s.border || s.cuts)
    out += `<rect x=".15" y=".15" width="${w - 0.3}" height="${h - 0.3}" fill="none" stroke="${s.border ? color : s.mono ? '#000' : '#777'}" stroke-width=".25" ${s.border ? '' : 'stroke-dasharray="2 1"'}/>`
  return out
}
export function buildJob(bins: LabelBin[], s: Settings, copies: Record<string, number>): LabelJob {
  const { width, height, w, h, cols, slots, left, top, dx, dy } = geometry(s)
  const labels: string[] = [],
    pages: string[] = []
  const page = (body: string) => svg(width, height, body)
  const place = (i: number, body: string) =>
    `<g transform="translate(${round(left + (i % cols) * (w + dx))} ${round(top + Math.floor(i / cols) * (h + dy))})">${body}</g>`
  const skipped = new Set(
    s.skip
      .split(',')
      .filter((v) => v.trim())
      .map(Number),
  )
  if (slots > 1 && [...skipped].some((v) => !Number.isInteger(v) || v < 1 || v > slots))
    throw Error('Enter valid sheet positions separated by commas.')
  let pos = slots === 1 ? 0 : s.start - 1,
    body = '',
    test = ''
  for (const [index, b] of bins.entries()) {
    const count = copies[b.code] ?? 0
    if (!count) continue
    if (labels.length + count > 500) throw Error('Select up to 500 labels per batch.')
    const content = draw(b, s, w, h, index)
    const label = svg(w, h, content)
    for (let i = 0; i < count; i++) {
      while (!pages.length && slots > 1 && skipped.has(pos + 1)) pos++
      if (pos >= slots) {
        if (!body) throw Error('No unused positions remain on the first sheet.')
        pages.push(page(body))
        body = ''
        pos = 0
      }
      const placed = place(pos++, content)
      if (!test) test = page(placed)
      body += placed
      labels.push(label)
    }
  }
  if (!body) throw Error('Select at least one container.')
  pages.push(page(body))
  const calibration = page(
    Array.from({ length: slots }, (_, i) =>
      place(
        i,
        `<rect x=".2" y=".2" width="${w - 0.4}" height="${h - 0.4}" stroke="black" stroke-width=".2" fill="none"/><text x="3" y="7" font-size="4">${i + 1}</text><path d="M${w / 2 - 5} ${h / 2}h10m-5 -5v10" stroke="black" stroke-width=".2"/>`,
      ),
    ).join(''),
  )
  return {
    width,
    height,
    labelWidth: round(w),
    labelHeight: round(h),
    pages,
    labels,
    test,
    calibration,
    dpi: Number(s.dpi),
  }
}
