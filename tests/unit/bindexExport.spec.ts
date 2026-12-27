import { strFromU8, unzipSync } from 'fflate'
import { expect, it } from 'vitest'
import { exportBins } from '@/lib/bindex/binExport'

const bin = { code: '001', name: 'Tools, "small"', room: 'A & B', zoneLabel: '📦' }
const bins = [
  { ...bin, items: [{ name: '=1+2', quantity: 3 }, { name: 'A\n<B>' }] },
  { ...bin, code: '002', items: [] },
]

it('quotes CSV fields, guards formulas, and retains empty bins', () => {
  const bytes = exportBins(bins, 'csv')
  expect([...bytes.slice(0, 3)]).toEqual([239, 187, 191])
  expect(strFromU8(bytes)).toContain(`"001","Tools, ""small""","A & B","📦","'=1+2",3\r\n`)
  expect(strFromU8(bytes)).toContain(
    '"A\n<B>",1\r\n"002","Tools, ""small""","A & B","📦","",""\r\n',
  )
})

it('writes valid XML with text codes, literal formulas and numeric quantities', () => {
  const files = unzipSync(exportBins(bins, 'xlsx'))
  const parse = (path: string) =>
    new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml')
  for (const path of Object.keys(files)) expect(parse(path).querySelector('parsererror')).toBeNull()
  const sheet = parse('xl/worksheets/sheet1.xml')
  expect(sheet.querySelector('f')).toBeNull()
  const rows = sheet.querySelectorAll('row')
  expect(rows).toHaveLength(4)
  expect([...rows[1].children].map((c) => c.textContent)).toEqual([
    '001',
    bin.name,
    bin.room,
    bin.zoneLabel,
    '=1+2',
    '3',
  ])
  expect(rows[1].querySelector('v')?.textContent).toBe('3')
  expect(rows[2].children[4].textContent).toBe('A\n<B>')
  expect(rows[2].children[5].querySelector('v')?.textContent).toBe('1')
  expect([...rows[3].children].map((cell) => cell.textContent)).toEqual([
    '002',
    bin.name,
    bin.room,
    bin.zoneLabel,
    '',
    '',
  ])
})

it('uses the account prefix in both spreadsheet formats', () => {
  const custom = [{ ...bins[0], code: '4K9M', codePrefix: 'LA' }]
  expect(strFromU8(exportBins(custom, 'csv'))).toContain('"LA-4K9M"')
  const files = unzipSync(exportBins(custom, 'xlsx'))
  expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain('LA-4K9M')
})

it.each([' +1', '-1', '@SUM(A1)', '\tvalue', '\rvalue', '\nvalue'])(
  'protects formula-like CSV fields %j in both bin and item names',
  (name) => {
    const csv = strFromU8(exportBins([{ ...bin, name, items: [{ name, quantity: 0 }] }], 'csv'))
    expect(csv).toContain(`"001","'${name}","A & B","📦","'${name}",0\r\n`)
  },
)
