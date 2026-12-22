import { useEffect, useState } from 'react'
import { CheckCircle, MagnifyingGlass, WarningCircle, XCircle } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import ResolutionPanel from '../components/ResolutionPanel'
import Timeline from '../components/Timeline'
import { Badge, EmptyState, PageHeader, SkeletonRows, riskTone, statusTone } from '../components/ui'

function Ticks({ ev }: any) {
  if (!ev) return null
  const items: any[] = []
  ;['email', 'phone', 'name'].forEach((k) => {
    const v = ev[k]
    if (v?.match) items.push({ label: `${k} ${(v.score * 100).toFixed(0)}%`, ok: true })
    else if (v) items.push({ label: k, ok: false, warn: v.reason === 'missing_field' })
  })
  if (ev.ml_prob !== undefined) items.push({ label: `ML ${(ev.ml_prob * 100).toFixed(0)}%`, ok: ev.ml_prob >= 0.6 })
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {items.map((it, i) => (
        <span
          key={i}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold ${
            it.ok ? 'border-ok/25 bg-ok-soft text-ok' : it.warn ? 'border-warn/30 bg-warn-soft text-warn' : 'border-danger/25 bg-danger-soft text-danger'
          }`}
        >
          {it.ok ? <CheckCircle size={13} weight="fill" aria-hidden /> : it.warn ? <WarningCircle size={13} weight="fill" aria-hidden /> : <XCircle size={13} weight="fill" aria-hidden />}
          {it.label}
        </span>
      ))}
    </div>
  )
}

function Presence({ presence }: any) {
  if (!presence || (!presence.record_a && !presence.record_b)) return null
  const rows = [['A', presence.record_a], ['B', presence.record_b]].filter(([, o]) => o)
  if (!rows.length) return null
  return (
    <section className="mt-3 rounded-[10px] border border-line bg-surface-2 p-4" aria-label="Presence observation">
      <h3 className="text-[13px] font-bold text-ink">Presence — scope-relative observation (informational only)</h3>
      {rows.map(([side, o]: any) => (
        <div key={side} className="mt-2.5 text-[12.5px] leading-relaxed text-ink-2">
          <div>
            Record {side} <span className="tnum text-muted">(#{o.record_ref})</span>:{' '}
            <b className="text-ink">{o.record_presence}</b> <span className="text-muted">({o.basis})</span>
          </div>
          <div className="text-muted">{o.explanation}</div>
          <div className="text-[11.5px] text-muted">
            Scope: {o.scope?.source_a} ↔ {o.scope?.source_b} · {o.scope?.snapshot_a} ↔ {o.scope?.snapshot_b} · completeness{' '}
            {o.scope?.completeness_a}/{o.scope?.completeness_b}
          </div>
        </div>
      ))}
    </section>
  )
}

function ValueCell({ label, value, accent }: { label: string; value: any; accent?: boolean }) {
  const display = value === null || value === undefined || value === '' ? null : String(value)
  return (
    <div className={`rounded-[10px] border p-3.5 ${accent ? 'border-accent/25 bg-accent-soft/50' : 'border-line bg-surface-2'}`}>
      <div className={`text-[10.5px] font-semibold uppercase tracking-wider ${accent ? 'text-accent-strong' : 'text-muted'}`}>{label}</div>
      {display ? (
        <div className="tnum mt-1.5 break-words text-[14px] font-semibold text-ink">{display}</div>
      ) : (
        <div className="mt-1.5">
          <Badge tone="warn">Missing</Badge>
        </div>
      )}
    </div>
  )
}

export default function Conflicts() {
  const [data, setData] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [filterRisk, setFilterRisk] = useState('')
  const [filterStatus, setFilterStatus] = useState('pending')
  const [filterField, setFilterField] = useState('')
  const [selected, setSelected] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const activeJob = typeof window !== 'undefined' ? localStorage.getItem('activeJobId') : null
  const activeLive = typeof window !== 'undefined' ? localStorage.getItem('activeLiveSourceId') : null

  async function load(p = 1) {
    setLoading(true)
    try {
      const params: any = { limit: 20, page: p }
      if (activeJob) params.job_id = activeJob
      else if (activeLive) params.source_id = activeLive
      if (filterRisk) params.risk_level = filterRisk
      if (filterStatus) params.status = filterStatus
      if (filterField) params.field = filterField
      const r = await api.get('/conflicts', { params })
      let list = Array.isArray(r.data) ? r.data : r.data.items || r.data || []
      if (search) {
        const s = search.toLowerCase()
        list = list.filter((c: any) => String(c.id).includes(s) || (c.conflicting_fields || []).some((f: any) => f.field_name?.toLowerCase().includes(s)))
      }
      setData(list)
      setTotal(list.length)
    } catch {
      setData([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load(1); setPage(1) }, [filterRisk, filterStatus, filterField])
  useEffect(() => { load(page) }, [page])

  async function openDetail(id: number) {
    try {
      const r = await api.get(`/conflicts/${id}`)
      setSelected(r.data)
    } catch {}
  }

  const statusLabel = (c: any) =>
    ({ pending: 'Open', approved: 'Resolved', modified: 'Resolved', rejected: 'Rejected', deferred: 'Deferred' }[
      (c.resolution_status || c.status || '') as string
    ] || c.resolution_status || c.status || '—')

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Conflicts"
          description={`Field-level review queue${activeJob ? ` · Job #${activeJob}` : activeLive ? ` · Source #${activeLive}` : ''} · decisions are saved through the backend`}
          actions={
            <Badge tone="ok" dot>
              Production · ML model
            </Badge>
          }
        />
      </GsapReveal>

      <div className="mt-4 rounded-[10px] border border-info/25 bg-info-soft px-4 py-3 text-[12.5px] leading-relaxed text-ink-2" role="note">
        <span className="font-semibold text-ink">Review policy (backend decision engine):</span> POSSIBLE_MATCH, any
        HIGH/CRITICAL risk, or missing key fields → MANUAL REVIEW, so near-matches (for example “John Smith” vs “John
        Smyth”) are never auto-merged. Only MATCH + LOW risk + exact trusted ID (or exact email+phone) with zero
        contradictions is safe to resolve automatically.
      </div>

      <div className="card mt-4 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[200px] flex-1">
          <label htmlFor="conflict-search" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Search
          </label>
          <div className="relative">
            <MagnifyingGlass size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              id="conflict-search"
              placeholder="Search id / field…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              className="input w-full py-2 pl-9"
            />
          </div>
        </div>
        <div>
          <label htmlFor="conflict-risk" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Risk
          </label>
          <select id="conflict-risk" value={filterRisk} onChange={(e) => setFilterRisk(e.target.value)} className="select">
            <option value="">All risks</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div>
          <label htmlFor="conflict-status" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Status
          </label>
          <select id="conflict-status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="select">
            <option value="pending">Pending</option>
            <option value="">All status</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="deferred">Deferred</option>
          </select>
        </div>
        <div>
          <label htmlFor="conflict-field" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Field
          </label>
          <select id="conflict-field" value={filterField} onChange={(e) => setFilterField(e.target.value)} className="select">
            <option value="">All fields</option>
            <option value="email">email</option>
            <option value="phone">phone</option>
            <option value="name">name</option>
            <option value="postcode">postcode</option>
            <option value="suburb">suburb</option>
          </select>
        </div>
        <span className="ml-auto pb-2 text-[12px] text-muted">
          {total} shown · one row per field
        </span>
      </div>

      {loading ? (
        <div className="card mt-4 p-5" aria-busy="true">
          <SkeletonRows rows={6} />
        </div>
      ) : (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.35fr_1fr]">
          <section className="card overflow-hidden" aria-label="Conflicts list">
            {data.length === 0 ? (
              <EmptyState title="No conflicts in this view" message="Run Live Analysis to generate conflicts, or clear the filters to widen the queue." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="data-table w-full min-w-[680px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="table-head">
                        <th scope="col" className="px-4 py-3">ID</th>
                        <th scope="col" className="px-3 py-3">Entity · Field</th>
                        <th scope="col" className="px-3 py-3">Risk</th>
                        <th scope="col" className="px-3 py-3">Confidence</th>
                        <th scope="col" className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((c: any) => {
                        const f = (c.conflicting_fields || [])[0] || {}
                        const isSel = selected?.id === c.id
                        return (
                          <tr
                            key={c.id}
                            onClick={() => openDetail(c.id)}
                            className={`cursor-pointer border-t border-line ${isSel ? 'bg-accent-soft/60 shadow-[inset_3px_0_0_var(--color-warn)]' : ''}`}
                          >
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openDetail(c.id) }}
                                className="tnum font-bold text-accent hover:underline"
                                aria-label={`Review conflict ${c.id}`}
                              >
                                #{c.id}
                              </button>
                            </td>
                            <td className="px-3 py-3 text-ink-2">
                              <span className="tnum">#{c.record_a_id} ↔ #{c.record_b_id}</span> ·{' '}
                              <span className="font-semibold text-ink">{f.field_name || '—'}</span>
                              <span className="block max-w-[340px] truncate text-[12px] text-muted">
                                A: {f.value_a ?? f.source_value ?? '—'} · B: {f.value_b ?? f.target_value ?? '—'}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <Badge tone={riskTone(c.risk_level)}>{(c.risk_level || '—').toUpperCase()}</Badge>
                            </td>
                            <td className="tnum px-3 py-3 font-semibold text-ink">{(Math.min(c.confidence ?? 0, 0.999) * 100).toFixed(1)}%</td>
                            <td className="px-4 py-3 capitalize text-muted">{statusLabel(c)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-line px-4 py-3">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn btn-secondary px-3 py-1.5 text-[12.5px] disabled:opacity-40">
                    Previous
                  </button>
                  <span className="text-[12.5px] text-muted">Page {page}</span>
                  <button type="button" onClick={() => setPage((p) => p + 1)} className="btn btn-secondary px-3 py-1.5 text-[12.5px]">
                    Next
                  </button>
                </div>
              </>
            )}
          </section>

          <aside className="card p-5 xl:sticky xl:top-[84px]" aria-label="Conflict detail" aria-live="polite">
            <h2 className="text-[15px] font-bold text-ink">{selected ? `Conflict #${selected.id}` : 'Select a conflict'}</h2>
            {selected ? (
              <div className="mt-4 text-[13px] leading-relaxed text-ink-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Entity <b className="tnum text-ink">#{selected.entity?.record_a_id} ↔ #{selected.entity?.record_b_id}</b>
                  </span>
                  <Badge tone="warn">{(selected.field || '—').toUpperCase()}</Badge>
                  <Badge tone={riskTone(selected.risk)}>{(selected.risk || '—').toUpperCase()} risk</Badge>
                  <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <div>
                    <ValueCell label={`Source A · #${selected.source_record?.id ?? '—'}`} value={selected.field_values?.a} accent />
                    <p className="mt-1.5 truncate px-1 text-[12px] font-medium text-ink">
                      {selected.source_record?.data?.name || selected.source_record?.data?.title || '—'}
                    </p>
                    {!(selected.field_values?.a) ? (
                      <p className="truncate px-1 text-[11.5px] text-muted">{JSON.stringify(selected.source_record?.data || {}).slice(0, 80)}</p>
                    ) : null}
                  </div>
                  <div>
                    <ValueCell label={`Source B · #${selected.target_record?.id ?? '—'}`} value={selected.field_values?.b} />
                    <p className="mt-1.5 truncate px-1 text-[12px] font-medium text-ink">
                      {selected.target_record?.data?.name || selected.target_record?.data?.title || '—'}
                    </p>
                    {!(selected.field_values?.b) ? (
                      <p className="truncate px-1 text-[11.5px] text-muted">{JSON.stringify(selected.target_record?.data || {}).slice(0, 80)}</p>
                    ) : null}
                  </div>
                </div>

                <div className="inset-panel mt-3 p-3.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span>
                      Entity match{' '}
                      <b className="tnum text-ok">{(Math.min(selected.match_confidence ?? 0, 0.999) * 100).toFixed(1)}%</b>
                    </span>
                    <span className="text-[12px] text-muted">
                      Model v{selected.model_version} · Job #{selected.job_id} ({selected.job_status})
                    </span>
                  </div>
                  <Ticks ev={selected.match?.evidence || selected.evidence} />
                </div>

                <div className="inset-panel mt-2 p-3.5">
                  <h3 className="font-semibold text-ink">What differs</h3>
                  <p className="tnum mt-1">{String(selected.field_values?.a ?? 'NULL')} ↔ {String(selected.field_values?.b ?? 'NULL')}</p>
                  <p className="mt-1.5">
                    Recommendation: <b className="text-ink">{selected.recommendation}</b>{' '}
                    <span className="text-muted">({selected.evidence?.conflict_reason || ''})</span>
                  </p>
                  <p className="text-muted">
                    Risk: <b className="uppercase text-ink-2">{selected.risk}</b> ({selected.evidence?.risk_reason || ''})
                  </p>
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    Automated suggestions are shown for review — only an operator-confirmed resolution is saved, and the
                    original records are never modified in place.
                  </p>
                </div>

                <ResolutionPanel conflict={selected} onUpdate={(c: any) => { setSelected(c); load(1) }} />
                <Presence presence={selected.presence} />
                <Timeline conflictId={selected.id} />
                <button type="button" onClick={() => setSelected(null)} className="btn btn-secondary mt-3 w-full px-3 py-2 text-[13px]">
                  Close detail
                </button>
              </div>
            ) : (
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Select a conflict to compare Source A and Source B field by field, resolve it, run a dry run, and push the
                verified change. One conflict at a time.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
