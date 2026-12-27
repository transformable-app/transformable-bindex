import { formatCode } from './codes'

export const BINDEX_ORIGIN = 'https://bindex.formable.app'

/** Accept only bin codes and links issued for this app. */
function parseLabel(input: string) {
  const raw = input.trim()
  const plain = /^(?:([A-Z0-9]{1,6})-)?([A-Z0-9]{4})$/i.exec(raw)
  if (plain) return plain
  try {
    const url = new URL(raw)
    if (url.username || url.password || url.search || url.hash) return null
    const path =
      url.protocol === 'bindex:' && url.hostname === 'bin'
        ? url.pathname
        : url.origin === BINDEX_ORIGIN && url.pathname.startsWith('/bin/')
          ? url.pathname.replace(/^\/bin(?=\/)/, '')
          : ''
    return /^\/([A-Z0-9]{1,6})-([A-Z0-9]{4})\/?$/i.exec(path)
  } catch {
    return null
  }
}

export function parseBinCode(input: string): string | null {
  return parseLabel(input)?.[2].toUpperCase() ?? null
}

export function binLink(code: string): string {
  const parsed = parseLabel(code)
  if (!parsed) throw new Error('Invalid bin code')
  return `${BINDEX_ORIGIN}/bin/${formatCode(parsed[2], parsed[1])}`
}
