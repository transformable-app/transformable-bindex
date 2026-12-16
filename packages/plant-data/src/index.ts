export {
  PLANT_FAMILIES,
  PLANTS_SEED,
  TASK_TEMPLATES_SEED,
  seedTrellisCatalog,
  type PlantFamilySeed,
  type PlantSeed,
  type TaskTemplateSeed,
} from '../../../src/lib/trellis/plantData'

export function parsePlantsCsv(csv: string): Array<Record<string, string>> {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length < 2) return []

  const splitRow = (row: string) => {
    const cells: string[] = []
    let current = ''
    let inQuotes = false
    for (let i = 0; i < row.length; i++) {
      const ch = row[i]
      if (ch === '"') {
        if (inQuotes && row[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim())
        current = ''
      } else {
        current += ch
      }
    }
    cells.push(current.trim())
    return cells
  }

  const headers = splitRow(lines[0])
  return lines.slice(1).map((line) => {
    const values = splitRow(line)
    return Object.fromEntries(headers.map((header, idx) => [header, values[idx] ?? '']))
  })
}
