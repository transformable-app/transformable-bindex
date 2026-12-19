'use client'

import { useEffect, useMemo, useState } from 'react'
import {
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
import { demoContainers, demoRooms } from '@/lib/bindex/demoInventory'
import { AccountDialog } from './AccountDialog'
import { api, inventory, ref, homePath, type Account, type Inventory } from './account'
import { parseBinCode } from '@/lib/bindex/links'
import { generateCode } from '@/lib/bindex/codes'
import { PrintLabel } from './PrintLabel'
import type { Home as HomeDoc, Room, Checklist } from '@/payload-types'
import { FREE_MAX_CONTAINERS } from '@/lib/bindex/pricing'
import './gallery.css'

type Bin = (typeof demoContainers)[number]
type Appearance = 'light' | 'dark' | 'system'
const tabs = ['Home', 'Rooms', 'Scan', 'Checklists', 'Settings']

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
  const [room, setRoom] = useState('All rooms')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Bin | null>(null)
  const [adding, setAdding] = useState(false)
  const [checked, setChecked] = useState<string[]>([])
  const [scanCode, setScanCode] = useState('')
  const [user, setUser] = useState<Account | null | undefined>()
  const [panel, setPanel] = useState<'signup' | 'login' | null>(null)
  const [snapshot, setSnapshot] = useState<Inventory | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState<number | null>(FREE_MAX_CONTAINERS)
  const showingSamples = !user
  const atLimit = limit !== null && bins.length >= limit
  const activeBin = snapshot?.containers.find((b) => b.code === selected?.code)
  const savedRooms = snapshot?.rooms.map((r) => r.name) ?? []
  const rooms = showingSamples
    ? [...new Set([...savedRooms, ...demoRooms, ...bins.map((b) => b.room)])]
    : savedRooms
  const homeName = snapshot?.home.name ?? 'My Home'
  function showInventory(next: Inventory | null) {
    setSnapshot(next)
    const containers = next?.containers ?? []
    if (!containers.length) {
      setBins([])
      setChecked([])
      return
    }
    setBins(
      containers.map((b) => ({
        name: b.name,
        code: b.code,
        zone: b.zoneLabel ?? '',
        color: b.colorHex || '#317863',
        icon: demoContainers.find((sample) => sample.code === b.code)?.icon ?? '▦',
        room: next?.rooms.find((r) => r.id === ref(b.room))?.name ?? '',
        items: next?.items.filter((i) => ref(i.container) === b.id).map((i) => i.name) ?? [],
      })),
    )
    const entries = next?.checklists[0]?.entries ?? []
    setChecked(
      containers
        .filter((b) => entries.some((e) => ref(e.container) === b.id && e.checked))
        .map((b) => b.code),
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
      const next = account ? await inventory() : null
      if (active && plan) setLimit(plan.limit)
      if (!active) return
      if (account) showInventory(next)
      setUser(account ?? null)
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
  function toggle(bin: Bin) {
    const done = checked.includes(bin.code)
    if (showingSamples) {
      setChecked(done ? checked.filter((c) => c !== bin.code) : [...checked, bin.code])
      return
    }
    const target = snapshot?.containers.find((b) => b.code === bin.code)
    if (!snapshot || !target) return
    void save(async () => {
      const list =
        snapshot.checklists[0] ??
        (await api<Checklist>(homePath(snapshot.home.id) + '/checklists', {}))
      const entries = (list.entries ?? []).map((e) => ({ ...e, container: ref(e.container) }))
      const entry = entries.find((e) => e.container === target.id)
      if (entry) entry.checked = !done
      else entries.push({ container: target.id, checked: true })
      await api('mobile/v1/checklists/' + list.id, { entries }, 'PATCH')
      showInventory(await inventory())
    })
  }
  const filtered = useMemo(
    () =>
      bins.filter(
        (bin) =>
          (room === 'All rooms' || bin.room === room) &&
          `${bin.name} ${bin.room} ${bin.zone} ${bin.code} ${bin.items.join(' ')}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [bins, room, query],
  )

  function exportJSON() {
    const blob = new Blob([JSON.stringify({ name: homeName, rooms, containers: bins }, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'bindex-inventory.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function addBin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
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
          code: generateCode(),
          items: itemNames,
          zone: String(form.get('zone') || ''),
          color: '#317863',
          icon: '▦',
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
                Retry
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
      Sign out
    </button>
  ) : (
    <>
      <button className="account-link" onClick={() => setPanel('login')}>
        Sign in
      </button>
      <button className="primary" onClick={() => setPanel('signup')}>
        Sign up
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
        <section className="bindex-content">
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
                Create a free account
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
                  <span className="sync-pill">{limit} bin limit</span>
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
                      <small>BX-{bin.code}</small>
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
              <div className="room-list">
                {rooms.map((r) => (
                  <button
                    key={r}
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
                      {bins.filter((bin) => bin.room === r).length} bins <ChevronRight size={17} />
                    </span>
                  </button>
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
                  placeholder="BX-4K9M"
                />
                <button className="primary">Find bin</button>
              </form>
            </div>
          )}
          {tab === 'Checklists' && (
            <>
              <div className="title-row">
                <div>
                  <h1>Pack for the move</h1>
                  <p>
                    {checked.length} of {bins.length} containers packed
                  </p>
                </div>
              </div>
              <div className="progress">
                <span style={{ width: `${(checked.length / Math.max(1, bins.length)) * 100}%` }} />
              </div>
              <div className="room-list checklist">
                {bins.map((bin) => (
                  <button key={bin.code} onClick={() => toggle(bin)}>
                    <span>
                      <i className={checked.includes(bin.code) ? 'tick checked' : 'tick'}>
                        {checked.includes(bin.code) && <Check size={14} />}
                      </i>
                      <b>{bin.name}</b>
                    </span>
                    <small>{bin.room}</small>
                  </button>
                ))}
              </div>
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
                <button onClick={exportJSON}>
                  <span>
                    <Download />
                    Export inventory (JSON)
                  </span>
                  <ChevronRight />
                </button>
                <div className="settings-note">{user ? user.email : accountActions}</div>
              </div>
            </>
          )}
          {tab === 'Labels' && (
            <>
              <div className="title-row">
                <div>
                  <h1>Print QR labels</h1>
                  <p>Print a label for each container.</p>
                </div>
                <button className="primary" onClick={() => window.print()}>
                  <Printer size={17} /> Print
                </button>
              </div>
              <div className={selected ? 'label-grid print-hide' : 'label-grid'}>
                {bins.map((bin) => (
                  <PrintLabel
                    key={bin.code}
                    code={bin.code}
                    name={bin.name}
                    room={bin.room}
                    zone={bin.zone}
                  />
                ))}
              </div>
            </>
          )}
          {selected && (
            <div className="label-grid print-only-sheet" data-testid="single-print-label">
              <PrintLabel
                code={selected.code}
                name={selected.name}
                room={selected.room}
                zone={selected.zone}
              />
            </div>
          )}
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
            <small className="code">BX-{selected.code}</small>
            <h2>{selected.name}</h2>
            {activeBin && (
              <form
                className="scan-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const name = String(new FormData(event.currentTarget).get('name')).trim()
                  if (!name) return
                  void save(async () => {
                    await api('containers/' + activeBin.id, { name }, 'PATCH')
                    showInventory(await inventory())
                    setSelected(null)
                  })
                }}
              >
                <input aria-label="Bin name" name="name" defaultValue={selected.name} required />
                <button className="primary" disabled={busy}>
                  Rename
                </button>
              </form>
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
                        Remove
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
                    Add item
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
            <button className="primary wide" onClick={() => window.print()}>
              <Printer size={17} /> Print label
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
                  Create a free account
                </button>{' '}
                to save bins.
              </div>
            )}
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
