import { describe, it, expect } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import {
  airPrintPresets,
  buildJob,
  defaults,
  designs,
  papers,
  geometry,
} from '../../src/lib/bindex/labels'
import { quickJob, useLabelDesigner } from '../../src/lib/bindex/useLabelDesigner'
import { qrSvgPath } from '../../src/lib/bindex/qr'
import { binLink } from '../../src/lib/bindex/links'
const bin = { code: '4K9M', name: 'Camping gear', room: 'Garage', items: ['Tent', 'Radio'] }
const bins = [bin, { ...bin, name: 'Lights', room: 'Attic', code: '7T2P' }]
const copies = { '4K9M': 1 }
const svgDimensions = (svg: string) => {
  const viewBox = svg.match(/<svg\b[^>]*\bviewBox="0 0 ([\d.]+) ([\d.]+)"/)
  expect(viewBox).not.toBeNull()
  const background = svg.match(
    /<rect\b(?=[^>]*\bfill="white")(?=[^>]*\bwidth="([\d.]+)")(?=[^>]*\bheight="([\d.]+)")[^>]*\/>/,
  )
  expect(background).not.toBeNull()
  expect(Number(background?.[1])).toBe(Number(viewBox?.[1]))
  expect(Number(background?.[2])).toBe(Number(viewBox?.[2]))
}
const visibleText = (svg: string) =>
  [...svg.matchAll(/<text\b[^>]*>(.*?)<\/text>/g)]
    .map(([, text]) => text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
    .join(' ')
describe('Label designer', () => {
  it.each(airPrintPresets)('prepares one AirPrint label per page for $name', async ({ paper }) => {
    const storage = {
      async getItem() {
        return null
      },
      async setItem() {},
    }
    const { result } = renderHook(() => useLabelDesigner(bins, undefined, storage))
    await waitFor(() => expect(result.current.ready).toBe(true))
    act(() => result.current.patch('landscape', true))
    act(() => result.current.patch('paper', paper))
    const { job, settings } = result.current
    expect(settings).toMatchObject({ mono: true, landscape: false, cuts: false })
    const dimensions = {
      '1 × 3.5 in': [25.4, 88.9],
      '62 mm roll': [62, 100],
      '4 × 6 in': [101.6, 152.4],
    }
    expect([job?.width, job?.height]).toEqual(dimensions[paper])
    expect(job?.pages).toHaveLength(2)
  })

  it.each(['1', '2', '4', '6'])('fits names on large labels at %s per page', (count) => {
    for (const paper of ['Letter', 'A4']) {
      const job = buildJob([bin], { ...defaults, paper, count }, copies)
      expect(job.labels[0]).toContain(bin.name)
      expect(job.pages[0]).toContain(bin.name)
    }
  })
  it.each(['1', '2', '4', '6'])(
    'uses a full-page white background for Letter and A4 at %s per page',
    (count) => {
      for (const paper of ['Letter', 'A4']) {
        const job = buildJob([bin], { ...defaults, paper, count }, copies)
        for (const page of job.pages) svgDimensions(page)
        for (const label of job.labels) svgDimensions(label)
      }
    },
  )
  it.each(['1', '2', '4', '6'])(
    'keeps the complete location visible on labels and sheets at %s per page',
    (count) => {
      const locatedBin = { ...bin, room: 'Garage', zoneLabel: 'North rack · Shelf 2' }
      const location = 'Garage · North rack · Shelf 2'
      for (const paper of ['Letter', 'A4']) {
        const job = buildJob([locatedBin], { ...defaults, paper, count }, copies)
        expect(visibleText(job.labels[0])).toContain(location)
        expect(visibleText(job.pages[0])).toContain(location)
        expect(job.labels[0]).not.toContain('…')
        expect(job.pages[0]).not.toContain('…')
      }
    },
  )
  it('preserves real QR modules on every stock and design', () => {
    const path = qrSvgPath(binLink(bin.code), 4).path
    for (const paper of papers)
      for (const design of designs) {
        const job = buildJob([bin], { ...defaults, paper, design }, copies)
        expect(job.pages[0]).toContain(path)
        expect(job.labels[0]).toContain('BX-4K9M')
        expect(job.test).toEqual(job.pages[0])
        expect(job.calibration).not.toContain(path)
      }
  })
  it('paginates each sheet density and roll at physical size', () => {
    for (const count of ['1', '2', '4', '6', '8', '10', '20', '30']) {
      const job = buildJob(
        [bin],
        { ...defaults, count, paper: 'A4' },
        { '4K9M': Number(count) + 1 },
      )
      expect(job.pages).toHaveLength(2)
      expect(job.pages[0]).toContain('width="210mm" height="297mm"')
    }
    const roll = buildJob([bin], { ...defaults, paper: '4 × 6 in', dpi: '203' }, { '4K9M': 3 })
    expect(roll.pages).toHaveLength(3)
    expect(roll.width).toBe(101.6)
    expect(roll.height).toBe(152.4)
    const narrowRoll = buildJob([bin], { ...defaults, paper: '1 × 3.5 in' }, copies)
    expect(narrowRoll.width).toBe(25.4)
    expect(narrowRoll.height).toBe(88.9)
    expect(visibleText(narrowRoll.labels[0])).toContain('Camping gear')
  })
  it('centers the QR and text block on the portrait 1 × 3.5 in preset with padded spacing', () => {
    const settings = {
      ...defaults,
      paper: '1 × 3.5 in',
      room: false,
      zone: false,
    }
    const label = buildJob([bin], settings, copies).labels[0]
    const qr = label.match(/<path transform="translate\([\d.]+ ([\d.]+)\) scale\(([\d.]+)\)"/)
    const text = label.match(/<text\b[^>]*\by="([\d.]+)"[^>]*\bfont-size="([\d.]+)"/)
    expect(qr).not.toBeNull()
    expect(text).not.toBeNull()
    const qrTop = Number(qr?.[1])
    const qrSize = Number(qr?.[2]) * qrSvgPath(binLink(bin.code), 4).viewBoxSize
    const textTop = Number(text?.[1]) - Number(text?.[2])
    const pad = 25.4 * 0.055
    expect(textTop - qrTop - qrSize).toBeCloseTo(pad, 2)
  })
  it('skips used slots on the first page only and applies calibration offsets', () => {
    const s = { ...defaults, paper: 'Avery 5163', start: 8, skip: '9', x: 1, y: -1 }
    const job = buildJob([bin], s, { '4K9M': 12 })
    expect(job.pages).toHaveLength(2)
    expect(job.pages[0].match(/<g transform/g)).toHaveLength(2)
    expect(job.pages[1].match(/<g transform/g)).toHaveLength(10)
    expect(job.labelWidth).toBe(101.6)
    expect(geometry(s).top).toBeCloseTo(11.7)
    expect(job.calibration).toContain('translate(4.9688 11.7)')
  })
  it('keeps private text off labels and escapes untrusted names', () => {
    const b = { ...bin, name: '<img>&', color: '" onload="bad' }
    const label = buildJob([b], { ...defaults, design: 'Color coded' }, copies).labels[0]
    expect(label).toContain('&lt;img&gt;&amp;')
    expect(label).not.toContain('onload')
    const privacy = buildJob([bin], { ...defaults, design: 'Privacy' }, copies).pages[0]
    expect(privacy).not.toMatch(/Garage|Camping/)
    const contents = buildJob([bin], { ...defaults, design: 'Contents', contents: '2' }, copies)
      .pages[0]
    expect(contents).toContain('Radio')
    expect(contents).not.toContain('Tent')
  })
  it('rejects tiny QR, out-of-bounds and exhausted sheets', () => {
    expect(() =>
      buildJob([bin], { ...defaults, paper: 'Custom', width: 16, height: 16 }, copies),
    ).toThrow(/QR/)
    expect(() => buildJob([bin], { ...defaults, x: 10 }, copies)).toThrow(/off the page/)
    expect(() => buildJob([bin], { ...defaults, start: 10, skip: '10' }, copies)).toThrow(/unused/)
  })
  it('restores profiles and prints only the requested bin with saved copies', async () => {
    let value = ''
    const storage = {
      async getItem() {
        return value
      },
      async setItem(_: string, v: string) {
        value = v
      },
    }
    const { result } = renderHook(() => useLabelDesigner(bins, undefined, storage))
    await waitFor(() => expect(result.current.ready).toBe(true))
    act(() => result.current.patch('paper', '2 × 1 in'))
    act(() => result.current.patch('quantity', 2))
    act(() => result.current.save('Small'))
    act(() => result.current.selection.setRoom('Attic'))
    act(() => result.current.selection.select('visible'))
    expect(result.current.job?.labels).toHaveLength(2)
    expect(result.current.job?.labels[0]).toContain('Lights')
    act(() => result.current.patch('paper', 'Letter'))
    act(() => result.current.load('Small'))
    const job = await quickJob(bin, storage)
    expect(job.width).toBe(50.8)
    expect(job.pages).toHaveLength(2)
    expect(value).not.toContain('Camping')
    act(() => result.current.remove('Small'))
    expect(result.current.profiles).toEqual([])
  })
})

it('prints the account prefix in both the label text and its QR code', () => {
  const job = buildJob([{ ...bin, codePrefix: 'LA' }], defaults, copies)
  expect(job.labels[0]).toContain('LA-4K9M')
  expect(job.labels[0]).toContain(qrSvgPath(binLink('LA-4K9M'), 4).path)
})
