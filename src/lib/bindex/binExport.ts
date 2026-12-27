import { formatCode } from './codes'
import { strToU8, zipSync } from 'fflate'

type ExportBin = {
  code: string
  codePrefix?: string
  name: string
  room: string
  zoneLabel: string
  items: { name: string; quantity?: number | null }[]
}
type Row = (string | number)[]

export function exportBins(bins: ExportBin[], format: 'csv' | 'xlsx'): Uint8Array {
  const rows: Row[] = [['Bin code', 'Bin name', 'Room', 'Zone', 'Item', 'Quantity']]
  for (const bin of bins) {
    const fields = [
      bin.codePrefix ? formatCode(bin.code, bin.codePrefix) : bin.code,
      bin.name,
      bin.room,
      bin.zoneLabel,
    ]
    if (!bin.items.length) rows.push([...fields, '', ''])
    for (const item of bin.items) rows.push([...fields, item.name, item.quantity ?? 1])
  }
  if (format === 'xlsx') return workbook(rows)
  return strToU8('\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n')
}

function csvCell(value: string | number) {
  if (typeof value === 'number') return value
  // Quoting alone doesn't prevent spreadsheet programs from evaluating formulas.
  const prefix = /^(?:[\t\r\n]|\s*[=+@-])/.test(value) ? "'" : ''
  return '"' + prefix + value.replaceAll('"', '""') + '"'
}

function cell(value: string | number) {
  if (typeof value === 'number') return `<c><v>${value}</v></c>`
  const text = value
    .replace(/_x[0-9a-f]{4}_/gi, (match) => '_x005F_' + match.slice(1))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\r', '&#13;')
  return `<c t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`
}

function workbook(rows: Row[]) {
  const base = 'http://schemas.openxmlformats.org'
  const sheet = base + '/spreadsheetml/2006/main'
  const rel = base + '/officeDocument/2006/relationships'
  const relationship = (type: string, target: string) =>
    strToU8(
      `<Relationships xmlns="${base}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`,
    )
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  const data = rows.map((row) => `<row>${row.map(cell).join('')}</row>`).join('')
  return zipSync({
    '[Content_Types].xml': strToU8(`<Types xmlns="${base}/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}.worksheet+xml"/>
    </Types>`),
    '_rels/.rels': relationship('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="Bins" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': relationship('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="${sheet}">
      <cols><col min="1" max="5" width="24" customWidth="1"/><col min="6" max="6" width="12" customWidth="1"/></cols>
      <sheetData>${data}</sheetData><autoFilter ref="A1:F${rows.length}"/>
    </worksheet>`),
  })
}
