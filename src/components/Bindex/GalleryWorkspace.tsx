'use client'

import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'
import {
  LogIn,
  LogOut,
  UserPlus,
  RotateCw,
  Save,
  Trash2,
  Archive,
  Boxes,
  Check,
  ChevronRight,
  Download,
  Home,
  MapPin,
  Plus,
  Printer,
  Search,
  Settings,
  X,
} from 'lucide-react'
import { isBinEmoji, isChecklistEmoji } from '@/lib/bindex/emoji'
import { exportBins } from '@/lib/bindex/binExport'
import { demoContainers, demoRooms } from '@/lib/bindex/demoInventory'
import { AccountDialog } from './AccountDialog'
import { api, ref, homePath, type Account, type Inventory } from './account'
import { parseBinCode } from '@/lib/bindex/links'
import { formatCode, generateCode, isValidPrefix, normalizePrefix } from '@/lib/bindex/codes'
import { PrintLabel } from './PrintLabel'
import { LabelDesigner } from './LabelDesigner'
import { quickPrint, hasSavedLabels } from './labelOutput'
import type { Home as HomeDoc, Room, Checklist } from '@/payload-types'
import { FREE_MAX_CONTAINERS } from '@/lib/bindex/pricing'
import './gallery.css'

type Bin = (typeof demoContainers)[number] & { createdAt?: string }
type Appearance = 'light' | 'dark' | 'system'
const tabs = ['Home', 'Rooms', 'Scan', 'Checklists', 'Settings']

