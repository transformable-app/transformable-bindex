'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import './LoadPlantLibraryButton.scss'

type Model = { id: string; name: string; provider: string; modelID: string; isDefault?: boolean }
type Batch = { key: string; label: string }
type Summary = { count: number; reviewCounts?: Record<string, number>; defaultMaxReviews?: number }

export const LoadPlantLibraryButton: React.FC<{ onStatusChange?: (status: { message: string; tone: 'default' | 'success' | 'error' }) => void }> = ({ onStatusChange }) => {
  const [models, setModels] = useState<Model[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [modelId, setModelId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [customPrompt, setCustomPrompt] = useState('')
  const [drafts, setDrafts] = useState(false)
  const [busy, setBusy] = useState(false)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [mode, setMode] = useState<'seed' | 'review' | 'seed-and-review'>('seed')
  const [targetCount, setTargetCount] = useState(12)
  const [maxReviews, setMaxReviews] = useState(3)
  useEffect(() => {
    fetch('/api/trellis/load-plants?action=summary', { method: 'POST', credentials: 'include' }).then((r) => r.json()).then((data) => {
      setModels(data.models || []); setBatches(data.batches || []); setSelected((data.batches || []).map((b: Batch) => b.key)); setSummary(data)
      const preferred = (data.models || []).find((m: Model) => m.isDefault) || data.models?.[0]
      if (preferred) setModelId(preferred.id)
    }).catch(() => onStatusChange?.({ message: 'Could not load AI Models. Refresh the page and try again.', tone: 'error' }))
  }, [onStatusChange])
  const submit = async () => {
    if (busy) return
    if (!models.length) { onStatusChange?.({ message: 'Add an enabled text model in Tools → AI Models first.', tone: 'error' }); return }
    if (!selected.length && !customPrompt.trim()) { onStatusChange?.({ message: 'Select at least one plant group or enter a custom request.', tone: 'error' }); return }
    setBusy(true); onStatusChange?.({ message: 'Queueing plant library jobs…', tone: 'default' })
    try {
      const response = await fetch('/api/trellis/load-plants?action=start', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ modelId, batchKeys: selected, customPrompt, autoPublish: !drafts, mode, targetCount, maxReviews }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`)
      onStatusChange?.({ message: `Queued ${data.ingestJobs || 0} seed and ${data.reviewJobs || 0} review job(s). Track progress in System → Jobs.`, tone: 'success' })
    } catch (error) { onStatusChange?.({ message: error instanceof Error ? error.message : 'Could not queue AI plant jobs.', tone: 'error' }) }
    finally { setBusy(false) }
  }
  return <section className="trellis-ai-loader" aria-label="AI plant library tools">
    {summary && <div className="trellis-ai-loader__summary"><div><strong>{summary.count}</strong><span>plants</span></div><div><strong>{summary.reviewCounts?.unreviewed || 0}</strong><span>awaiting review</span></div><div><strong>{summary.reviewCounts?.eligible || 0}</strong><span>AI review eligible</span></div><Link href="/admin/collections/plants?where%5BadminReviewStatus%5D%5Bequals%5D=unreviewed">Review plants <span aria-hidden="true">↗</span></Link></div>}
    <details className="trellis-ai-loader__details">
      <summary><span>AI plant library</span><span className="trellis-ai-loader__summary-action">Configure and run <span aria-hidden="true">⌄</span></span></summary>
      <div className="trellis-ai-loader__form">
        <label>Run mode<select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}><option value="seed">Seed plants only</option><option value="seed-and-review">Seed and review existing</option><option value="review">Review existing only</option></select></label>
        {mode !== 'review' && <label>Plants to seed<input type="number" min={1} max={200} value={targetCount} onChange={(event) => setTargetCount(Math.max(1, Math.min(200, Number(event.target.value) || 1)))} /></label>}
        {mode !== 'seed' && <label>Reviews per plant<input type="number" min={1} max={10} value={maxReviews} onChange={(event) => setMaxReviews(Math.max(1, Math.min(10, Number(event.target.value) || 1)))} /></label>}
        <label>AI model<select value={modelId} onChange={(event) => setModelId(event.target.value)}>{models.map((model) => <option key={model.id} value={model.id}>{model.name} · {model.provider}</option>)}</select></label>
        {mode !== 'review' && <>
          <fieldset><legend>Plant groups</legend><div className="trellis-ai-loader__groups">{batches.map((batch) => <label key={batch.key}><input type="checkbox" checked={selected.includes(batch.key)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, batch.key] : current.filter((key) => key !== batch.key))} />{batch.label}</label>)}</div></fieldset>
          <label className="trellis-ai-loader__wide">Custom request<input value={customPrompt} onChange={(event) => setCustomPrompt(event.target.value)} placeholder="e.g. heirloom peppers for short summers" /></label>
          <label className="trellis-ai-loader__check"><input type="checkbox" checked={drafts} onChange={(event) => setDrafts(event.target.checked)} />Save new plants as drafts</label>
        </>}
        <button type="button" disabled={busy} onClick={() => void submit()}>{busy ? 'Queueing…' : mode === 'review' ? 'Run AI reviews' : 'Load plants with AI'}</button>
      </div>
    </details>
  </section>
}
