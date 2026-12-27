'use client'

import { useState } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { useLabelDesigner } from '../../lib/bindex/useLabelDesigner'
import { formatCode } from '../../lib/bindex/codes'
import { airPrintPresets, type LabelBin } from '../../lib/bindex/labels'
import { quickPrint, webOutput, storage } from './labelOutput'
import './label-designer.css'

type Props = { bins: LabelBin[]; initialCode?: string; onBack?: () => void }
export function LabelDesigner({ bins, initialCode, onBack }: Props) {
  const designer = useLabelDesigner(bins, initialCode, storage)
  const [profileName, setProfileName] = useState('')
  const [page, setPage] = useState(0)
  const [showControls, setShowControls] = useState(true)
  const [activeGroup, setActiveGroup] = useState('Paper')
  const groups = new Map<string, typeof designer.controls>()
  for (const control of designer.controls)
    groups.set(control.group, [...(groups.get(control.group) ?? []), control])
  const job = designer.job
  const pages = job?.pages ?? []
  const currentPage = Math.min(page, Math.max(0, pages.length - 1))

  return (
    <section className="label-designer" aria-label="Label designer">
      <header className="ld-header">
        <div className="ld-title-wrap">
          {onBack && (
            <button
              type="button"
              className="ld-icon-button"
              onClick={onBack}
              aria-label="Back to labels"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <span className="ld-kicker">BINDEX · LABEL STUDIO</span>
            <h1>Design your labels</h1>
            <p>Match your paper size and print at 100% scale.</p>
          </div>
        </div>
        <div className="ld-header-actions">
          <button
            type="button"
            className="ld-secondary"
            onClick={() => setShowControls((value) => !value)}
          >
            <SlidersHorizontal size={16} />
            {showControls ? 'Hide settings' : 'Show settings'}
          </button>
          <button
            type="button"
            className="ld-primary"
            disabled={!job}
            onClick={() => job && webOutput(job, 'print')}
          >
            <Printer size={16} />
            Print labels
          </button>
        </div>
      </header>
      {!designer.ready && <div className="ld-loading">Preparing your label workspace…</div>}
      {designer.error && (
        <p className="ld-error" role="alert">
          {designer.error}
        </p>
      )}
      <div className="ld-layout">
        <aside className="ld-sidebar">
          <div className="ld-panel-head">
            <div>
              <h2>Inventory</h2>
              <p>
                {designer.selection.visible.length} of {bins.length} bins shown
              </p>
            </div>
            <span className="ld-count">
              {Object.values(designer.selection.copies).reduce<number>(
                (sum, count) => sum + count,
                0,
              )}{' '}
              labels
            </span>
          </div>
          <div className="ld-selection-tools">
            <input
              aria-label="Search bins"
              placeholder="Search bins…"
              value={designer.selection.search}
              onChange={(event) => designer.selection.setSearch(event.target.value)}
            />
            <select
              aria-label="Filter by room"
              value={designer.selection.room}
              onChange={(event) => designer.selection.setRoom(event.target.value)}
            >
              <option value="">All rooms</option>
              {designer.selection.rooms.map((room) => (
                <option key={room} value={room}>
                  {room}
                </option>
              ))}
            </select>
          </div>
          <div className="ld-bulk-actions">
            <button type="button" onClick={() => designer.selection.select('all')}>
              Select all
            </button>
            <button type="button" onClick={() => designer.selection.select('visible')}>
              Select shown
            </button>
            <button type="button" onClick={() => designer.selection.select('none')}>
              Clear
            </button>
            <button type="button" onClick={() => designer.selection.select('recent')}>
              Recent
            </button>
          </div>
          <div className="ld-bin-list">
            {designer.selection.visible.map((bin) => {
              const copies = designer.selection.copies[bin.code] ?? 0
              return (
                <article className={`ld-bin-row ${copies ? 'is-selected' : ''}`} key={bin.code}>
                  <button
                    type="button"
                    className="ld-bin-toggle"
                    aria-pressed={copies > 0}
                    onClick={() =>
                      designer.selection.setCopies(
                        bin.code,
                        copies ? 0 : designer.settings.quantity,
                      )
                    }
                  >
                    <span
                      className="ld-bin-icon"
                      style={{ backgroundColor: bin.color || '#317863' }}
                    >
                      {bin.icon || '▦'}
                    </span>
                    <span className="ld-bin-copy">
                      <b>{bin.name}</b>
                      <small>
                        {bin.room}
                        {bin.zoneLabel ? ` · ${bin.zoneLabel}` : ''} ·{' '}
                        {formatCode(bin.code, bin.codePrefix)}
                      </small>
                    </span>
                    <span className="ld-check">{copies ? '✓' : ''}</span>
                  </button>
                  {copies > 0 && (
                    <div className="ld-copy-control">
                      <span>Copies</span>
                      <button
                        type="button"
                        aria-label={`Remove one ${bin.name} label`}
                        onClick={() => designer.selection.setCopies(bin.code, copies - 1)}
                      >
                        −
                      </button>
                      <b>{copies}</b>
                      <button
                        type="button"
                        aria-label={`Add one ${bin.name} label`}
                        onClick={() => designer.selection.setCopies(bin.code, copies + 1)}
                      >
                        +
                      </button>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
          {designer.selection.visible.length === 0 && (
            <p className="ld-empty">No bins match this search.</p>
          )}
          <div className="ld-profile-box">
            <h3>Saved profiles</h3>
            <div className="ld-save-row">
              <input
                aria-label="Profile name"
                placeholder="Profile name"
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
              />
              <button
                type="button"
                title="Save profile"
                disabled={!job || !profileName.trim()}
                onClick={() => {
                  designer.save(profileName.trim())
                  setProfileName('')
                }}
              >
                <Save size={16} />
              </button>
            </div>
            {designer.profiles.map((name) => (
              <div className="ld-profile" key={name}>
                <button type="button" onClick={() => designer.load(name)}>
                  {name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${name} profile`}
                  onClick={() => designer.remove(name)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </aside>
        <main className="ld-workspace">
          {showControls && (
            <section className="ld-settings">
              <div className="ld-panel-head">
                <div>
                  <h2>Label settings</h2>
                  <p>Set paper and appearance before printing.</p>
                </div>
              </div>
              <div className="ld-bulk-actions">
                {Array.from(groups).map(([name]) => (
                  <button
                    type="button"
                    aria-pressed={name === (groups.has(activeGroup) ? activeGroup : 'Paper')}
                    key={name}
                    onClick={() => setActiveGroup(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="ld-control-groups">
                {Array.from(groups)
                  .filter(([name]) => name === (groups.has(activeGroup) ? activeGroup : 'Paper'))
                  .map(([group, controls]) => (
                    <fieldset className="ld-control-group" key={group}>
                      <legend>{group}</legend>
                      {controls.map((control) => (
                        <label className="ld-control" key={control.key}>
                          <span>{control.label}</span>
                          {control.options ? (
                            <select
                              value={String(control.value)}
                              onChange={(event) => designer.patch(control.key, event.target.value)}
                            >
                              {control.options.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          ) : typeof control.value === 'boolean' ? (
                            <input
                              type="checkbox"
                              checked={control.value}
                              onChange={(event) =>
                                designer.patch(control.key, event.target.checked)
                              }
                            />
                          ) : typeof control.value === 'string' ? (
                            <input
                              type="text"
                              value={control.value}
                              onChange={(event) => designer.patch(control.key, event.target.value)}
                            />
                          ) : (
                            <input
                              type="range"
                              min={control.min ?? 0}
                              max={control.max ?? 100}
                              step={['x', 'y', 'width', 'height'].includes(control.key) ? 0.1 : 1}
                              value={control.value}
                              onChange={(event) =>
                                designer.patch(control.key, Number(event.target.value))
                              }
                            />
                          )}
                          {typeof control.value === 'number' && !control.options && (
                            <output>{control.value}</output>
                          )}
                        </label>
                      ))}
                      {group === 'Paper' && (
                        <div>
                          <p>AirPrint paper shortcuts</p>
                          <div className="ld-bulk-actions" aria-label="AirPrint paper shortcuts">
                            {airPrintPresets.map((preset) => (
                              <button
                                type="button"
                                key={preset.name}
                                onClick={() => designer.patch('paper', preset.paper)}
                              >
                                {preset.name} · {preset.size}
                              </button>
                            ))}
                          </div>
                          <small>
                            On Apple devices, choose your printer and matching stock in the system
                            print dialog.
                          </small>
                        </div>
                      )}
                    </fieldset>
                  ))}
              </div>
            </section>
          )}
          <div className="ld-preview-card">
            <div className="ld-preview-top">
              <div>
                <span className="ld-kicker">LIVE PREVIEW</span>
                <h2>{job ? `${job.width} × ${job.height} mm sheet` : 'Select bins to preview'}</h2>
                <p>
                  {job
                    ? `${job.labels.length} labels · ${job.dpi} DPI · ${job.labelWidth} × ${job.labelHeight} mm each`
                    : 'Choose one or more bins from your inventory.'}
                </p>
              </div>
              {pages.length > 1 && (
                <div className="ld-pager">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <span>
                    Page {currentPage + 1} / {pages.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={currentPage >= pages.length - 1}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
            </div>
            <div className="ld-canvas">
              <div className="ld-paper">
                {job && pages[currentPage] ? (
                  <div
                    className="ld-svg-preview"
                    dangerouslySetInnerHTML={{ __html: pages[currentPage] }}
                  />
                ) : (
                  <div className="ld-preview-empty">
                    <span>▦</span>
                    <b>Your label sheet appears here</b>
                    <small>Selected bins update the preview automatically.</small>
                  </div>
                )}
              </div>
            </div>
            {job && (
              <div className="ld-output-row">
                <button
                  type="button"
                  className="ld-secondary"
                  onClick={() => webOutput(job, 'pdf')}
                >
                  <Download size={16} />
                  Save PDF
                </button>
                <button
                  type="button"
                  className="ld-secondary"
                  onClick={() => webOutput(job, 'sheet', currentPage)}
                >
                  <Download size={16} />
                  Save sheet PNG
                </button>
                <button
                  type="button"
                  className="ld-secondary"
                  onClick={() => webOutput(job, 'test')}
                >
                  Print test page
                </button>
                <button
                  type="button"
                  className="ld-secondary"
                  onClick={() => webOutput(job, 'calibrate')}
                >
                  Calibration page
                </button>
              </div>
            )}
          </div>
          {job && (
            <section className="ld-individual">
              <div className="ld-panel-head">
                <div>
                  <h2>Individual labels</h2>
                  <p>Download a single label as a PNG.</p>
                </div>
              </div>
              <div className="ld-label-thumbs">
                {job.labels.map((svg, index) => (
                  <article className="ld-thumb" key={`${index}-${svg.slice(0, 30)}`}>
                    <div
                      className="ld-thumb-image"
                      style={{ aspectRatio: job.labelWidth / job.labelHeight }}
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                    <span>Label {index + 1}</span>
                    <button type="button" onClick={() => webOutput(job, 'png', index)}>
                      <Download size={14} />
                      PNG
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
          {initialCode && bins.some((bin) => bin.code === initialCode) && (
            <button
              type="button"
              className="ld-quick-print"
              onClick={() => quickPrint(bins.find((bin) => bin.code === initialCode)!)}
            >
              <Printer size={15} />
              Quick print this bin
            </button>
          )}
        </main>
      </div>
    </section>
  )
}
