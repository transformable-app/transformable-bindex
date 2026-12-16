'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { Moon, Sun, ArrowUpRight, Sprout } from 'lucide-react'
import { TrellisMark } from '@/components/TrellisMark'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { trellis, type MobileSession, type TrellisGarden, type TrellisBed, type TrellisPlanting } from '@/lib/trellis/client'
import { PRICING_PLANS } from '@/lib/trellis/pricing'
import type { DemoSnapshot } from '@/lib/trellis/demoGarden'
import { createUseWeather } from '@/lib/trellis/createUseWeather'

const useWeather = createUseWeather({
  useEffect,
  useLayoutEffect: useEffect,
  useState,
})

const api = trellis('')
const TAB_NAMES = ['Today', 'Calendar', 'Beds', 'Journal', 'Seeds'] as const
const HEADINGS = [
  'Today, May 18',
  'May planting',
  'Kitchen bed',
  'Garden journal',
  'Seed inventory',
]

const CROP_LOOKUP: Record<
  string,
  { name: string; icon: string; tip: string; summary: string; sunlight: string; spacingIn: number }
> = {
  tomato: {
    name: 'Tomato',
    icon: '🍅',
    tip: 'Pair with basil · Pick in July',
    summary: 'Transplant after frost. Grow alongside basil.',
    sunlight: 'Full sun',
    spacingIn: 24,
  },
  basil: {
    name: 'Basil',
    icon: '🌿',
    tip: 'Pinch tips for fuller growth',
    summary: 'Wait for warm nights before planting outdoors.',
    sunlight: 'Full sun',
    spacingIn: 12,
  },
  carrot: {
    name: 'Carrot',
    icon: '🥕',
    tip: 'Thin seedlings to 2 inches',
    summary: 'Direct sow in loose soil. Keep moist until germination.',
    sunlight: 'Full sun',
    spacingIn: 2,
  },
  lettuce: {
    name: 'Lettuce',
    icon: '🥬',
    tip: 'Pick outer leaves first',
    summary: 'Fast-growing cool-season salad crop. Harvest outer leaves continuously.',
    sunlight: 'Partial sun',
    spacingIn: 8,
  },
}

