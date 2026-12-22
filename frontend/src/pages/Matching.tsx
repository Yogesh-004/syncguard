import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, MagnifyingGlass, WarningCircle, XCircle } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, ConfidenceMeter, EmptyState, PageHeader, riskTone, SkeletonRows } from '../components/ui'

function Ticks({ evidence }: any) {
  const items: any[] = []
  const fs = evidence?.field_scores
  if (fs) {
    Object.entries(fs).forEach(([k, v]: any) => items.push({ label: `${k} ${(Number(v) * 100).toFixed(0)}%`, ok: Number(v) >= 0.5 }))
  } else {
    const core = ['email', 'phone', 'name']
    core.forEach((k) => {
      const v = evidence?.[k]
      if (v?.match) items.push({ label: `${k} ${(v.score * 100).toFixed(0)}%`, ok: true })
      else if (v) items.push({ label: k, ok: false, warn: v.reason === 'missing_field' })
    })
  }
  if (evidence?.ml_prob !== undefined) items.push({ label: `ML ${(evidence.ml_prob * 100).toFixed(0)}%`, ok: evidence.ml_prob >= 0.6 })
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {items.map((it: any, i: number) => (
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

function topEvidence(ev: any) {
  if (!ev) return ''
  const fe = ev.field_evidence?.fields || []
  const pos = fe.filter((f: any) => ['EXACT_MATCH', 'STRONG_MATCH'].includes(f.status)).map((f: any) => f.field)
  const neg = fe.filter((f: any) => f.status === 'MISMATCH').map((f: any) => f.field)
  const parts: string[] = []
  if (pos.length) parts.push(pos.slice(0, 3).join(', '))
  if (neg.length) parts.push(neg.slice(0, 2).join(', '))
  return parts.join(' · ') || '—'
}

function whyText(ev: any) {
  if (!ev) return ''
  const parts: string[] = []
  if (ev.email?.match) parts.push('Email exact match')
  if (ev.phone?.match) parts.push('phone normalized exact')
  if (ev.name) parts.push(`name ${(ev.name.score * 100).toFixed(0)}% similarity`)
  return parts.join(' · ') || 'Model probability above the decision threshold'
}

function decisionTone(d: string) {
  return d === 'MATCH' ? 'ok' : d === 'NO_MATCH' ? 'neutral' : 'warn'
}

export default function Matching() {
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<any>({})
  const [thresholds, setThresholds] = useState<any>({})
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [decision, setDecision] = useState('')
  const [selected, setSelected] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const activeJob = typeof window !== 'undefined' ? localStorage.getItem('activeJobId') : null
  const activeLive = typeof window !== 'undefined' ? localStorage.getItem('activeLiveSourceId') : null

  async function load(p = 1) {
    setLoading(true)
    try {
      const params: any = { limit: 20, page: p }
      if (activeJob) params.job_id = activeJob
      else if (activeLive) params.source_id = activeLive
      if (['MATCH', 'POSSIBLE_MATCH', 'NO_MATCH'].includes(decision)) params.decision = decision
      const r = await api.get('/matches', { params })
      let list = r.data.items || []
      if (decision === 'AUTO') list = list.filter((m: any) => m.auto_resolvable)
      else if (decision === 'MANUAL') list = list.filter((m: any) => !m.auto_resolvable)
      else if (decision === 'HIGH_RISK') list = list.filter((m: any) => (m.risk || m.evidence?.risk) === 'HIGH' || (m.risk || m.evidence?.risk) === 'CRITICAL')
      if (search) {
        const s = search.toLowerCase()
        list = list.filter((m: any) => String(m.record_a_id).includes(s) || String(m.record_b_id).includes(s) || String(m.id).includes(s) || JSON.stringify(m.evidence || '').toLowerCase().includes(s))
      }
      setItems(list)
      setTotal(r.data.total ?? list.length)
      setCounts(r.data.counts || {})
      setThresholds(r.data.thresholds || {})
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load(1); setPage(1) }, [decision])
  useEffect(() => { load(page) }, [page])

  async function openDetail(id: number) {
    try {
      const r = await api.get(`/matches/${id}`)
      setSelected(r.data)
    } catch {}
  }

  const modeLine = `Live · persisted DB matches (read-only)${activeJob ? ` · Job #${activeJob}` : activeLive ? ` · Source #${activeLive}` : ''} · Model v1.0.0`

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Matching"
          description={modeLine}
          actions={
            <Badge tone="ok" dot>
              Production · ML model
            </Badge>
          }
        />
      </GsapReveal>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-label="Match counts">
        {[
          ['MATCH', counts.MATCH],
          ['POSSIBLE', counts.POSSIBLE_MATCH],
          ['NO MATCH', counts.NO_MATCH],
          ['AUTO-RESOLVABLE', items.filter((m: any) => m.auto_resolvable).length],
          ['MANUAL REVIEW', items.filter((m: any) => !m.auto_resolvable).length],
        ].map(([label, val]: any) => (
          <div key={label} className="card px-4 py-3.5 text-center">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">{label}</div>
            <div className="tnum mt-1 text-[22px] font-bold leading-none text-ink">{val ?? '?'}</div>
          </div>
        ))}
      </div>

      <div className="card mt-4 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="match-search" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Search
          </label>
          <div className="relative">
            <MagnifyingGlass size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              id="match-search"
              placeholder="Search match / record id…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1)}
              className="input w-full py-2 pl-9"
            />
          </div>
        </div>
        <div>
          <label htmlFor="match-decision" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Decision
          </label>
          <select id="match-decision" value={decision} onChange={(e) => setDecision(e.target.value)} className="select">
            <option value="">ALL ({total})</option>
            <option value="MATCH">MATCH ({counts.MATCH ?? '?'})</option>
            <option value="POSSIBLE_MATCH">POSSIBLE ({counts.POSSIBLE_MATCH ?? '?'})</option>
            <option value="NO_MATCH">NO MATCH ({counts.NO_MATCH ?? '?'})</option>
            <option value="AUTO">AUTO-RESOLVABLE</option>
            <option value="MANUAL">MANUAL REVIEW</option>
            <option value="HIGH_RISK">HIGH RISK</option>
          </select>
        </div>
        <button type="button" onClick={() => load(page)} disabled={loading} className="btn btn-primary px-4 py-2 text-[13px]">
          {loading ? 'Loading…' : 'Refresh'}
        </button>
        <Link to="/live" className="btn btn-secondary px-4 py-2 text-[13px]">
          New analysis
        </Link>
        <p className="w-full text-[12px] leading-relaxed text-muted sm:ml-auto sm:w-auto sm:text-right">
          {thresholds.MATCH !== undefined
            ? `Decision thresholds (server config): MATCH ≥ ${thresholds.MATCH} · POSSIBLE ${thresholds.POSSIBLE_MATCH}–${thresholds.MATCH} · NO MATCH < ${thresholds.POSSIBLE_MATCH}`
            : `${total} persisted matches`}
        </p>
      </div>

      {loading ? (
        <div className="card mt-4 p-5" aria-busy="true">
          <SkeletonRows rows={6} />
        </div>
      ) : (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.45fr_1fr]">
          <section className="card overflow-hidden" aria-label="Matches">
            {items.length === 0 ? (
              <EmptyState
                title="No persisted matches in this view"
                message="Run a live analysis first, or clear the search and filters. Matches appear here once the matching engine persists them."
                action={
                  <Link to="/live" className="btn btn-primary px-4 py-2 text-[13px]">
                    Open Live Analysis
                  </Link>
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="data-table w-full min-w-[760px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="table-head">
                        <th scope="col" className="px-4 py-3">Match</th>
                        <th scope="col" className="px-3 py-3">Entity pair</th>
                        <th scope="col" className="px-3 py-3">Decision</th>
                        <th scope="col" className="px-3 py-3">ML score</th>
                        <th scope="col" className="px-3 py-3">Final confidence</th>
                        <th scope="col" className="px-3 py-3">Risk</th>
                        <th scope="col" className="px-4 py-3">Auto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((m: any) => {
                        const risk = m.risk || m.evidence?.risk
                        const isSel = selected?.id === m.id
                        return (
                          <tr
                            key={m.id}
                            onClick={() => openDetail(m.id)}
                            className={`cursor-pointer border-t border-line ${isSel ? 'bg-accent-soft/60 shadow-[inset_3px_0_0_var(--color-accent)]' : ''}`}
                          >
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openDetail(m.id) }}
                                className="tnum font-bold text-accent hover:underline"
                                aria-label={`View match ${m.id} details`}
                              >
                                #{m.id}
                              </button>
                            </td>
                            <td className="px-3 py-3">
                              <span className="tnum text-ink">#{m.record_a_id} ↔ #{m.record_b_id}</span>{' '}
                              <span className="text-muted">· job {m.job || '—'}</span>
                              <div className="mt-0.5 text-[11.5px] text-muted">{topEvidence(m.evidence)}</div>
                            </td>
                            <td className="px-3 py-3">
                              <Badge tone={decisionTone(m.decision || 'MATCH')}>
                                {(m.decision || 'MATCH').replace('_', ' ')}
                                {m.evidence?.sampled ? ' · sample' : ''}
                              </Badge>
                            </td>
                            <td className="tnum px-3 py-3 text-muted">{(((m.model_score ?? m.confidence) ?? 0) * 100).toFixed(1)}%</td>
                            <td className="tnum px-3 py-3 font-bold text-ink">{(Math.min(m.confidence ?? 0, 0.999) * 100).toFixed(1)}%</td>
                            <td className="px-3 py-3">
                              <Badge tone={riskTone(risk)}>{risk || '—'}</Badge>
                            </td>
                            <td className={`px-4 py-3 font-bold ${m.auto_resolvable ? 'text-ok' : 'text-faint'}`}>{m.auto_resolvable ? 'YES' : 'NO'}</td>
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

          <aside className="card p-5 xl:sticky xl:top-[84px]" aria-label="Match detail" aria-live="polite">
            <h2 className="text-[15px] font-bold text-ink">{selected ? `${(selected.decision || 'MATCH').replace('_', ' ')} #${selected.id}` : 'Select a match'}</h2>
            {selected ? (
              <div className="mt-4 text-[13px] leading-relaxed text-ink-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="inset-panel p-3">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-accent">Source record</div>
                    <div className="mt-1 font-semibold text-ink">
                      #{selected.record_a?.id} {selected.record_a?.data?.name || ''}
                    </div>
                    <div className="tnum text-[12px] text-muted">{selected.record_a?.source_record_id}</div>
                  </div>
                  <div className="inset-panel p-3">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Target record</div>
                    <div className="mt-1 font-semibold text-ink">
                      #{selected.record_b?.id} {selected.record_b?.data?.name || ''}
                    </div>
                    <div className="tnum text-[12px] text-muted">{selected.record_b?.source_record_id}</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge tone={decisionTone(selected.decision || 'MATCH')}>{(selected.decision || 'MATCH').replace('_', ' ')}</Badge>
                  <Badge tone={riskTone(selected.risk)}>Risk: {selected.risk || '—'}</Badge>
                  <span className="text-[12px] text-muted">{selected.risk_reason || ''}</span>
                </div>

                <div className="mt-4 space-y-3">
                  <ConfidenceMeter value={Math.min(selected.confidence ?? 0, 0.999)} label="Final confidence (model estimate — not a guarantee of correctness)" />
                  <div className="tnum text-[12px] text-muted">Model score {(selected.model_score ?? 0) * 100 ? ((selected.model_score ?? 0) * 100).toFixed(1) : '—'}% · Auto-resolvable: <b className={selected.auto_resolvable ? 'text-ok' : 'text-warn'}>{selected.auto_resolvable ? 'YES' : 'NO'}</b></div>
                </div>

                <p className="mt-3 text-[12.5px] text-muted">
                  Recommendation: <span className="font-semibold text-ink">{selected.recommendation || '—'}</span> · Verification:{' '}
                  {(selected.evidence?.verification_status || 'NEEDS_REVIEW').replace(/_/g, ' ')}
                </p>
                {selected.penalties && Object.keys(selected.penalties).length > 0 ? (
                  <p className="mt-2 rounded-[8px] border border-warn/30 bg-warn-soft px-3 py-2 text-[12px] text-warn">
                    Penalties: {Object.entries(selected.penalties).map(([k, v]: any) => `${k} ${typeof v === 'number' ? '-' + v : v}`).join(' · ')}
                  </p>
                ) : null}
                <p className="mt-2 text-[12px] text-muted">
                  Model: SyncGuard Matcher v{selected.model_version} · Job #{selected.job_id} ({selected.job_status})
                </p>
                <p className="mt-1 text-[12px] text-muted">
                  Candidate because: {(selected.evidence?.blocking_reasons || ['exhaustive']).join(' + ')} (blocking evidence — candidate generation only, not a match signal)
                </p>

                <h3 className="mt-4 text-[13px] font-bold text-ink">Field evidence</h3>
                <Ticks evidence={selected.evidence} />
                <div className="mt-2 space-y-1.5">
                  {selected.field_evidence?.fields?.map((f: any) => (
                    <div key={f.field} className="flex items-center gap-3 rounded-[8px] bg-surface-2 px-3 py-2 text-[12px]">
                      <span className="min-w-0 flex-1 truncate font-medium capitalize text-ink">{f.field.replace(/_/g, ' ')}</span>
                      <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                        <span
                          className={`block h-full rounded-full ${f.status === 'EXACT_MATCH' || f.status === 'STRONG_MATCH' ? 'bg-ok' : f.status === 'PARTIAL_MATCH' ? 'bg-warn' : f.status === 'MISMATCH' ? 'bg-danger' : 'bg-faint'}`}
                          style={{ width: `${Math.round((f.similarity ?? 0) * 100)}%` }}
                        />
                      </span>
                      <span className={`tnum shrink-0 font-semibold ${f.status === 'EXACT_MATCH' || f.status === 'STRONG_MATCH' ? 'text-ok' : f.status === 'PARTIAL_MATCH' ? 'text-warn' : f.status === 'MISMATCH' ? 'text-danger' : 'text-muted'}`}>
                        {(f.similarity * 100).toFixed(1)}% {f.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="mt-4 rounded-[8px] bg-surface-2 px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-2">
                  <span className="font-semibold text-ink">Why this decision:</span> {whyText(selected.evidence)}
                </p>
                <button type="button" onClick={() => setSelected(null)} className="btn btn-secondary mt-4 w-full px-3 py-2 text-[13px]">
                  Close detail
                </button>
              </div>
            ) : (
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Select a match to see the source and target records, per-field evidence, penalties, and why the engine
                reached its decision. Source records stay intact — a match is a relationship, not a merge.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
