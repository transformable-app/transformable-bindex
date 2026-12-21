import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRequire } from 'node:module'
import { createQrCode, qrSvgMarkup, qrSvgPath } from '@/lib/bindex/qr'
import { buildLabelSheetHtml } from '@/lib/bindex/labelHtml'
import { PrintLabel } from '@/components/Bindex/PrintLabel'
import { GalleryWorkspace } from '@/components/Bindex/GalleryWorkspace'

const require = createRequire(import.meta.url)

describe('Bindex QR label printing (web & mobile)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('generates standard QR matrices matching node-qrcode byte-mode output', () => {
    const nodeQr = require('../../apps/mobile/node_modules/qrcode/lib/browser.js')
    for (const payload of ['BX-4K9M', 'BX-7T2P', 'BINDEX://BIN/3L8W', 'A'.repeat(40)]) {
      const ours = createQrCode(payload)
      const ref = nodeQr.create([{ data: payload, mode: 'byte' }], { errorCorrectionLevel: 'M' })
      expect(ours.version).toBe(ref.version)
      expect(ours.size).toBe(ref.modules.size)
      expect([...ours.modules]).toEqual([...ref.modules.data])
    }

    const { viewBoxSize, path } = qrSvgPath('BX-4K9M', 2)
    expect(viewBoxSize).toBe(25)
    expect(path.length).toBeGreaterThan(20)
    const svg = qrSvgMarkup('BX-4K9M')
    expect(svg).toContain('<svg ')
    expect(svg).toContain('<path d="')
    expect(svg).toContain('aria-label="QR code for BX-4K9M"')
  })

  it('renders a real QR SVG inside PrintLabel on web', () => {
    const { container } = render(
      React.createElement(PrintLabel, {
        code: '4K9M',
        name: 'Camping gear',
        room: 'Garage',
        zone: 'North rack',
      }),
    )
    expect(container.querySelector('.fake-qr')).toBeNull()
    const qr = screen.getByRole('img', {
      name: 'QR code for https://bindex.formable.app/bin/BX-4K9M',
    })
    expect(qr.tagName.toLowerCase()).toBe('svg')
    expect(qr.querySelector('path')?.getAttribute('d')).toBeTruthy()
    expect(container.textContent).toContain('BX-4K9M')
    expect(container.textContent).toContain('Camping gear')
    expect(container.textContent).toContain('Garage · North rack')
  })

  it('prints real QR codes from both Labels tab and single-container modal on web', async () => {
    vi.stubGlobal('matchMedia', () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const printSpy = vi.fn()
    vi.stubGlobal('print', printSpy)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ user: null }),
      }),
    )

    const { container } = render(React.createElement(GalleryWorkspace))
    const card = await screen.findByText('Camping gear')

    // Single-container modal print
    fireEvent.click(card)
    const singlePrintSheet = screen.getByTestId('single-print-label')
    expect(
      singlePrintSheet.querySelector(
        'svg[aria-label="QR code for https://bindex.formable.app/bin/BX-4K9M"] path',
      ),
    ).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Print label/i }))
    expect(printSpy).toHaveBeenCalledTimes(1)

    // Close modal and open Settings -> Print QR labels
    fireEvent.click(container.querySelector('.detail-modal .close') as HTMLElement)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: /Print QR labels/i }))

    expect(container.querySelector('.fake-qr')).toBeNull()
    expect(container.querySelectorAll('.label-grid .label-qr').length).toBe(6)
    expect(
      screen.getByRole('img', { name: 'QR code for https://bindex.formable.app/bin/BX-4K9M' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('img', { name: 'QR code for https://bindex.formable.app/bin/BX-7T2P' }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /^Print$/i }))
    expect(printSpy).toHaveBeenCalledTimes(2)
  })

  it('builds escaped QR SVG HTML for single or sheet labels on mobile without canvas', () => {
    const singleHtml = buildLabelSheetHtml([
      { code: '4K9M', name: 'Camping <Gear>', room: 'Garage', zoneLabel: 'North & West' },
    ])
    expect(singleHtml).toContain('<svg ')
    expect(singleHtml).toContain('aria-label="QR code for https://bindex.formable.app/bin/BX-4K9M"')
    expect(singleHtml).toContain('Camping &lt;Gear&gt;')
    expect(singleHtml).toContain('Garage · North &amp; West')

    const sheetHtml = buildLabelSheetHtml([
      { code: '4K9M', name: 'Camping gear', room: 'Garage', zoneLabel: 'North rack' },
      { code: '7T2P', name: 'Holiday decor', room: 'Attic', zoneLabel: '' },
    ])
    expect(sheetHtml).toContain('aria-label="QR code for https://bindex.formable.app/bin/BX-4K9M"')
    expect(sheetHtml).toContain('aria-label="QR code for https://bindex.formable.app/bin/BX-7T2P"')
    expect(sheetHtml).not.toContain('Attic · ')
  })
})