function EmojiOptions() {
  return (
    <div aria-label="Emoji choices" className="bin-emoji-options">
      {[
        '📦',
        '🏠',
        '👕',
        '👟',
        '📚',
        '🧸',
        '🛠️',
        '🎮',
        '🎄',
        '🧺',
        '🧳',
        '🪴',
        '🐾',
        '💡',
        '🎁',
        '🪑',
      ].map((e) => (
        <button
          key={e}
          type="button"
          aria-label={e}
          className="bin-emoji-option"
          onClick={(ev) => {
            const input = ev.currentTarget.parentElement?.parentElement?.querySelector(
              'input[name="iconKey"]',
            ) as HTMLInputElement | null
            if (input) {
              input.value = e
              input.dispatchEvent(new Event('input', { bubbles: true }))
            }
          }}
        >
          {e}
        </button>
      ))}
    </div>
  )
}
export function GalleryWorkspace({ linkedCode }: { linkedCode?: string } = {}) {
  const [appearanceReady, setAppearanceReady] = useState(false)
  const [appearance, setAppearance] = useState<Appearance>('system')
  useEffect(() => {
    try {
      const saved = localStorage.getItem('bindex-theme')
      if (saved === 'light' || saved === 'dark') setAppearance(saved)
    } catch {
      /* Keep the system preference when storage is unavailable. */
    }
    setAppearanceReady(true)
  }, [])
  useEffect(() => {
    if (!appearanceReady) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const theme = appearance === 'system' ? (media.matches ? 'dark' : 'light') : appearance
      document.documentElement.dataset.theme = theme
      document.documentElement.style.colorScheme = theme
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [appearance, appearanceReady])
  function changeAppearance(value: Appearance) {
    try {
      if (value === 'system') localStorage.removeItem('bindex-theme')
      else localStorage.setItem('bindex-theme', value)
    } catch {
      /* The selection still applies for this session. */
    }
    setAppearance(value)
  }
  const [bins, setBins] = useState<Bin[]>(demoContainers)
  const [tab, setTab] = useState('Home')
  const [designing, setDesigning] = useState(false)
  const [designerCode, setDesignerCode] = useState<string | undefined>()
  const [manageChecklists, setManageChecklists] = useState(false)
  const [room, setRoom] = useState('All rooms')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Bin | null>(null)
  const [adding, setAdding] = useState(false)
  const [sampleLists, setSampleLists] = useState<
    {
      id: string
      title: string
      emoji?: string
      entries: {
        emoji?: string | null
        container?: string
        title?: string | null
        checked: boolean
      }[]
    }[]
  >([])
  const [scanCode, setScanCode] = useState('')
  const [user, setUser] = useState<Account | null | undefined>()
  const [panel, setPanel] = useState<'signup' | 'login' | null>(null)
  const [snapshot, setSnapshot] = useState<Inventory | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [prefixDraft, setPrefixDraft] = useState('BX')
  const codePrefix = user?.codePrefix || 'BX'
  const [limit, setLimit] = useState<number | null>(FREE_MAX_CONTAINERS)
  const showingSamples = !user
  const atLimit = limit !== null && bins.length >= limit
  const activeBin = snapshot?.containers.find((b) => b.code === selected?.code)
  const [sampleRooms, setSampleRooms] = useState(demoRooms)
  const savedRooms = snapshot?.rooms.map((r) => r.name) ?? []
  const rooms = showingSamples
    ? [...new Set([...savedRooms, ...sampleRooms, ...bins.map((b) => b.room)])]
    : savedRooms
  const homeName = snapshot?.home.name ?? 'My Home'
  const [homes, setHomes] = useState<HomeDoc[]>([])
  async function loadHome(account: Account, preferred?: string) {
    const { docs } = await api<{ docs: HomeDoc[] }>('mobile/v1/homes')
    const key = 'bindex:home:' + account.id
    try {
      preferred ??= localStorage.getItem(key) ?? undefined
    } catch {}
    const home = docs.find((h) => h.id === preferred) ?? docs[0]
    const next = home ? await api<Inventory>(homePath(home.id)) : null
    setHomes(docs)
    if (home)
      try {
        localStorage.setItem(key, home.id)
      } catch {}
    return next
  }
  async function inventory() {
    return snapshot ? api<Inventory>(homePath(snapshot.home.id)) : user ? loadHome(user) : null
  }
  function changeHome(action: 'switch' | 'create' | 'rename' | 'delete', id?: string) {
    if (!user) return
    void save(async () => {
      if (action === 'delete' && snapshot) {
        if (
          !window.confirm(
            'Permanently delete “' +
              homeName +
              '” and all its rooms, bins, items and checklists? This cannot be undone.',
          )
        )
          return
        await api('homes/' + snapshot.home.id, undefined, 'DELETE')
        showInventory(null)
      }
      if (action === 'create' || action === 'rename') {
        const name = window
          .prompt(
            action === 'create' ? 'New home name' : 'Rename home',
            action === 'create' ? '' : homeName,
          )
          ?.trim()
        if (!name) return
        const result =
          action === 'create'
            ? await api<{ doc: HomeDoc }>('homes', { name, user: user.id, codePrefix: 'BX' })
            : await api<{ doc: HomeDoc }>('homes/' + snapshot?.home.id, { name }, 'PATCH')
        id = result.doc.id
      }
      const next = await loadHome(user, id)
      setSelected(null)
      setRoom('All rooms')
      setQuery('')
      setScanCode('')
      setAdding(false)
      showInventory(next)
    })
  }
  function showInventory(next: Inventory | null) {
    setDesigning(false)
    setDesignerCode(undefined)
    setSnapshot(next)
    const containers = next?.containers ?? []
    if (!containers.length) {
      setBins([])
      return
    }
    setBins(
      containers.map((b) => ({
        name: b.name,
        createdAt: b.createdAt,
        code: b.code,
        zone: b.zoneLabel ?? '',
        color: b.colorHex || '#317863',
        icon: isBinEmoji(b.iconKey)
          ? b.iconKey
          : (demoContainers.find((sample) => sample.code === b.code)?.icon ?? '▦'),
        room: next?.rooms.find((r) => r.id === ref(b.room ?? ''))?.name ?? 'Unassigned',
        items: next?.items.filter((i) => ref(i.container) === b.id).map((i) => i.name) ?? [],
      })),
    )
  }

  useEffect(() => {
    let active = true
    async function load() {
      const { user: account } = await api<{ user: Account | null }>('users/me')
      if (!active) return
      const plan = account
        ? await api<{ limit: number | null }>('mobile/v1/inventory/start', {})
        : null
      const next = account ? await loadHome(account) : null
      if (active && plan) setLimit(plan.limit)
      if (!active) return
      if (account) showInventory(next)
      setUser(account ?? null)
      setPrefixDraft(account?.codePrefix || 'BX')
      const query = new URLSearchParams(window.location.search)
      if (!account && query.get('upgrade') === 'lifetime') setPanel('login')
      else if (!account && query.get('signup') === 'free') setPanel('signup')
    }
    void load().catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load your account.')
    })
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    if (!linkedCode || user === undefined) return
    if (!user) {
      setPanel('login')
      return
    }
    if (!snapshot) return
    const match = bins.find((bin) => parseBinCode(bin.code) === linkedCode)
    if (match) setSelected(match)
    else setError('This bin is not available in your inventory.')
  }, [linkedCode, user, snapshot, bins])
  async function save(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }
  function manageRoom(name: string, next: string | null) {
    void save(async () => {
      if (showingSamples) {
        setSampleRooms((rs) =>
          next === null
            ? rs.filter((r) => r !== name)
            : name
              ? rs.map((r) => (r === name ? next : r))
              : [...rs, next],
        )
        setBins((bs) => bs.map((b) => (b.room === name ? { ...b, room: next ?? 'Unassigned' } : b)))
      } else {
        const location = snapshot?.rooms.find((r) => r.name === name)
        if (!name && next) await api(homePath(snapshot!.home.id) + '/rooms', { name: next })
        else if (location)
          await api(
            'mobile/v1/rooms/' + location.id,
            next ? { name: next } : undefined,
            next ? 'PATCH' : 'DELETE',
          )
        showInventory(await inventory())
      }
      setRoom('All rooms')
    })
  }
  function manageList(
    id: string,
    change: {
      title?: string
      emoji?: string
      entries?: {
        emoji?: string | null
        container?: string
        title?: string | null
        checked: boolean
      }[]
    } | null,
  ) {
    void save(async () => {
      if (showingSamples)
        setSampleLists((lists) =>
          change
            ? lists.map((list) => (list.id === id ? { ...list, ...change } : list))
            : lists.filter((list) => list.id !== id),
        )
      else {
        await api('mobile/v1/checklists/' + id, change ?? undefined, change ? 'PATCH' : 'DELETE')
        showInventory(await inventory())
      }
    })
  }
  const filtered = useMemo(
    () =>
      bins.filter(
        (bin) =>
          (room === 'All rooms' || bin.room === room) &&
          `${bin.name} ${bin.room} ${bin.zone} ${bin.code} ${formatCode(bin.code, codePrefix)} ${bin.items.join(' ')}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [bins, room, query, codePrefix],
  )

  function exportJSON() {
    const blob = new Blob(
      [
        JSON.stringify(
          { ...(snapshot ?? { name: homeName, rooms, containers: bins }), codePrefix },
          null,
          2,
        ),
      ],
      {
        type: 'application/json',
      },
    )
    download(blob, 'bindex-inventory.json')
  }

  function exportSpreadsheet(format: 'csv' | 'xlsx') {
    const inventory = bins.map((bin) => {
      const container = snapshot?.containers.find((c) => c.code === bin.code)
      const items =
        snapshot && container
          ? snapshot.items.filter((item) => ref(item.container) === container.id)
          : bin.items.map((name) => ({ name }))
      return { ...bin, zoneLabel: bin.zone, items, codePrefix }
    })
    const type =
      format === 'csv'
        ? 'text/csv;charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    download(
      new Blob([new Uint8Array(exportBins(inventory, format))], { type }),
      'bindex-bins.' + format,
    )
  }

  function saveCodePrefix() {
    if (!user) return
    if (!isValidPrefix(prefixDraft)) {
      setError('Use 1–6 letters or numbers for the bin code prefix.')
      return
    }
    void save(async () => {
      const nextPrefix = normalizePrefix(prefixDraft)
      await api('users/' + user.id, { codePrefix: nextPrefix }, 'PATCH')
      setUser({ ...user, codePrefix: nextPrefix })
      setPrefixDraft(nextPrefix)
    })
  }

  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function addBin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    const iconKey = String(form.get('iconKey') || '').trim() || 'package'
    if (iconKey !== 'package' && !isBinEmoji(iconKey)) {
      setError('Choose an emoji for the bin icon.')
      return
    }
    const selectedRoom = String(form.get('room') || '').trim()
    const itemNames = String(form.get('items') || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    if (!name || !selectedRoom || atLimit) return
    if (!user) {
      setBins([
        {
          name,
          room: selectedRoom,
          createdAt: new Date().toISOString(),
          code: generateCode(),
          items: itemNames,
          zone: String(form.get('zone') || ''),
          color: '#317863',
          icon: isBinEmoji(iconKey) ? iconKey : '▦',
        },
        ...bins,
      ])
      setAdding(false)
      setRoom('All rooms')
      setQuery('')
      return
    }
    void save(async () => {
      let home = snapshot?.home
      if (!home) {
        const created = await api<{ doc: HomeDoc }>('homes', {
          name: 'My Home',
          user: user.id,
          codePrefix: 'BX',
        })
        home = created.doc
        setSnapshot({ home, rooms: [], containers: [], items: [], checklists: [] })
      }
      const path = homePath(home.id)
      let location = snapshot?.rooms.find(
        (r) => r.name.toLowerCase() === selectedRoom.toLowerCase(),
      )
      if (!location) {
        const created = await api<Room>(path + '/rooms', { name: selectedRoom })
        location = created
        setSnapshot((prev) => (prev ? { ...prev, rooms: [...prev.rooms, created] } : prev))
      }
      await api(path + '/containers', {
        room: location.id,
        code: generateCode(),
        name,
        iconKey,
        zoneLabel: String(form.get('zone') || ''),
        items: itemNames,
      })
      setAdding(false)
      setQuery('')
      setRoom('All rooms')
      showInventory(await inventory())
    })
  }
  if (user === undefined)
    return (
      <main className="bindex-shell">
        <div className="bindex-content">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button className="primary" onClick={() => location.reload()}>
                <RotateCw size={17} aria-hidden="true" /> Retry
              </button>
            </>
          ) : (
            'Loading inventory…'
          )}
        </div>
      </main>
    )
  const accountActions = user ? (
    <button
      className="account-link"
      disabled={busy}
      onClick={() =>
        void save(async () => {
          await api('users/logout', {})
          window.location.reload()
        })
      }
    >
      <LogOut size={17} aria-hidden="true" /> Sign out
    </button>
  ) : (
    <>
      <button className="account-link" onClick={() => setPanel('login')}>
        <LogIn size={17} aria-hidden="true" /> Sign in
      </button>
      <button className="primary" onClick={() => setPanel('signup')}>
        <UserPlus size={17} aria-hidden="true" /> Sign up
      </button>
    </>
  )
  return (
    <main className="bindex-shell">
      <header className="bindex-header">
        <a className="bindex-brand" href="#">
          <span className="brand-mark">
            <Boxes size={20} />
          </span>
          Bindex
        </a>
        {user && <span className="account-email">{user.email}</span>}
        {accountActions}
      </header>
      <div className="bindex-layout">
        <aside className="bindex-nav">
          {tabs.map((item) => (
            <button
              key={item}
              className={tab === item ? 'active' : ''}
              onClick={() => setTab(item)}
            >
              {item === 'Home' ? (
                <Home />
              ) : item === 'Rooms' ? (
                <MapPin />
              ) : item === 'Checklists' ? (
                <Check />
              ) : item === 'Settings' ? (
                <Settings />
              ) : (
                <span className="scan-dot">⌕</span>
              )}
              {item}
            </button>
          ))}
        </aside>
        <section className="bindex-content" key={snapshot?.home.id}>
          {user && (
            <fieldset
              disabled={busy}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
                alignItems: 'center',
                border: 0,
                padding: 0,
                margin: '0 0 18px',
              }}
            >
              {snapshot && (
                <>
                  <select
                    aria-label="Active home"
                    style={{
                      maxWidth: '100%',
                      font: 'inherit',
                      background: 'transparent',
                      color: 'inherit',
                      border: '1px solid currentColor',
                      borderRadius: 8,
                      padding: 8,
                    }}
                    value={snapshot.home.id}
                    onChange={(e) => changeHome('switch', e.target.value)}
                  >
                    {homes.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => changeHome('rename')}>
                    Rename home
                  </button>
                </>
              )}
              {limit === null || !homes.length ? (
                <button type="button" className="primary" onClick={() => changeHome('create')}>
                  + Add home
                </button>
              ) : (
                <a className="account-link" href="/pricing">
                  Upgrade to add homes
                </a>
              )}
              {snapshot && homes.length > 1 && (
                <button type="button" onClick={() => changeHome('delete')}>
                  Delete home
                </button>
              )}
            </fieldset>
          )}
          {panel && <AccountDialog signup={panel === 'signup'} close={() => setPanel(null)} />}
          {error && !adding && <p role="alert">{error}</p>}
          {!user && tab === 'Home' && (
            <aside className="signup-offer">
              <div>
                <h2>Save your home inventory for free</h2>
                <p>
                  Keep up to {FREE_MAX_CONTAINERS} bins in sync across devices. No credit card
                  required.
                </p>
              </div>
              <button className="primary" onClick={() => setPanel('signup')}>
                <UserPlus size={17} aria-hidden="true" /> Create a free account
              </button>
            </aside>
          )}
          <div className="eyebrow">
            {showingSamples ? 'SAMPLE HOME' : homeName.toUpperCase()} <span>/</span> {bins.length}{' '}
            CONTAINERS
          </div>
          {tab === 'Home' && (
            <>
              <div className="title-row">
                <div>
                  <h1>Home inventory</h1>
                  <p>
                    {atLimit && user
                      ? 'Free plan · Select a bin to make it your own.'
                      : 'Everything has a place. Find it when you need it.'}
                  </p>
                </div>
                {atLimit ? (
                  <a href="/pricing" className="primary">
                    Upgrade · $19.99
                  </a>
                ) : (
                  <button className="primary" onClick={() => setAdding(true)}>
                    <Plus size={18} /> Add bin
                  </button>
                )}
              </div>
              <label className="searchbox">
                <Search size={18} />
                <input
                  placeholder="Find an item, bin or code"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query && (
                  <button onClick={() => setQuery('')}>
                    <X size={16} />
                  </button>
                )}
              </label>
              <div className="chips">
                {['All rooms', ...rooms].map((name) => (
                  <button
                    className={room === name ? 'chosen' : ''}
                    onClick={() => setRoom(name)}
                    key={name}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="bin-grid">
                {filtered.map((bin) => (
                  <button className="bin-card" onClick={() => setSelected(bin)} key={bin.code}>
                    <div
                      className="bin-art"
                      style={{ '--bin-color': bin.color } as React.CSSProperties}
                    >
                      <span className="item-count">{bin.items.length} items</span>
                      <div className="box-illustration">
                        <span>{bin.icon}</span>
                      </div>
                    </div>
                    <div className="bin-meta">
                      <small>{formatCode(bin.code, codePrefix)}</small>
                      <h3>{bin.name}</h3>
                      <p>
                        {bin.room} · {bin.zone}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === 'Rooms' && (
            <>
              <div className="title-row">
                <div>
                  <h1>Rooms</h1>
                  <p>Browse containers by where they live.</p>
                </div>
              </div>
              <form
                className="scan-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = event.currentTarget
                  const name = String(new FormData(form).get('name') ?? '').trim()
                  if (name) {
                    manageRoom('', name)
                    form.reset()
                  }
                }}
              >
                <input
                  name="name"
                  aria-label="New room name"
                  placeholder="New room name"
                  required
                />
                <button className="primary" disabled={busy}>
                  <Plus size={17} aria-hidden="true" /> Add room
                </button>
              </form>
              <div className="room-list">
                {rooms.map((r) => (
                  <div key={r}>
                    <button
                      onClick={() => {
                        setRoom(r)
                        setTab('Home')
                      }}
                    >
                      <span>
                        <MapPin size={18} />
                        {r}
                      </span>
                      <span>
                        {bins.filter((bin) => bin.room === r).length} bins{' '}
                        <ChevronRight size={17} />
                      </span>
                    </button>
                    {r !== 'Unassigned' && (
                      <form
                        className="scan-form"
                        onSubmit={(event) => {
                          event.preventDefault()
                          const name = String(
                            new FormData(event.currentTarget).get('name') ?? '',
                          ).trim()
                          if (name) manageRoom(r, name)
                        }}
                      >
                        <input name="name" aria-label={`Rename ${r}`} defaultValue={r} required />
                        <button disabled={busy}>
                          <Save size={17} aria-hidden="true" /> Save room
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                'Delete this room? Its bins and items will be kept under Unassigned.',
                              )
                            )
                              manageRoom(r, null)
                          }}
                        >
                          <Trash2 size={17} aria-hidden="true" /> Delete room
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'Scan' && (
            <div className="empty-panel">
              <span className="scan-illustration">⌕</span>
              <h1>Find a bin</h1>
              <p>Enter the code printed on a Bindex label.</p>
              <form
                className="scan-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const code = parseBinCode(scanCode)
                  setSelected(bins.find((bin) => bin.code === code) ?? null)
                }}
              >
                <input
                  value={scanCode}
                  onChange={(event) => setScanCode(event.target.value)}
                  placeholder={`${codePrefix}-4K9M`}
                />
                <button className="primary">
                  <Search size={17} aria-hidden="true" /> Find bin
                </button>
              </form>
            </div>
          )}
          {tab === 'Checklists' && (
            <>
              <div className="title-row">
                <div>
                  <h1>Checklists</h1>
                  <datalist id="checklist-emojis">
                    {['📦', '🧳', '🏠', '🛒', '🛠️', '🧸', '👕', '📚', '🎁', '⭐'].map((icon) => (
                      <option key={icon} value={icon} />
                    ))}
                  </datalist>
                  {manageChecklists && <p>Create a list and choose bins to track.</p>}
                </div>
                <button
                  type="button"
                  className="checklist-manage"
                  onClick={() => setManageChecklists((value) => !value)}
                >
                  {manageChecklists ? 'Done' : 'Manage'}
                </button>
              </div>
              {manageChecklists &&
                (user && limit !== null && snapshot?.checklists.length ? (
                  <p className="settings-note">
                    Free includes one checklist.{' '}
                    <a className="account-link" href="/pricing">
                      Upgrade for unlimited lists
                    </a>
                  </p>
                ) : (
                  <form
                    className="add-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      const form = event.currentTarget
                      const values = new FormData(form)
                      const title = String(values.get('title') ?? '').trim()
                      if (!title || busy) return
                      const entries: {
                        container?: string
                        title?: string | null
                        checked: boolean
                      }[] = values
                        .getAll('bins')
                        .map((value) => ({ container: String(value), checked: false }))
                      entries.push(
                        ...String(values.get('items') ?? '')
                          .split('\n')
                          .map((title) => title.trim())
                          .filter(Boolean)
                          .map((title) => ({ title, checked: false })),
                      )
                      void save(async () => {
                        if (showingSamples)
                          setSampleLists((lists) => [
                            ...lists,
                            { id: `list-${Date.now()}`, title, entries },
                          ])
                        else if (snapshot) {
                          await api(homePath(snapshot.home.id) + '/checklists', { title, entries })
                          showInventory(await inventory())
                        }
                        form.reset()
                      })
                    }}
                  >
                    <label>
                      List name
                      <input name="title" required placeholder="New list name" />
                    </label>
                    <label>
                      Custom items
                      <textarea name="items" placeholder="One item per line" />
                    </label>
                    <fieldset>
                      <legend>Choose bins (optional)</legend>
                      {bins.map((bin) => (
                        <label key={bin.code}>
                          <input
                            type="checkbox"
                            name="bins"
                            value={
                              snapshot?.containers.find((b) => b.code === bin.code)?.id ?? bin.code
                            }
                          />
                          {bin.name}
                        </label>
                      ))}
                    </fieldset>
                    <button className="primary" disabled={busy}>
                      <Plus size={17} aria-hidden="true" /> Create list
                    </button>
                  </form>
                ))}
              {(showingSamples ? sampleLists : (snapshot?.checklists ?? [])).map((list) => (
                <section key={list.id} className="room-list checklist">
                  <h2>
                    {list.emoji && list.emoji + ' '}
                    {list.title}
                  </h2>
                  {manageChecklists && (
                    <>
                      <form
                        className="scan-form"
                        onSubmit={(event) => {
                          event.preventDefault()
                          const title = String(
                            new FormData(event.currentTarget).get('title') ?? '',
                          ).trim()
                          const emoji = String(
                            new FormData(event.currentTarget).get('emoji') ?? '',
                          ).trim()
                          if (!isChecklistEmoji(emoji))
                            return setError('Enter one emoji or leave it blank.')
                          if (title && !busy) manageList(list.id, { title, emoji })
                        }}
                      >
                        <input
                          name="emoji"
                          aria-label={`Emoji for ${list.title}`}
                          placeholder="Emoji"
                          key={`emoji-${list.emoji}`}
                          defaultValue={list.emoji ?? ''}
                          maxLength={32}
                          list="checklist-emojis"
                        />
                        <input
                          key={list.title}
                          name="title"
                          aria-label="List title"
                          defaultValue={list.title}
                          required
                        />
                        <button disabled={busy}>
                          <Save size={17} aria-hidden="true" /> Save list
                        </button>
                      </form>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(`Delete “${list.title}”? Inventory bins will be kept.`)
                          )
                            manageList(list.id, null)
                        }}
                      >
                        <Trash2 size={17} aria-hidden="true" /> Delete list
                      </button>
                    </>
                  )}
                  {!list.entries?.length && <p>No items added yet.</p>}
                  {(list.entries ?? []).map((entry, entryIndex) => {
                    const id = entry.container ? ref(entry.container) : ''
                    const bin = bins.find(
                      (b) =>
                        (snapshot?.containers.find((c) => c.code === b.code)?.id ?? b.code) === id,
                    )
                    const normalized = (list.entries ?? []).map((e) => ({
                      ...e,
                      container: e.container ? ref(e.container) : undefined,
                      checked: Boolean(e.checked),
                    }))
                    return bin || entry.title ? (
                      <div key={entryIndex} className="checklist-entry">
                        <button
                          type="button"
                          className="checklist-check"
                          role="checkbox"
                          aria-checked={Boolean(entry.checked)}
                          disabled={busy}
                          onClick={() =>
                            void save(async () => {
                              const entries = (list.entries ?? []).map((e, index) => ({
                                ...e,
                                container: e.container ? ref(e.container) : undefined,
                                checked: index === entryIndex ? !e.checked : Boolean(e.checked),
                              }))
                              if (showingSamples)
                                setSampleLists((lists) =>
                                  lists.map((l) => (l.id === list.id ? { ...l, entries } : l)),
                                )
                              else {
                                await api('mobile/v1/checklists/' + list.id, { entries }, 'PATCH')
                                showInventory(await inventory())
                              }
                            })
                          }
                        >
                          <span className="checklist-label">
                            <span
                              className={`tick${entry.checked ? ' checked' : ''}`}
                              aria-hidden="true"
                            >
                              {entry.checked ? '✓' : ''}
                            </span>
                            {entry.emoji && entry.emoji + ' '}
                            {bin?.name ?? entry.title}
                          </span>
                        </button>
                        {manageChecklists && (
                          <>
                            <form
                              className="scan-form"
                              onSubmit={(event) => {
                                event.preventDefault()
                                const fields = new FormData(event.currentTarget)
                                const emoji = String(fields.get('emoji') ?? '').trim()
                                if (!isChecklistEmoji(emoji))
                                  return setError('Enter one emoji or leave it blank.')
                                const title = String(fields.get('title') ?? '').trim()
                                if (!busy && (entry.container || title))
                                  manageList(list.id, {
                                    entries: normalized.map((e, i) =>
                                      i === entryIndex
                                        ? { ...e, emoji, ...(!entry.container ? { title } : {}) }
                                        : e,
                                    ),
                                  })
                              }}
                            >
                              <input
                                name="emoji"
                                aria-label={`Emoji for ${bin?.name ?? entry.title}`}
                                placeholder="Emoji"
                                key={`emoji-${entry.emoji}`}
                                defaultValue={entry.emoji ?? ''}
                                maxLength={32}
                                list="checklist-emojis"
                              />
                              {!entry.container && (
                                <input
                                  key={entry.title}
                                  name="title"
                                  aria-label="Item title"
                                  defaultValue={entry.title ?? ''}
                                  required
                                />
                              )}
                              <button disabled={busy}>
                                <Save size={17} aria-hidden="true" /> Save item
                              </button>
                            </form>
                            <button
                              disabled={busy}
                              onClick={() =>
                                manageList(list.id, {
                                  entries: normalized.filter((_, i) => i !== entryIndex),
                                })
                              }
                            >
                              <Trash2 size={17} aria-hidden="true" /> Remove entry
                            </button>
                          </>
                        )}
                      </div>
                    ) : null
                  })}
                  {manageChecklists && (
                    <form
                      className="scan-form"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const form = event.currentTarget
                        const values = new FormData(form)
                        const id = String(values.get('bin') ?? '')
                        const title = String(values.get('item') ?? '').trim()
                        if ((!id && !title) || busy) return
                        const entries = [
                          ...(list.entries ?? []).map((e) => ({
                            ...e,
                            container: e.container ? ref(e.container) : undefined,
                            checked: Boolean(e.checked),
                          })),
                          ...(id ? [{ container: id, checked: false }] : []),
                          ...(title ? [{ title, checked: false }] : []),
                        ]
                        void save(async () => {
                          if (showingSamples)
                            setSampleLists((lists) =>
                              lists.map((l) => (l.id === list.id ? { ...l, entries } : l)),
                            )
                          else {
                            await api('mobile/v1/checklists/' + list.id, { entries }, 'PATCH')
                            showInventory(await inventory())
                          }
                        })
                      }}
                    >
                      <input name="item" aria-label="Custom item" placeholder="Custom item" />
                      <select name="bin" aria-label="Bin to add">
                        <option value="">Choose a bin</option>
                        {bins
                          .filter(
                            (bin) =>
                              !(list.entries ?? []).some(
                                (e) =>
                                  (e.container ? ref(e.container) : '') ===
                                  (snapshot?.containers.find((b) => b.code === bin.code)?.id ??
                                    bin.code),
                              ),
                          )
                          .map((bin) => (
                            <option
                              key={bin.code}
                              value={
                                snapshot?.containers.find((b) => b.code === bin.code)?.id ??
                                bin.code
                              }
                            >
                              {bin.name}
                            </option>
                          ))}
                      </select>
                      <button disabled={busy}>
                        <Plus size={17} aria-hidden="true" /> Add to list
                      </button>
                    </form>
                  )}
                </section>
              ))}
            </>
          )}
          {tab === 'Settings' && (
            <>
              <div className="title-row">
                <div>
                  <h1>Settings</h1>
                  <p>Manage your inventory and labels.</p>
                </div>
              </div>
              <div className="settings-list">
                <div className="appearance-setting">
                  <label htmlFor="bindex-appearance">
                    Appearance<small>Choose how Bindex looks on this device.</small>
                  </label>
                  <select
                    id="bindex-appearance"
                    value={appearance}
                    onChange={(event) => changeAppearance(event.target.value as Appearance)}
                  >
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </div>
                <button onClick={() => setTab('Labels')}>
                  <span>
                    <Printer />
                    Print QR labels
                  </span>
                  <ChevronRight />
                </button>
                {user && (
                  <div className="settings-note bindex-prefix-row">
                    <label className="bindex-prefix-setting">
                      Bindex ID prefix
                      <span>
                        Applies to all homes. Use 1–6 letters or numbers. Existing QR codes keep
                        working.
                      </span>
                      <input
                        aria-label="Bindex ID prefix"
                        value={prefixDraft}
                        disabled={busy}
                        placeholder="BX"
                        autoCapitalize="characters"
                        spellCheck={false}
                        onChange={(event) => setPrefixDraft(event.target.value)}
                      />
                      <span aria-live="polite">
                        {isValidPrefix(prefixDraft)
                          ? formatCode('4K9M', prefixDraft)
                          : 'Enter 1–6 letters or numbers.'}
                      </span>
                    </label>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        !isValidPrefix(prefixDraft) ||
                        normalizePrefix(prefixDraft) === codePrefix
                      }
                      onClick={saveCodePrefix}
                    >
                      <Save size={17} aria-hidden="true" /> Save prefix
                    </button>
                  </div>
                )}
                {limit !== null && (
                  <button onClick={() => window.location.assign('/pricing')}>
                    <span>Lifetime access · $19.99 introductory offer</span>
                    <ChevronRight />
                  </button>
                )}
                {(['csv', 'xlsx'] as const).map((format) => (
                  <button key={format} onClick={() => exportSpreadsheet(format)}>
                    <span>
                      <Download />
                      Export bins ({format === 'csv' ? 'CSV' : 'Excel'})
                    </span>
                    <ChevronRight />
                  </button>
                ))}
                <button onClick={exportJSON}>
                  <span>
                    <Download />
                    Export inventory (JSON)
                  </span>
                  <ChevronRight />
                </button>
                <div className="settings-note">
                  {user
                    ? user.email + (limit === null ? ' · Unlimited access' : ' · Free')
                    : accountActions}
                </div>
              </div>
            </>
          )}
          {tab === 'Labels' && (
            <>
              {designing ? (
                <LabelDesigner
                  bins={bins.map((bin) => ({
                    ...bin,
                    zoneLabel: bin.zone,
                    codePrefix,
                  }))}
                  initialCode={designerCode}
                  onBack={() => {
                    setDesigning(false)
                    setDesignerCode(undefined)
                  }}
                />
              ) : (
                <>
                  <div className="title-row">
                    <div>
                      <h1>Print QR labels</h1>
                      <p>Print a label for each container.</p>
                    </div>
                    <div className="label-page-actions">
                      <button
                        className="primary label-design-button"
                        onClick={() => {
                          setDesigning(true)
                          setDesignerCode(undefined)
                        }}
                      >
                        Design labels
                      </button>
                      <button className="primary" onClick={() => window.print()}>
                        <Printer size={17} /> Print
                      </button>
                    </div>
                  </div>
                  <div className={selected ? 'label-grid print-hide' : 'label-grid'}>
                    {bins.map((bin) => (
                      <PrintLabel
                        key={bin.code}
                        code={bin.code}
                        name={bin.name}
                        room={bin.room}
                        zone={bin.zone}
                        codePrefix={codePrefix}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {selected && (
            <div className="label-grid print-only-sheet" data-testid="single-print-label">
              <PrintLabel
                code={selected.code}
                name={selected.name}
                room={selected.room}
                zone={selected.zone}
                codePrefix={codePrefix}
              />
            </div>
          )}
          <aside className="bindex-mobile-banner print-hide">
            <div>
              <h2>Bindex on iPhone</h2>
              <p>Scan a bin’s QR code to see what’s inside.</p>
              <a
                className="primary"
                href="https://testflight.apple.com/join/6nx8kv2F"
                target="_blank"
                rel="noopener noreferrer"
              >
                Try in TestFlight <span aria-hidden="true">↗</span>
              </a>
              <a
                className="app-store"
                href="https://apps.apple.com/us/app/bindex-home-inventory/id6848941811"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Image
                  src="/app-store-badge.svg"
                  alt="Download Bindex on the App Store"
                  width={150}
                  height={50}
                  unoptimized
                />
              </a>
            </div>
            <Image
              src="/bindex-iphone.webp"
              alt="Bindex home inventory on iPhone"
              width={600}
              height={1304}
              unoptimized
            />
          </aside>
          <footer className="bindex-site-footer print-hide" aria-label="Bindex links">
            <span>
              Bindex: Home Inventory by{' '}
              <a href="https://transformable.app">transformable.app</a>
            </span>
            <nav aria-label="Bindex information">
              <a href="https://transformable.app/bindex">About Bindex</a>
              <a href="https://github.com/transformable-app/transformable-bindex">GitHub</a>
              <a href="https://github.com/transformable-app/transformable-bindex#features">
                Features
              </a>
            </nav>
          </footer>
        </section>
      </div>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <article className="detail-modal" onClick={(event) => event.stopPropagation()}>
            <button className="close" onClick={() => setSelected(null)}>
              <X />
            </button>
            <div
              className="detail-art"
              style={{ '--bin-color': selected.color } as React.CSSProperties}
            >
              <div className="box-illustration">
                <span>{selected.icon}</span>
              </div>
            </div>
            <small className="code">{formatCode(selected.code, codePrefix)}</small>
            <h2>{selected.name}</h2>
            {activeBin && (
              <form
                className="scan-form bin-edit-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const name = String(new FormData(event.currentTarget).get('name')).trim()
                  if (!name) return
                  const form = new FormData(event.currentTarget)
                  const iconKey = String(form.get('iconKey') || '').trim() || 'package'
                  if (iconKey !== 'package' && !isBinEmoji(iconKey)) {
                    setError('Choose an emoji for the bin icon.')
                    return
                  }
                  void save(async () => {
                    await api(
                      'mobile/v1/containers/' + activeBin.id,
                      {
                        name,
                        iconKey,
                        room: String(form.get('room') || '') || null,
                        zoneLabel: String(form.get('zoneLabel') || ''),
                      },
                      'PATCH',
                    )
                    showInventory(await inventory())
                    setSelected(null)
                  })
                }}
              >
                <label>
                  Emoji icon (blank for automatic)
                  <input
                    name="iconKey"
                    aria-label="Bin emoji icon"
                    defaultValue={isBinEmoji(activeBin.iconKey) ? activeBin.iconKey : ''}
                    placeholder="📦"
                    maxLength={32}
                  />
                  <EmojiOptions />
                </label>
                <input aria-label="Bin name" name="name" defaultValue={selected.name} required />
                <select name="room" aria-label="Bin room" defaultValue={ref(activeBin.room ?? '')}>
                  <option value="">Unassigned</option>
                  {snapshot?.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <input
                  name="zoneLabel"
                  aria-label="Location within room"
                  defaultValue={selected.zone}
                />
                <button className="primary" disabled={busy}>
                  <Save size={17} aria-hidden="true" /> Save bin
                </button>
              </form>
            )}
            {activeBin && (
              <button
                disabled={busy}
                onClick={() => {
                  if (window.confirm('Delete this bin, all its items, and its checklist entries?'))
                    void save(async () => {
                      await api('mobile/v1/containers/' + activeBin.id, undefined, 'DELETE')
                      showInventory(await inventory())
                      setSelected(null)
                    })
                }}
              >
                <Trash2 size={17} aria-hidden="true" /> Delete bin
              </button>
            )}
            {error && <p role="alert">{error}</p>}
            <p>
              {selected.room} · {selected.zone}
            </p>
            <h3>Items</h3>
            {activeBin && snapshot ? (
              <>
                {snapshot.items
                  .filter((i) => ref(i.container) === activeBin.id)
                  .map((item) => (
                    <div className="detail-item" key={item.id}>
                      <Archive size={16} />
                      {item.name}
                      <button
                        className="account-link"
                        disabled={busy}
                        onClick={() =>
                          void save(async () => {
                            await api('mobile/v1/items/' + item.id, undefined, 'DELETE')
                            showInventory(await inventory())
                          })
                        }
                      >
                        <Trash2 size={17} aria-hidden="true" /> Remove
                      </button>
                    </div>
                  ))}
                <form
                  className="scan-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const form = event.currentTarget
                    const name = String(new FormData(form).get('item')).trim()
                    if (!name) return
                    void save(async () => {
                      await api('mobile/v1/containers/' + activeBin.id + '/items', { name })
                      form.reset()
                      showInventory(await inventory())
                    })
                  }}
                >
                  <input aria-label="Item name" name="item" placeholder="New item" required />
                  <button className="primary" disabled={busy}>
                    <Plus size={17} aria-hidden="true" /> Add item
                  </button>
                </form>
              </>
            ) : (
              selected.items.map((item, index) => (
                <div className="detail-item" key={index}>
                  <Archive size={16} />
                  {item}
                </div>
              ))
            )}
            <button
              className="primary wide"
              onClick={() => {
                if (hasSavedLabels())
                  void quickPrint({
                    ...selected,
                    zoneLabel: selected.zone,
                    codePrefix,
                  })
                else window.print()
              }}
            >
              <Printer size={17} /> Print label
            </button>
            <button
              className="ld-detail-design"
              onClick={() => {
                setDesigning(true)
                setDesignerCode(selected.code)
                setSelected(null)
                setTab('Labels')
              }}
            >
              Design this label
            </button>
          </article>
        </div>
      )}
      {adding && (
        <div className="modal-backdrop" onClick={() => setAdding(false)}>
          <form
            className="detail-modal add-form"
            onSubmit={addBin}
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="close" onClick={() => setAdding(false)}>
              <X />
            </button>
            <small className="code">NEW CONTAINER</small>
            <h2>Add a bin</h2>
            {!user && (
              <div>
                Sample bins disappear when you leave or sign in.{' '}
                <button
                  type="button"
                  className="account-link"
                  onClick={() => {
                    setAdding(false)
                    setPanel('signup')
                  }}
                >
                  <UserPlus size={17} aria-hidden="true" /> Create a free account
                </button>{' '}
                to save bins.
              </div>
            )}
            <label>
              Emoji icon (optional)
              <input name="iconKey" aria-label="Bin emoji icon" placeholder="📦" maxLength={32} />
              <EmojiOptions />
            </label>
            <label>
              Container name
              <input name="name" required placeholder="Camping gear" />
            </label>
            <label>
              Room
              <input
                name="room"
                defaultValue={user ? '' : demoRooms[0]}
                required
                pattern=".*\S.*"
                list="room-options"
                placeholder="Garage"
              />
              <datalist id="room-options">
                {rooms.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </label>
            <label>
              Shelf or zone
              <input name="zone" placeholder="North rack · Shelf 2" />
            </label>
            <label>
              Items separated by commas
              <input name="items" placeholder="Tent, sleeping bags, lantern" />
            </label>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary wide">
              <Plus size={17} /> Create bin
            </button>
          </form>
        </div>
      )}
    </main>
  )
}
