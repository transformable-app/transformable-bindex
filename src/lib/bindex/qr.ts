// Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte mode, EC Level M, Versions 1–40).
// Works identically in Next.js (SSR/browser), React Native (Hermes), and Node without DOM or canvas.

const CODEWORDS_COUNT = [
  0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655, 733, 815, 901, 991,
  1085, 1156, 1258, 1364, 1474, 1588, 1706, 1828, 1921, 2051, 2185, 2323, 2465, 2611, 2761, 2876,
  3034, 3196, 3362, 3532, 3706,
]

// Error Correction Level M tables (index = version - 1)
const EC_BLOCKS_M = [
  1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26,
  28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
]

const EC_CODEWORDS_M = [
  10, 16, 26, 36, 48, 64, 72, 88, 110, 130, 150, 176, 198, 216, 240, 280, 308, 338, 364, 416, 442,
  476, 504, 560, 588, 644, 700, 728, 784, 812, 868, 924, 980, 1036, 1064, 1120, 1204, 1260, 1316,
  1372,
]

// EC Level M format indicator bits = 0 (L=1, M=0, Q=3, H=2)
const EC_LEVEL_M_BITS = 0

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)

;(() => {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]
  }
})()

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function polyMul(p1: Uint8Array, p2: Uint8Array): Uint8Array {
  const res = new Uint8Array(p1.length + p2.length - 1)
  for (let i = 0; i < p1.length; i++) {
    for (let j = 0; j < p2.length; j++) {
      res[i + j] ^= gfMul(p1[i], p2[j])
    }
  }
  return res
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    poly = polyMul(poly, new Uint8Array([1, GF_EXP[i]]))
  }
  return poly
}

function rsEncode(data: Uint8Array, ecLength: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLength)
  const res = new Uint8Array(ecLength)
  const buf = new Uint8Array(data.length + ecLength)
  buf.set(data)

  for (let i = 0; i < data.length; i++) {
    const coef = buf[i]
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        buf[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }

  res.set(buf.subarray(data.length))
  return res
}

function toUtf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text)
  }
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i)
    if (code < 0x80) {
      bytes.push(code)
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(++i)
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff))
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    }
  }
  return new Uint8Array(bytes)
}

function getBCHDigit(data: number): number {
  let digit = 0
  let value = data >>> 0
  while (value !== 0) {
    digit++
    value >>>= 1
  }
  return digit
}

const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1)
const G15_BCH = getBCHDigit(G15)

function getFormatBits(mask: number): number {
  const data = (EC_LEVEL_M_BITS << 3) | mask
  let d = data << 10
  while (getBCHDigit(d) - G15_BCH >= 0) {
    d ^= G15 << (getBCHDigit(d) - G15_BCH)
  }
  return ((data << 10) | d) ^ G15_MASK
}

const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1
const G18_BCH = getBCHDigit(G18)

function getVersionBits(version: number): number {
  let d = version << 12
  while (getBCHDigit(d) - G18_BCH >= 0) {
    d ^= G18 << (getBCHDigit(d) - G18_BCH)
  }
  return (version << 12) | d
}

function getAlignmentPositions(version: number): number[][] {
  if (version === 1) return []
  const posCount = Math.floor(version / 7) + 2
  const size = version * 4 + 17
  const intervals = size === 145 ? 26 : Math.ceil((size - 13) / (2 * posCount - 2)) * 2
  const positions = [size - 7]
  for (let i = 1; i < posCount - 1; i++) {
    positions[i] = positions[i - 1] - intervals
  }
  positions.push(6)
  positions.reverse()

  const coords: number[][] = []
  for (let i = 0; i < positions.length; i++) {
    for (let j = 0; j < positions.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === positions.length - 1) ||
        (i === positions.length - 1 && j === 0)
      ) {
        continue
      }
      coords.push([positions[i], positions[j]])
    }
  }
  return coords
}

function getMaskAt(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0
    case 1:
      return row % 2 === 0
    case 2:
      return col % 3 === 0
    case 3:
      return (row + col) % 3 === 0
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0
    case 7:
      return (((row * col) % 3) + ((row + col) % 2)) % 2 === 0
    default:
      return false
  }
}

class BitMatrix {
  readonly size: number
  readonly data: Uint8Array
  readonly reserved: Uint8Array

  constructor(size: number) {
    this.size = size
    this.data = new Uint8Array(size * size)
    this.reserved = new Uint8Array(size * size)
  }

  get(row: number, col: number): number {
    return this.data[row * this.size + col]
  }

  set(row: number, col: number, dark: boolean, reserve = false): void {
    const idx = row * this.size + col
    this.data[idx] = dark ? 1 : 0
    if (reserve) this.reserved[idx] = 1
  }

  xor(row: number, col: number, dark: boolean): void {
    if (dark) {
      this.data[row * this.size + col] ^= 1
    }
  }

  isReserved(row: number, col: number): boolean {
    return this.reserved[row * this.size + col] === 1
  }
}

