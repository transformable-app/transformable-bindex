import { formatCode } from './codes'

export const BINDEX_ORIGIN = 'https://bindex.formable.app'

/** Accept only bin codes and links issued for this app. */
export function parseBinCode(input: string): string | null {
  const raw = input.trim()
  const plain = /^(?:BX-)?([A-Z0-9]{4})$/i.exec(raw)
  if (plain) return plain[1].toUpperCase()
  try {
    const url = new URL(raw)
    if (url.username || url.password || url.search || url.hash) return null
    const path =
      url.protocol === 'bindex:' && url.hostname === 'bin'
        ? url.pathname
        : url.origin === BINDEX_ORIGIN && url.pathname.startsWith('/bin/')
          ? url.pathname.replace(/^\/bin(?=\/)/, '')
          : ''
    const match = /^\/BX-([A-Z0-9]{4})\/?$/i.exec(path)
    return match?.[1].toUpperCase() ?? null
  } catch {
    return null
  }
}

export function binLink(code: string): string {
  const parsed = parseBinCode(code)
  if (!parsed) throw new Error('Invalid bin code')
  return `${BINDEX_ORIGIN}/bin/${formatCode(parsed)}`
}
