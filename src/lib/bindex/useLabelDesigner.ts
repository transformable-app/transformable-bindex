import { formatCode } from './codes'
import { useEffect, useMemo, useState, useRef } from 'react'
import { buildJob, defaults, designs, papers, rolls, type LabelBin, type Settings } from './labels'
type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}
type Value = string | number | boolean
type Control = {
  key: keyof Settings
  label: string
  group: string
  value: Value
  options?: { value: string; label: string }[]
  min?: number
  max?: number
}
export const profileKey = 'bindex.labelProfiles.v1'
const counts = ['1', '2', '4', '6', '8', '10', '20', '30']
function fields(s: Settings) {
  const result: Control[] = []
  let group = 'Paper'
  function add(key: keyof Settings, label: string, choices?: string[], min?: number, max?: number) {
    result.push({
      key,
      label,
      group,
      value: s[key],
      options: choices?.map((value) => ({ value, label: value })),
      min,
      max,
    })
  }
  const plain = ['A4', 'Letter'].includes(s.paper),
    avery = s.paper.startsWith('Avery')
  add('paper', 'Paper or roll', papers)
  if (plain) {
    add('count', 'Labels per page', counts)
    add('margin', 'Margin (mm)', undefined, 0, 25)
    add('gap', 'Gap (mm)', undefined, 0, 10)
  }
  if (!avery) add('landscape', 'Rotate page')
  if (s.paper === 'Custom') add('width', 'Width (mm)', undefined, 16, 400)
  if (s.paper === 'Custom' || s.paper.includes('mm'))
    add('height', 'Length (mm)', undefined, 16, 400)
  add('dpi', 'Resolution (DPI)', ['203', '300'])
  add('quantity', 'Copies per selected bin', undefined, 1, 50)
  if (plain || avery) {
    group = 'Alignment'
    const slots = plain
      ? +s.count
      : ({ 'Avery 5160': 30, 'Avery 5162': 14, 'Avery 5163': 10, 'Avery 5164': 6 }[s.paper] ?? 1)
    if (slots > 1) {
      add('start', 'First position', undefined, 1, slots)
      add('skip', 'Skip positions on first sheet (e.g. 3,5)')
    }
    add('x', 'Horizontal offset (mm)', undefined, -10, 10)
    add('y', 'Vertical offset (mm)', undefined, -10, 10)
  }
  group = 'Appearance'
  add('design', 'Design', designs)
  add('mono', 'Monochrome')
  add('border', 'Border')
  add('cuts', 'Cut lines')
  add('size', 'QR size (%)', undefined, 50, 100)
  add('font', 'Text size (%)', undefined, 60, 170)
  if (!['Privacy', 'QR only'].includes(s.design)) {
    add('qr', 'QR position', ['Left', 'Right', 'Top'])
    add('name', 'Container name')
    add('icon', 'Container icon')
    if (!['Compact', 'Shelf strip', 'Moving'].includes(s.design)) {
      add('room', 'Room')
      add('zone', 'Zone')
    }
    if (s.design === 'Moving') add('fragile', 'Fragile')
    if (s.design === 'Contents') add('contents', 'Item numbers (e.g. 1,3 or blank for first four)')
  }
  add('code', 'Bin code')
  return result
}
function sanitize(raw: Partial<Settings> = {}) {
  const s = { ...defaults }
  for (const k of Object.keys(defaults) as (keyof Settings)[]) {
    const v = raw?.[k]
    if (typeof v === typeof defaults[k] && (typeof v !== 'number' || Number.isFinite(v)))
      Object.assign(s, { [k]: v })
  }
  for (const c of fields(s)) {
    if (
      (c.options && !c.options.some((o) => o.value === c.value)) ||
      (typeof c.value === 'number' && (c.value < c.min! || c.value > c.max!))
    )
      Object.assign(s, { [c.key]: defaults[c.key] })
  }
  return s
}
type State = { settings: Settings; profiles: Record<string, Settings> }
async function read(storage: Storage): Promise<State> {
  try {
    const data = JSON.parse((await storage.getItem(profileKey)) ?? '{}')
    return {
      settings: sanitize(data.settings),
      profiles: Object.fromEntries(
        Object.entries(data.profiles ?? {}).map(([name, v]) => [name, sanitize(v as Settings)]),
      ),
    }
  } catch {
    return { settings: defaults, profiles: {} }
  }
}
export async function quickJob(bin: LabelBin, storage: Storage) {
  const { settings } = await read(storage)
  return buildJob([bin], settings, { [bin.code]: settings.quantity })
}
export function useLabelDesigner(
  bins: LabelBin[],
  initialCode: string | undefined,
  storage: Storage,
) {
  const [state, setState] = useState<State>({ settings: defaults, profiles: {} })
  const { settings, profiles } = state
  const lastValid = useRef(defaults)
  const [ready, setReady] = useState(false)
  const [warning, warn] = useState('')
  const [search, setSearch] = useState(''),
    [room, setRoom] = useState('')
  const [overrides, setOverrides] = useState<Record<string, number>>({})
  useEffect(() => {
    let active = true
    void read(storage).then((data) => {
      if (active) {
        lastValid.current = data.settings
        setState(data)
        setReady(true)
      }
    })
    return () => {
      active = false
    }
  }, [storage])
  const copies = useMemo(
    () =>
      Object.fromEntries(
        bins.map((b) => [
          b.code,
          overrides[b.code] ?? (!initialCode || initialCode === b.code ? settings.quantity : 0),
        ]),
      ),
    [bins, initialCode, overrides, settings.quantity],
  )
  const result = useMemo(() => {
    if (!ready) return { job: null, error: null }
    try {
      return { job: buildJob(bins, settings, copies), error: null }
    } catch (e) {
      return { job: null, error: e instanceof Error ? e.message : 'Invalid labels' }
    }
  }, [bins, copies, settings, ready])
  useEffect(() => {
    if (!ready) return
    if (result.job) lastValid.current = settings
    void storage
      .setItem(profileKey, JSON.stringify({ settings: lastValid.current, profiles }))
      .catch(() => warn('Unable to save settings on this device.'))
  }, [settings, profiles, ready, storage, result.job])
  const visible = bins.filter(
    (b) =>
      (!room || b.room === room) &&
      [b.name, formatCode(b.code, b.codePrefix), b.room, b.zoneLabel, ...(b.items ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  function select(mode: 'all' | 'none' | 'recent' | 'visible') {
    const recent = [...bins]
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, 5)
    const selected = new Set(
      mode === 'all' ? bins : mode === 'none' ? [] : mode === 'recent' ? recent : visible,
    )
    setOverrides(
      Object.fromEntries(bins.map((b) => [b.code, selected.has(b) ? settings.quantity : 0])),
    )
  }
  function apply(next: Settings) {
    if (next.quantity !== settings.quantity)
      setOverrides(
        Object.fromEntries(
          Object.entries(copies).map(([code, n]) => [code, n ? next.quantity : 0]),
        ),
      )
    setState({ ...state, settings: next })
  }
  function patch(k: string, v: Value) {
    const next = { ...settings, [k]: v }
    if (k === 'paper' || k === 'count') Object.assign(next, { start: 1, skip: '', x: 0, y: 0 })
    if (k === 'paper')
      Object.assign(next, {
        mono: !!rolls[next.paper],
        cuts: ['Letter', 'A4'].includes(next.paper),
        landscape: false,
        height: rolls[next.paper]?.[1] ?? 50,
      })
    if (k === 'design') Object.assign(next, { code: v !== 'QR only', icon: v === 'Icon' })
    apply(sanitize(next))
  }
  return {
    settings,
    patch,
    controls: fields(settings),
    selection: {
      search,
      setSearch,
      room,
      setRoom,
      rooms: Array.from(new Set(bins.map((b) => b.room))),
      visible,
      copies,
      select,
      setCopies: (code: string, n: number) =>
        setOverrides((prev) => ({ ...prev, [code]: Math.max(0, Math.min(99, Math.floor(n))) })),
    },
    profiles: Object.keys(profiles),
    save: (name: string) => {
      if (result.job) setState({ ...state, profiles: { ...profiles, [name]: settings } })
    },
    load: (name: string) => apply(profiles[name]),
    remove: (name: string) => {
      const next = { ...profiles }
      delete next[name]
      setState({ ...state, profiles: next })
    },
    ready,
    job: result.job,
    error: result.error ?? warning,
  }
}
