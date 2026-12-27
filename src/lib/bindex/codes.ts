const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'

export function normalizePrefix(input: string): string {
  return input.trim().replace(/-$/, '').toUpperCase()
}

export function isValidPrefix(input: string): boolean {
  return /^[A-Z0-9]{1,6}-?$/i.test(input.trim())
}

export function normalizeCode(input: string): string {
  const value = input
    .trim()
    .toUpperCase()
    .replace(/^[A-Z0-9]{1,6}-(?=[A-Z0-9]{4}$)/, '')
    .replace(/^BINDEX:\/\/BIN\//, '')
  return value.replace(/[^A-Z0-9]/g, '').slice(-4)
}

export function formatCode(code: string, prefix = 'BX'): string {
  return `${isValidPrefix(prefix) ? normalizePrefix(prefix) : 'BX'}-${normalizeCode(code)}`
}

export function generateCode(random = Math.random): string {
  return Array.from({ length: 4 }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join('')
}