function penaltyScore(matrix: BitMatrix): number {
  const size = matrix.size
  let points = 0

  // N1: 5+ consecutive same-color modules
  for (let row = 0; row < size; row++) {
    let sameRow = 0
    let sameCol = 0
    let lastRow = -1
    let lastCol = -1
    for (let col = 0; col < size; col++) {
      const mRow = matrix.get(row, col)
      if (mRow === lastRow) sameRow++
      else {
        if (sameRow >= 5) points += 3 + (sameRow - 5)
        lastRow = mRow
        sameRow = 1
      }

      const mCol = matrix.get(col, row)
      if (mCol === lastCol) sameCol++
      else {
        if (sameCol >= 5) points += 3 + (sameCol - 5)
        lastCol = mCol
        sameCol = 1
      }
    }
    if (sameRow >= 5) points += 3 + (sameRow - 5)
    if (sameCol >= 5) points += 3 + (sameCol - 5)
  }

  // N2: 2x2 same-color blocks
  for (let row = 0; row < size - 1; row++) {
    for (let col = 0; col < size - 1; col++) {
      const sum =
        matrix.get(row, col) +
        matrix.get(row, col + 1) +
        matrix.get(row + 1, col) +
        matrix.get(row + 1, col + 1)
      if (sum === 0 || sum === 4) points += 3
    }
  }

  // N3: finder-like 1:1:3:1:1 ratio preceded/followed by 4 light modules
  for (let row = 0; row < size; row++) {
    let bitsRow = 0
    let bitsCol = 0
    for (let col = 0; col < size; col++) {
      bitsRow = ((bitsRow << 1) & 0x7ff) | matrix.get(row, col)
      if (col >= 10 && (bitsRow === 0x5d0 || bitsRow === 0x05d)) points += 40

      bitsCol = ((bitsCol << 1) & 0x7ff) | matrix.get(col, row)
      if (col >= 10 && (bitsCol === 0x5d0 || bitsCol === 0x05d)) points += 40
    }
  }

  // N4: dark module ratio deviation from 50%
  let darkCount = 0
  const total = matrix.data.length
  for (let i = 0; i < total; i++) darkCount += matrix.data[i]
  const k = Math.abs(Math.ceil((darkCount * 100) / total / 5) - 10)
  points += k * 10

  return points
}

function setupFinderPatterns(matrix: BitMatrix): void {
  const size = matrix.size
  const positions = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ]
  for (const [row, col] of positions) {
    for (let r = -1; r <= 7; r++) {
      if (row + r < 0 || row + r >= size) continue
      for (let c = -1; c <= 7; c++) {
        if (col + c < 0 || col + c >= size) continue
        const dark =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        matrix.set(row + r, col + c, dark, true)
      }
    }
  }
}

function setupTimingPatterns(matrix: BitMatrix): void {
  const size = matrix.size
  for (let r = 8; r < size - 8; r++) {
    const dark = r % 2 === 0
    matrix.set(r, 6, dark, true)
    matrix.set(6, r, dark, true)
  }
}

function setupAlignmentPatterns(matrix: BitMatrix, version: number): void {
  for (const [row, col] of getAlignmentPositions(version)) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dark = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0)
        matrix.set(row + r, col + c, dark, true)
      }
    }
  }
}

function setupFormatInfo(matrix: BitMatrix, mask: number): void {
  const size = matrix.size
  const bits = getFormatBits(mask)
  for (let i = 0; i < 15; i++) {
    const dark = ((bits >> i) & 1) === 1
    if (i < 6) matrix.set(i, 8, dark, true)
    else if (i < 8) matrix.set(i + 1, 8, dark, true)
    else matrix.set(size - 15 + i, 8, dark, true)

    if (i < 8) matrix.set(8, size - i - 1, dark, true)
    else if (i < 9) matrix.set(8, 15 - i, dark, true)
    else matrix.set(8, 15 - i - 1, dark, true)
  }
  matrix.set(size - 8, 8, true, true)
}

function setupVersionInfo(matrix: BitMatrix, version: number): void {
  if (version < 7) return
  const size = matrix.size
  const bits = getVersionBits(version)
  for (let i = 0; i < 18; i++) {
    const row = Math.floor(i / 3)
    const col = (i % 3) + size - 11
    const dark = ((bits >> i) & 1) === 1
    matrix.set(row, col, dark, true)
    matrix.set(col, row, dark, true)
  }
}

