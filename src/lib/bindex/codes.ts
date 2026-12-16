const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'

export function normalizeCode(input: string): string {
  const value = input.trim().toUpperCase().replace(/^BX-/, '').replace(/^BINDEX:\/\/BIN\//, '')
  return value.replace(/[^A-Z0-9]/g, '').slice(-4)
}

export function formatCode(code: string, prefix = 'BX'): string {
  return `${prefix.toUpperCase()}-${normalizeCode(code)}`
}

export function generateCode(random = Math.random): string {
  return Array.from({ length: 4 }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join('')
}