export function MorningPlanner({ initialDemo }: { initialDemo: DemoSnapshot }) {
  const [phoneTab, setPhoneTab] = useState('0')
  const [webTab, setWebTab] = useState('0')
  const [doneIds, setDoneIds] = useState<string[]>([])
  const [selectedSpot, setSelectedSpot] = useState(0)
  const [notes, setNotes] = useState(initialDemo.journalEntries)
  const [noteInput, setNoteInput] = useState('')
  const [seeds, setSeeds] = useState(initialDemo.seeds)
  const [dark, setDark] = useState(false)

  // Live authenticated session state when a gardener signs in
  const [session, setSession] = useState<MobileSession | null>(null)
  const [activeGarden, setActiveGarden] = useState<TrellisGarden | null>(null)
  const [liveBeds, setLiveBeds] = useState<TrellisBed[]>([])
  const [livePlantings, setLivePlantings] = useState<TrellisPlanting[]>([])
  const [authDialog, setAuthDialog] = useState<'signin' | 'signup' | 'zone' | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [zoneQuery, setZoneQuery] = useState(initialDemo.garden.locationLabel)
  const [activeLocation, setActiveLocation] = useState({
    label: initialDemo.garden.locationLabel,
    zone: initialDemo.garden.zone,
    lat: initialDemo.garden.lat,
    lng: initialDemo.garden.lng,
    lastFrostDate: initialDemo.garden.lastFrostDate,
    firstFrostDate: initialDemo.garden.firstFrostDate,
  })
  const [calendarRows, setCalendarRows] = useState(initialDemo.calendarRows)
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null)

  const { weather } = useWeather([activeLocation.lng, activeLocation.lat])

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark')
    void fetch('/api/users/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (res) => {
        if (res?.user) {
          try {
            const me = await api.me()
            setSession(me)
            if (me.locationLabel && me.zone) {
              setActiveLocation((prev) => ({
                ...prev,
                label: me.locationLabel || prev.label,
                zone: me.zone || prev.zone,
                lat: me.homeLat ?? prev.lat,
                lng: me.homeLng ?? prev.lng,
                lastFrostDate: me.lastFrostDate || prev.lastFrostDate,
                firstFrostDate: me.firstFrostDate || prev.firstFrostDate,
              }))
            }
            const gardens = await api.gardens()
            if (gardens.docs[0]) {
              const summary = await api.gardenSummary(gardens.docs[0].id)
              setActiveGarden(summary.garden)
              setLiveBeds(summary.beds)
              setLivePlantings(summary.plantings)
              if (summary.journal.length > 0) {
                setNotes(
                  summary.journal.map((j) => ({
                    id: j.id,
                    entryDate: j.entryDate,
                    displayDate: j.entryDate.slice(5),
                    note: j.note,
                  })),
                )
              }
              if (summary.seeds.length > 0) {
                setSeeds(
                  summary.seeds.map((s) => ({
                    id: s.id,
                    slug: s.plantSlug || s.cropName.toLowerCase(),
                    cropName: s.cropName,
                    varietyName: s.varietyName ?? undefined,
                    packetQty: s.packetQty,
                  })),
                )
              }
            }
          } catch {
            // Remain in sample mode if session lacks mobile access.
          }
        }
      })
      .catch(() => {})

    void fetch('/api/trellis/account')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.url) setCheckoutUrl(data.url)
      })
      .catch(() => {})
  }, [])

  function toggleTheme() {
    const next = !dark
    setDark(next)
    document.documentElement.dataset.theme = next ? 'dark' : 'light'
    try {
      localStorage.setItem('trellis-theme', next ? 'dark' : 'light')
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }

  function toggleTask(id: string) {
    setDoneIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  async function handleJournalSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = noteInput.trim()
    if (!trimmed) return
    const today = new Date().toISOString().slice(0, 10)
    const displayDate = new Date(`${today}T12:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })
    setNotes((prev) => [{ id: `local-${Date.now()}`, entryDate: today, displayDate, note: trimmed }, ...prev])
    setNoteInput('')

    if (session && activeGarden) {
      try {
        await api.createJournalEntry(activeGarden.id, {
          entryDate: today,
          note: trimmed,
          weatherSnapshot: weather
            ? { tempF: weather.temp, condition: weather.kind, skyKind: weather.kind }
            : undefined,
        })
      } catch {
        // Keep optimistic entry visible.
      }
    }
  }

  async function adjustSeed(seedId: string, delta: number) {
    let nextQty = 0
    setSeeds((prev) =>
      prev.map((item) => {
        if (item.id !== seedId) return item
        nextQty = Math.max(0, item.packetQty + delta)
        return { ...item, packetQty: nextQty }
      }),
    )
    if (session && !seedId.startsWith('seed-')) {
      try {
        await api.updateSeed(seedId, { packetQty: nextQty })
      } catch {
        // Keep optimistic seed count visible.
      }
    }
  }

  async function handleZoneLookup(e: React.FormEvent) {
    e.preventDefault()
    if (!zoneQuery.trim()) return
    setBusy(true)
    try {
      const resolved = await api.zoneLookup({ query: zoneQuery.trim() })
      setActiveLocation({
        label: resolved.locationLabel,
        zone: resolved.zone,
        lat: resolved.lat,
        lng: resolved.lng,
        lastFrostDate: resolved.lastFrostDate,
        firstFrostDate: resolved.firstFrostDate,
      })
      const cal = await api.generateCalendar({
        zone: resolved.zone,
        lastFrostDate: resolved.lastFrostDate,
        firstFrostDate: resolved.firstFrostDate,
        plantSlugs: ['tomato', 'basil', 'carrot', 'lettuce'],
      })
      setCalendarRows(
        cal.rows.map((r) => ({
          slug: r.slug,
          name: r.name,
          icon: r.icon,
          label: `${r.dayLabel.split(' ')[1] ?? r.dayLabel} · ${r.action}`,
          offsetPct: r.offsetPct,
          spanPct: r.spanPct,
          action: r.action,
          date: r.date,
          harvestEstimate: `Harvest ${r.harvestStartDate.slice(5)}`,
        })),
      )
      setAuthDialog(null)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to look up zone.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setAuthError(null)
    try {
      await api.login(email.trim(), password)
      const me = await api.me()
      setSession(me)
      setAuthDialog(null)
      window.location.reload()
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleFreeSignUp(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setAuthError(null)
    try {
      const res = await fetch('/api/trellis/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'free', email: email.trim(), password }),
      })
      if (!res.ok) {
        throw new Error(
          res.status === 409
            ? 'An account with this email already exists.'
            : 'Please use a password of at least 12 characters.',
        )
      }
      await api.login(email.trim(), password)
      setAuthDialog(null)
      window.location.reload()
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.')
    } finally {
      setBusy(false)
    }
  }

  const plots = initialDemo.bed.plots
  const activeBed = liveBeds[0]
  const selectedSlug = plots[selectedSpot] ?? 'tomato'
  const selectedCrop = CROP_LOOKUP[selectedSlug] ?? CROP_LOOKUP.tomato
  const weatherLabel = weather
    ? `${weather.temp}°F · ${weather.kind === 'clear' ? 'Sunny' : weather.kind}`
    : `${initialDemo.weather.tempF}°F · ${initialDemo.weather.condition}`

  const renderPanel = (tabIndex: number) => {
    switch (tabIndex) {
      case 0:
        return (
          <div>
            <div className="trellis-banner">
              <b>☀ {weatherLabel}</b>
              <span>
                {doneIds.length} of {initialDemo.tasks.length} tasks complete
              </span>
            </div>
            {initialDemo.tasks.map((task) => {
              const checked = doneIds.includes(task.id)
              return (
                <label
                  key={task.id}
                  className={`trellis-check-label${checked ? ' is-checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTask(task.id)}
                  />
                  <span>{task.title}</span>
                </label>
              )
            })}
          </div>
        )
      case 1:
        return (
          <div>
            <strong>{initialDemo.calendarWindowLabel}</strong>
            {calendarRows.map((row) => (
              <div className="trellis-line" key={row.slug}>
                <b>{row.name}</b>
                <span
                  className="trellis-pill"
                  style={{ marginLeft: `${Math.min(36, Math.round(row.offsetPct / 2))}px` }}
                >
                  {row.label}
                </span>
              </div>
            ))}
          </div>
        )
      case 2:
        return (
          <div>
            <div className="trellis-grid">
              {plots.map((slug, idx) => {
                const crop = CROP_LOOKUP[slug] ?? CROP_LOOKUP.tomato
                return (
                  <button
                    key={`${slug}-${idx}`}
                    type="button"
                    aria-label={`${crop.name} plot ${idx + 1}`}
                    className={idx === selectedSpot ? 'is-selected' : undefined}
                    onClick={() => setSelectedSpot(idx)}
                  >
                    {crop.icon}
                  </button>
                )
              })}
            </div>
            <div className="trellis-banner" aria-live="polite">
              <b>{selectedCrop.name}</b>
              <span>{selectedCrop.tip}</span>
            </div>
          </div>
        )
      case 3:
        return (
          <div>
            <form className="trellis-form" onSubmit={handleJournalSubmit}>
              <input
                name="note"
                required
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="What changed today?"
                aria-label="Garden note"
              />
              <button type="submit">Save</button>
            </form>
            {notes.map((entry) => (
              <div className="trellis-entry" key={entry.id}>
                {entry.displayDate} · {entry.note}
              </div>
            ))}
          </div>
        )
      case 4:
      default:
        return (
          <div>
            <strong>Seed packets on hand</strong>
            {seeds.map((seed) => (
              <div className="trellis-line trellis-stock" key={seed.id}>
                <b>{seed.cropName}</b>
                <div className="trellis-stock-controls">
                  <button
                    type="button"
                    className="trellis-stock-btn"
                    disabled={seed.packetQty <= 0}
                    aria-label={`Remove ${seed.cropName} packet`}
                    onClick={() => void adjustSeed(seed.id, -1)}
                  >
                    −
                  </button>
                  <output aria-label={`${seed.cropName} packets`}>{seed.packetQty}</output>
                  <button
                    type="button"
                    className="trellis-stock-btn"
                    aria-label={`Add ${seed.cropName} packet`}
                    onClick={() => void adjustSeed(seed.id, 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
    }
  }

  return (
    <>
      <header className="trellis-header">
        <Link href="/" className="trellis-logo">
          <TrellisMark />
          <span>Trellis</span>
        </Link>
        <nav className="trellis-nav" aria-label="Primary">
          <a href="#planner">Web planner</a>
          <Link href="/plants">Plant library</Link>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="trellis-header-actions">
          <button
            type="button"
            className="trellis-btn-ghost"
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {session ? (
            <span className="trellis-btn-ghost">
              {session.distinctPlantCount}/{session.isPro ? '∞' : session.freePlantLimit} plants
            </span>
          ) : (
            <button
              type="button"
              className="trellis-btn-ghost"
              onClick={() => {
                setAuthError(null)
                setAuthDialog('signin')
              }}
            >
              Sign in
            </button>
          )}
          <a className="trellis-btn" href="#pricing">
            View plans <ArrowUpRight size={15} />
          </a>
        </div>
      </header>

      <main className="trellis-main">
        <article>
          <small className="trellis-eyebrow">✳ &nbsp; Garden planner · Web + mobile</small>
          <h1>
            Good morning,
            <br />
            <i>garden.</i>
          </h1>
          <p>
            Open Trellis to see what needs watering, what’s ready to pick, and what can wait until
            tomorrow.
          </p>
          <a
            className="trellis-btn"
            href="#planner"
            id="try"
            onClick={() => {
              const firstTab = document.querySelector<HTMLElement>(
                '#web [role="tab"][data-state="active"]',
              )
              firstTab?.focus({ preventScroll: true })
            }}
          >
            Open web planner ↓
          </a>
          <aside className="trellis-aside">Free for one garden and up to five plants.</aside>
        </article>

        <div className="trellis-scene" id="app">
          <svg
            className="trellis-art"
            viewBox="0 0 560 600"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <circle cx="413" cy="118" r="76" fill="#fff5ab" />
            <path fill="#88b569" d="M0 205Q130 135 560 350V600H0" />
            <path fill="#487b48" d="M0 430Q400 170 560 203V600H0" />
            <path fill="#205640" d="M0 317Q440 388 560 565V600H0" />
            <g fill="#95bb56">
              <ellipse cx="22" cy="420" rx="19" ry="56" transform="rotate(-25 22 420)" />
              <ellipse cx="72" cy="462" rx="19" ry="56" transform="rotate(40 72 462)" />
              <ellipse cx="16" cy="510" rx="19" ry="56" transform="rotate(-42 16 510)" />
              <ellipse cx="80" cy="568" rx="19" ry="56" transform="rotate(33 80 568)" />
              <ellipse cx="535" cy="394" rx="19" ry="56" transform="rotate(25 535 394)" />
              <ellipse cx="495" cy="459" rx="19" ry="56" transform="rotate(-38 495 459)" />
              <ellipse cx="548" cy="515" rx="19" ry="56" transform="rotate(39 548 515)" />
              <ellipse cx="488" cy="555" rx="19" ry="56" transform="rotate(-33 488 555)" />
            </g>
          </svg>

          <div className="trellis-phone">
            <div className="trellis-row">
              <b>9:41</b>
              <small>● ● ● &nbsp; ▰</small>
            </div>
            <h2>{HEADINGS[Number(phoneTab)]}</h2>
            <small>
              {activeLocation.label} &nbsp; · &nbsp; Zone {activeLocation.zone}
            </small>
            <TabsPrimitive.Root value={phoneTab} onValueChange={setPhoneTab}>
              {TAB_NAMES.map((name, idx) => (
                <TabsPrimitive.Content
                  key={name}
                  value={String(idx)}
                  className="trellis-panel"
                >
                  {renderPanel(idx)}
                </TabsPrimitive.Content>
              ))}
              <TabsPrimitive.List aria-label="Mobile preview" className="trellis-tablist">
                {TAB_NAMES.map((name, idx) => (
                  <TabsPrimitive.Trigger
                    key={name}
                    value={String(idx)}
                    className="trellis-tab"
                  >
                    {name}
                  </TabsPrimitive.Trigger>
                ))}
              </TabsPrimitive.List>
            </TabsPrimitive.Root>
          </div>
        </div>
      </main>

      <section id="planner" className="trellis-section">
        <div className="trellis-row" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <small className="trellis-eyebrow">
              My garden &nbsp; / &nbsp; {activeLocation.label} · Zone {activeLocation.zone}
            </small>
            <h2 style={{ margin: '10px 0 6px' }}>
              {activeGarden?.name || initialDemo.garden.name}
            </h2>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="trellis-btn-ghost"
              onClick={() => setAuthDialog('zone')}
            >
              Change zone ({activeLocation.zone})
            </button>
            {!session && (
              <button
                type="button"
                className="trellis-btn"
                onClick={() => {
                  setAuthError(null)
                  setAuthDialog('signup')
                }}
              >
                Save my garden free
              </button>
            )}
          </div>
        </div>
        <p style={{ maxWidth: 'none', marginBottom: 22 }}>
          Try a task, journal entry or seed count here and see it change in the{' '}
          <a href="#app">
            <u>mobile preview</u>
          </a>
          .{' '}
          {activeBed
            ? `Synced with ${activeBed.name} (${livePlantings.length} active plantings).`
            : 'Sample changes stay in sync until you reload or create a free account.'}
        </p>

        <div id="web">
          <TabsPrimitive.Root
            value={webTab}
            onValueChange={(next) => {
              setWebTab(next)
              setPhoneTab(next)
            }}
            className="trellis-workspace"
          >
            <TabsPrimitive.List aria-label="Web planner" className="trellis-tablist">
              {TAB_NAMES.map((name, idx) => (
                <TabsPrimitive.Trigger
                  key={name}
                  value={String(idx)}
                  className="trellis-tab"
                >
                  {name}
                </TabsPrimitive.Trigger>
              ))}
            </TabsPrimitive.List>
            {TAB_NAMES.map((name, idx) => (
              <TabsPrimitive.Content
                key={name}
                value={String(idx)}
                className="trellis-panel"
              >
                {renderPanel(idx)}
              </TabsPrimitive.Content>
            ))}
          </TabsPrimitive.Root>
        </div>
      </section>

      <section id="plants" className="trellis-section">
        <div className="trellis-row" style={{ flexWrap: 'wrap', marginBottom: 22 }}>
          <h2 style={{ margin: 0 }}>Plant library</h2>
          <Link href="/plants" className="trellis-btn-ghost">
            Browse all plants →
          </Link>
        </div>
        <div className="trellis-cards">
          {initialDemo.plants.slice(0, 6).map((plant) => (
            <details className="trellis-card" key={plant.slug}>
              <summary>
                {plant.icon} {plant.name}
              </summary>
              <p style={{ margin: '0 0 10px' }}>
                {plant.sunlight} · {plant.spacingIn} in apart · {plant.daysToMaturityMin}–
                {plant.daysToMaturityMax} days
              </p>
              <p style={{ margin: '0 0 12px', fontSize: 15 }}>{plant.summary}</p>
              <Link href={`/plants/${plant.slug}`} style={{ fontWeight: 700, textDecoration: 'underline' }}>
                Open growing guide →
              </Link>
            </details>
          ))}
        </div>
      </section>

      <section id="pricing" className="trellis-section">
        <h2>Grow at your pace</h2>
        <p style={{ marginBottom: 24 }}>
          Start free with five distinct plants in one garden. Upgrade for more space and more
          varieties.
        </p>
        <div className="trellis-cards trellis-cards-4">
          {PRICING_PLANS.map((plan) => (
            <div
              className="trellis-card"
              key={plan.id}
              style={
                plan.highlight
                  ? { borderColor: '#173f30', borderWidth: 2, background: '#f2f7dc' }
                  : undefined
              }
            >
              <div style={{ fontWeight: 700, fontSize: 18 }}>
                {plan.name}{' '}
                {plan.badge && (
                  <span
                    style={{
                      background: '#cce891',
                      color: '#16392b',
                      fontSize: 11,
                      padding: '3px 8px',
                      borderRadius: 99,
                      marginLeft: 6,
                    }}
                  >
                    {plan.badge}
                  </span>
                )}
              </div>
              <div style={{ font: 'bold 30px/1.2 Georgia, serif', margin: '10px 0 4px', color: '#16392b' }}>
                {plan.priceLabel}
              </div>
              <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 12 }}>
                {plan.cadenceLabel}
              </div>
              <p style={{ fontSize: 14, margin: '0 0 12px' }}>{plan.summary}</p>
              {plan.id === 'free' ? (
                <button
                  type="button"
                  className="trellis-btn-ghost"
                  onClick={() => {
                    setAuthError(null)
                    setAuthDialog('signup')
                  }}
                >
                  Start free
                </button>
              ) : checkoutUrl ? (
                <a className="trellis-btn" href={checkoutUrl}>
                  Choose {plan.name}
                </a>
              ) : (
                <Link className="trellis-btn-ghost" href="/pricing">
                  View plan details
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      <footer className="trellis-footer">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Sprout size={18} />
          <span>Trellis · Garden planner & planting calendar</span>
        </div>
        <div style={{ display: 'flex', gap: 18 }}>
          <Link href="/plants">Plant library</Link>
          <Link href="/zones/8b/what-to-plant">Zone 8b guide</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/admin">Admin</Link>
        </div>
      </footer>

      <Dialog open={authDialog !== null} onOpenChange={(open) => !open && setAuthDialog(null)}>
        <DialogContent>
          {authDialog === 'zone' && (
            <>
              <DialogTitle>Look up your USDA zone</DialogTitle>
              <DialogDescription>
                Enter a city name or USDA zone code (e.g. Portland, Denver, 7b) to recalculate
                frost dates and planting windows.
              </DialogDescription>
              <form onSubmit={handleZoneLookup} className="grid gap-3">
                <Input
                  aria-label="City or USDA zone"
                  value={zoneQuery}
                  onChange={(e) => setZoneQuery(e.target.value)}
                  placeholder="Portland, OR or 8b"
                />
                <Button type="submit" disabled={busy}>
                  {busy ? 'Looking up…' : 'Update frost dates'}
                </Button>
              </form>
            </>
          )}

          {authDialog === 'signin' && (
            <>
              <DialogTitle>Sign in to Trellis</DialogTitle>
              <DialogDescription>
                Access your gardens, beds, planting calendars, and seed inventory.
              </DialogDescription>
              <form onSubmit={handleSignIn} className="grid gap-3">
                <Input
                  type="email"
                  required
                  aria-label="Email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  type="password"
                  required
                  aria-label="Password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {authError && <p className="text-sm text-red-700">{authError}</p>}
                <Button type="submit" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              </form>
            </>
          )}

          {authDialog === 'signup' && (
            <>
              <DialogTitle>Create a free Trellis account</DialogTitle>
              <DialogDescription>
                Start free with 1 garden and up to 5 distinct plants.
              </DialogDescription>
              <form onSubmit={handleFreeSignUp} className="grid gap-3">
                <Input
                  type="email"
                  required
                  aria-label="Email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  type="password"
                  required
                  minLength={12}
                  aria-label="Password (at least 12 characters)"
                  placeholder="Password (at least 12 characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {authError && <p className="text-sm text-red-700">{authError}</p>}
                <Button type="submit" disabled={busy}>
                  {busy ? 'Creating account…' : 'Create free account'}
                </Button>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