function placeData(matrix: BitMatrix, codewords: Uint8Array): void {
  const size = matrix.size
  let dir = -1
  let row = size - 1
  let bitIdx = 7
  let byteIdx = 0

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--
    while (true) {
      for (let c = 0; c < 2; c++) {
        if (!matrix.isReserved(row, col - c)) {
          let dark = false
          if (byteIdx < codewords.length) {
            dark = ((codewords[byteIdx] >>> bitIdx) & 1) === 1
          }
          matrix.set(row, col - c, dark)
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
}

function applyMask(matrix: BitMatrix, mask: number): void {
  const size = matrix.size
  for (let col = 0; col < size; col++) {
    for (let row = 0; row < size; row++) {
      if (!matrix.isReserved(row, col)) {
        matrix.xor(row, col, getMaskAt(mask, row, col))
      }
    }
  }
}

export type QrMatrix = {
  version: number
  size: number
  modules: Uint8Array
}

export function createQrCode(text: string): QrMatrix {
  if (!text) throw new Error('QR input text is required')
  const bytes = toUtf8Bytes(text)

  let version = 0
  for (let v = 1; v <= 40; v++) {
    const totalCodewords = CODEWORDS_COUNT[v]
    const ecTotalCodewords = EC_CODEWORDS_M[v - 1]
    const dataBits = (totalCodewords - ecTotalCodewords) * 8
    const headerBits = 4 + (v < 10 ? 8 : 16)
    if (headerBits + bytes.length * 8 <= dataBits) {
      version = v
      break
    }
  }
  if (!version) throw new Error('QR input text exceeds maximum capacity')

  const totalCodewords = CODEWORDS_COUNT[version]
  const ecTotalCodewords = EC_CODEWORDS_M[version - 1]
  const dataCodewordsCount = totalCodewords - ecTotalCodewords
  const dataTotalBits = dataCodewordsCount * 8

  // Build bit stream
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }

  pushBits(0b0100, 4) // Byte mode
  pushBits(bytes.length, version < 10 ? 8 : 16)
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8)

  const terminatorLen = Math.min(4, dataTotalBits - bits.length)
  for (let i = 0; i < terminatorLen; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataBytes = new Uint8Array(dataCodewordsCount)
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]
    dataBytes[i] = b
  }
  for (let i = bits.length / 8, padIdx = 0; i < dataCodewordsCount; i++, padIdx++) {
    dataBytes[i] = padIdx % 2 === 0 ? 0xec : 0x11
  }

  // Error correction + interleaving
  const blocksCount = EC_BLOCKS_M[version - 1]
  const blocksInGroup2 = totalCodewords % blocksCount
  const blocksInGroup1 = blocksCount - blocksInGroup2
  const dataSize1 = Math.floor(dataCodewordsCount / blocksCount)
  const dataSize2 = dataSize1 + 1
  const ecSize = Math.floor(totalCodewords / blocksCount) - dataSize1

  const dcBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (let b = 0; b < blocksCount; b++) {
    const size = b < blocksInGroup1 ? dataSize1 : dataSize2
    const chunk = dataBytes.subarray(offset, offset + size)
    dcBlocks.push(chunk)
    ecBlocks.push(rsEncode(chunk, ecSize))
    offset += size
  }

  const codewords = new Uint8Array(totalCodewords)
  let cwIdx = 0
  const maxDataSize = blocksInGroup2 > 0 ? dataSize2 : dataSize1
  for (let i = 0; i < maxDataSize; i++) {
    for (let b = 0; b < blocksCount; b++) {
      if (i < dcBlocks[b].length) codewords[cwIdx++] = dcBlocks[b][i]
    }
  }
  for (let i = 0; i < ecSize; i++) {
    for (let b = 0; b < blocksCount; b++) {
      codewords[cwIdx++] = ecBlocks[b][i]
    }
  }

  // Matrix layout + optimal mask selection
  const matrixSize = version * 4 + 17
  const matrix = new BitMatrix(matrixSize)
  setupFinderPatterns(matrix)
  setupTimingPatterns(matrix)
  setupAlignmentPatterns(matrix, version)
  setupFormatInfo(matrix, 0)
  setupVersionInfo(matrix, version)
  placeData(matrix, codewords)

  let bestMask = 0
  let lowestPenalty = Infinity
  for (let mask = 0; mask < 8; mask++) {
    setupFormatInfo(matrix, mask)
    applyMask(matrix, mask)
    const penalty = penaltyScore(matrix)
    applyMask(matrix, mask)
    if (penalty < lowestPenalty) {
      lowestPenalty = penalty
      bestMask = mask
    }
  }

  applyMask(matrix, bestMask)
  setupFormatInfo(matrix, bestMask)

  return { version, size: matrixSize, modules: matrix.data }
}

export function qrSvgPath(text: string, margin = 2): { viewBoxSize: number; path: string } {
  const { size, modules } = createQrCode(text)
  const viewBoxSize = size + margin * 2
  const parts: string[] = []

  for (let row = 0; row < size; row++) {
    let col = 0
    while (col < size) {
      if (modules[row * size + col]) {
        const start = col
        while (col < size && modules[row * size + col]) col++
        const len = col - start
        parts.push(`M${start + margin} ${row + margin}h${len}v1h-${len}z`)
      } else {
        col++
      }
    }
  }

  return { viewBoxSize, path: parts.join('') }
}

export function qrSvgMarkup(
  text: string,
  options: { size?: number; margin?: number; dark?: string; light?: string } = {},
): string {
  const size = options.size ?? 96
  const margin = options.margin ?? 2
  const dark = options.dark ?? '#17251e'
  const light = options.light ?? '#ffffff'
  const { viewBoxSize, path } = qrSvgPath(text, margin)

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" shape-rendering="crispEdges" role="img" aria-label="QR code for ${text.replace(/"/g, '&quot;')}"><rect width="${viewBoxSize}" height="${viewBoxSize}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`
}
