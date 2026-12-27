import { binLink } from './links'
import { formatCode } from './codes'
import { qrSvgMarkup } from './qr'

export type PrintableLabelBin = {
  code: string
  codePrefix?: string
  name: string
  room: string
  zoneLabel?: string | null
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildLabelSheetHtml(containers: PrintableLabelBin[]): string {
  const labels = containers.map((b) => {
    const code = formatCode(b.code, b.codePrefix)
    const qr = qrSvgMarkup(binLink(code), {
      size: 96,
      margin: 4,
      dark: '#17251e',
      light: '#ffffff',
    })
    const location = b.zoneLabel ? `${b.room} · ${b.zoneLabel}` : b.room
    return `<div style="border:1px dashed #888;padding:14px;min-height:120px;display:flex;align-items:center;gap:14px;break-inside:avoid;box-sizing:border-box">${qr}<div style="min-width:0"><b style="font-family:monospace;font-size:12px;letter-spacing:1px">${escapeHtml(code)}</b><h3 style="margin:6px 0 4px;font-size:15px">${escapeHtml(b.name)}</h3><p style="margin:0;font-size:12px;color:#56645f">${escapeHtml(location)}</p></div></div>`
  })

  return `<!doctype html><html><head><meta charset="utf-8" /></head><body style="font-family:Arial,sans-serif;margin:16px;display:grid;grid-template-columns:1fr 1fr;gap:12px">${labels.join('')}</body></html>`
}
