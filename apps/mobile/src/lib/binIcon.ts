import { demoContainers } from '@web/lib/bindex/demoInventory'
import { isBinEmoji } from '@web/lib/bindex/emoji'
import type { Bin } from './InventoryContext'

const icons = ['📦', '◆', '●', '▤', '★', '▲', '▣', '✳', '⬟', '◉', '✚', '▦', '☀', '♥', '◈', '✿']

export function binIcon({ code, iconKey }: Pick<Bin, 'code' | 'iconKey'>): string {
  if (isBinEmoji(iconKey) || /^\p{Symbol}\uFE0F?$/u.test(iconKey)) return iconKey

  const sample = demoContainers.find((bin) => bin.code === code)
  if (sample) return sample.icon

  let hash = 0
  for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return icons[hash % icons.length]
}
