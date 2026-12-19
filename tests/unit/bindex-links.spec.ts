import { describe, expect, it } from 'vitest'
import { binLink, parseBinCode } from '../../src/lib/bindex/links'
import { appleAssociation, androidAssociation } from '../../src/lib/bindex/associations'
import { buildLabelSheetHtml } from '../../src/lib/bindex/labelHtml'
import { qrSvgPath } from '../../src/lib/bindex/qr'

describe('Bindex QR links', () => {
  it('uses one canonical HTTPS URL and parses supported label formats', () => {
    const link = 'https://bindex.formable.app/bin/BX-4K9M'
    expect(binLink('4k9m')).toBe(link)
    for (const input of [link, link + '/', 'BX-4K9M', '4k9m', 'bindex://bin/BX-4K9M'])
      expect(parseBinCode(input)).toBe('4K9M')
  })
  it('rejects malformed codes, foreign links and unexpected paths', () => {
    for (const input of [
      'arbitrary4K9M',
      'BX-12345',
      '',
      'https://evil.test/bin/BX-4K9M',
      'https://bindex.formable.app/BX-4K9M',
      'https://bindex.formable.app/bin/BX-4K9M?x=1',
      'https://user@bindex.formable.app/bin/BX-4K9M',
      'http://bindex.formable.app/bin/BX-4K9M',
    ])
      expect(parseBinCode(input)).toBeNull()
    expect(() => binLink('invalid')).toThrow()
  })
  it('prints the URL with four modules of quiet zone and keeps human codes visible', () => {
    const url = binLink('4K9M')
    const html = buildLabelSheetHtml([{ code: '4K9M', name: '<Bin>', room: 'Room' }])
    expect(html).toContain(url)
    expect(html).toContain('BX-4K9M')
    expect(html).toContain('&lt;Bin&gt;')
    const { viewBoxSize, path } = qrSvgPath(url, 4)
    expect(viewBoxSize).toBeGreaterThan(29)
    expect(path).toContain('M4 4')
  })
  it('serves associations only with valid explicit public signing identifiers', () => {
    expect(appleAssociation(undefined)).toBeNull()
    expect(appleAssociation('invalid')).toBeNull()
    expect(
      appleAssociation('ABCDEFGHIJ.app.transformable.bindex')?.applinks.details[0].paths,
    ).toEqual(['/bin/*'])
    expect(androidAssociation(undefined)).toBeNull()
    expect(androidAssociation('invalid')).toBeNull()
    const fingerprint = Array(32).fill('AB').join(':')
    expect(androidAssociation(fingerprint)?.[0].target.sha256_cert_fingerprints).toEqual([
      fingerprint,
    ])
  })
})
