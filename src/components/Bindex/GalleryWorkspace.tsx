'use client'

import { useMemo, useState } from 'react'
import { Archive, Boxes, Check, ChevronRight, Download, Home, MapPin, Plus, Printer, Search, Settings, X } from 'lucide-react'
import { demoContainers, demoRooms } from '@/lib/bindex/demoInventory'
import './gallery.css'

type Bin = (typeof demoContainers)[number]
const tabs = ['Home', 'Rooms', 'Scan', 'Checklists', 'Settings']

export function GalleryWorkspace() {
  const [bins, setBins] = useState<Bin[]>(demoContainers)
  const [tab, setTab] = useState('Home')
  const [room, setRoom] = useState('All rooms')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Bin | null>(null)
  const [adding, setAdding] = useState(false)
  const [checked, setChecked] = useState<string[]>([])
  const [scanCode, setScanCode] = useState('')
  const filtered = useMemo(() => bins.filter((bin) => (room === 'All rooms' || bin.room === room) && `${bin.name} ${bin.room} ${bin.zone} ${bin.code} ${bin.items.join(' ')}`.toLowerCase().includes(query.toLowerCase())), [bins, room, query])

  function exportJSON() {
    const blob = new Blob([JSON.stringify({ name: 'My Home', rooms: demoRooms, containers: bins }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'bindex-inventory.json'; anchor.click(); URL.revokeObjectURL(url)
  }

  function addBin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') || '').trim()
    const selectedRoom = String(form.get('room') || 'Garage')
    const itemNames = String(form.get('items') || '').split(',').map((item) => item.trim()).filter(Boolean)
    const code = Math.random().toString(36).slice(2, 6).toUpperCase()
    setBins([{ code, name, room: selectedRoom, zone: String(form.get('zone') || ''), icon: '▦', color: '#317863', items: itemNames }, ...bins])
    setAdding(false)
  }

  return <main className="bindex-shell">
    <header className="bindex-header"><a className="bindex-brand" href="#"><span className="brand-mark"><Boxes size={20}/></span>Bindex</a><span className="sync-pill"><i/> Local demo</span><button className="avatar">N</button></header>
    <div className="bindex-layout"><aside className="bindex-nav">{tabs.map((item) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item === 'Home' ? <Home/> : item === 'Rooms' ? <MapPin/> : item === 'Checklists' ? <Check/> : item === 'Settings' ? <Settings/> : <span className="scan-dot">⌕</span>}{item}</button>)}</aside>
      <section className="bindex-content"><div className="eyebrow">MY HOME <span>/</span> {bins.length} CONTAINERS</div>
      {tab === 'Home' && <><div className="title-row"><div><h1>Home inventory</h1><p>Everything has a place. Find it when you need it.</p></div><button className="primary" onClick={() => setAdding(true)}><Plus size={18}/> Add bin</button></div><label className="searchbox"><Search size={18}/><input placeholder="Find an item, bin or code" value={query} onChange={(event) => setQuery(event.target.value)}/>{query && <button onClick={() => setQuery('')}><X size={16}/></button>}</label><div className="chips">{['All rooms', ...demoRooms].map((name) => <button className={room === name ? 'chosen' : ''} onClick={() => setRoom(name)} key={name}>{name}</button>)}</div><div className="bin-grid">{filtered.map((bin) => <button className="bin-card" onClick={() => setSelected(bin)} key={bin.code}><div className="bin-art" style={{ '--bin-color': bin.color } as React.CSSProperties}><span className="item-count">{bin.items.length} items</span><div className="box-illustration"><span>{bin.icon}</span></div></div><div className="bin-meta"><small>BX-{bin.code}</small><h3>{bin.name}</h3><p>{bin.room} · {bin.zone}</p></div></button>)}</div></>}
      {tab === 'Rooms' && <><div className="title-row"><div><h1>Rooms</h1><p>Browse containers by where they live.</p></div></div><div className="room-list">{demoRooms.map((r) => <button key={r} onClick={() => { setRoom(r); setTab('Home') }}><span><MapPin size={18}/>{r}</span><span>{bins.filter((bin) => bin.room === r).length} bins <ChevronRight size={17}/></span></button>)}</div></>}
      {tab === 'Scan' && <div className="empty-panel"><span className="scan-illustration">⌕</span><h1>Find a bin</h1><p>Enter the code printed on a Bindex label.</p><form className="scan-form" onSubmit={(event) => { event.preventDefault(); const code = scanCode.toUpperCase().replace(/^BX-/, ''); setSelected(bins.find((bin) => bin.code === code) ?? null) }}><input value={scanCode} onChange={(event) => setScanCode(event.target.value)} placeholder="BX-4K9M"/><button className="primary">Find bin</button></form></div>}
      {tab === 'Checklists' && <><div className="title-row"><div><h1>Pack for the move</h1><p>{checked.length} of {bins.length} containers packed</p></div></div><div className="progress"><span style={{ width: `${checked.length / Math.max(1, bins.length) * 100}%` }}/></div><div className="room-list checklist">{bins.map((bin) => <button key={bin.code} onClick={() => setChecked(checked.includes(bin.code) ? checked.filter((code) => code !== bin.code) : [...checked, bin.code])}><span><i className={checked.includes(bin.code) ? 'tick checked' : 'tick'}>{checked.includes(bin.code) && <Check size={14}/>}</i><b>{bin.name}</b></span><small>{bin.room}</small></button>)}</div></>}
      {tab === 'Settings' && <><div className="title-row"><div><h1>Settings</h1><p>Manage your inventory and labels.</p></div></div><div className="settings-list"><button onClick={() => setTab('Labels')}><span><Printer/>Print QR labels</span><ChevronRight/></button><button onClick={exportJSON}><span><Download/>Export inventory (JSON)</span><ChevronRight/></button><div className="settings-note">Local demo · Cloud backup is off</div></div></>}
      {tab === 'Labels' && <><div className="title-row"><div><h1>Print QR labels</h1><p>Print a label for each container.</p></div><button className="primary" onClick={() => window.print()}><Printer size={17}/> Print</button></div><div className="label-grid">{bins.map((bin) => <div className="print-label" key={bin.code}><div className="fake-qr">▦<small>▦ ▧</small></div><div><b>BX-{bin.code}</b><h3>{bin.name}</h3><p>{bin.room} · {bin.zone}</p></div></div>)}</div></>}
      </section></div>
    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><article className="detail-modal" onClick={(event) => event.stopPropagation()}><button className="close" onClick={() => setSelected(null)}><X/></button><div className="detail-art" style={{ '--bin-color': selected.color } as React.CSSProperties}><div className="box-illustration"><span>{selected.icon}</span></div></div><small className="code">BX-{selected.code}</small><h2>{selected.name}</h2><p>{selected.room} · {selected.zone}</p><h3>Items</h3>{selected.items.map((item) => <div className="detail-item" key={item}><Archive size={16}/>{item}</div>)}<button className="primary wide" onClick={() => window.print()}><Printer size={17}/> Print label</button></article></div>}
    {adding && <div className="modal-backdrop" onClick={() => setAdding(false)}><form className="detail-modal add-form" onSubmit={addBin} onClick={(event) => event.stopPropagation()}><button type="button" className="close" onClick={() => setAdding(false)}><X/></button><small className="code">NEW CONTAINER</small><h2>Add a bin</h2><label>Container name<input name="name" required placeholder="Camping gear"/></label><label>Room<select name="room">{demoRooms.map((r) => <option key={r}>{r}</option>)}</select></label><label>Shelf or zone<input name="zone" placeholder="North rack · Shelf 2"/></label><label>Items separated by commas<input name="items" placeholder="Tent, sleeping bags, lantern"/></label><button className="primary wide"><Plus size={17}/> Create bin</button></form></div>}
  </main>
}
