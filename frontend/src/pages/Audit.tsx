import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, EmptyState, PageHeader, SkeletonRows } from '../components/ui'

export default function Audit() {
  const [logs, setLogs] = useState<any[]>([])
  const [filter, setFilter] = useState('')
  const [filterAction, setFilterAction] = useState('')
  const _activeLive = typeof window !== 'undefined' ? localStorage.getItem('activeLiveSourceId') : null
  const [scopeMode, setScopeMode] = useState(_activeLive ? 'LIVE_SOURCE' : 'ALL')
  const [scopeJob, setScopeJob] = useState(typeof window !== 'undefined' ? localStorage.getItem('activeJobId') || '' : '')
  const [scopeSource, setScopeSource] = useState(_activeLive || '')
  const [scopeInfo, setScopeInfo] = useState<any>({})
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [selected, setSelected] = useState<any>(null)

  async function load() {
    setLoading(true)
    try {
      const params: any = { limit: 50 }
      if (scopeMode === 'LIVE_JOB' && scopeJob) params.job_id = scopeJob
      else if (scopeMode === 'LIVE_SOURCE' && scopeSource) params.source_id = scopeSource
      const r = await api.get(`/audit-logs`, { params })
      setLogs(r.data.items || [])
      setTotal(r.data.total || 0)
      setScopeInfo(r.data.scope || {})
    } catch {
      setLogs([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
    const iv = setInterval(load, 5000)
    return () => clearInterval(iv)
  }, [scopeMode, scopeJob, scopeSource])

  const filtered = logs.filter((l) => {
    if (filter && !(l.action?.includes(filter) || l.entity_type?.includes(filter) || String(l.entity_id).includes(filter) || JSON.stringify(l.details || '').includes(filter))) return false
    if (filterAction && l.action !== filterAction) return false
    return true
  })

  const actions = useMemo(() => Array.from(new Set(logs.map((l) => l.action).filter(Boolean))).slice(0, 8), [logs])
  const actionCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of logs) if (l.action) m.set(l.action, (m.get(l.action) || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [logs])

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Audit Trail"
          description="Immutable pipeline events from the backend. Select any row to inspect its stored details."
          actions={
            <>
              <Badge tone="ok" dot>
                Live · {total} logs
              </Badge>
              <button type="button" onClick={load} className="btn btn-secondary px-3.5 py-2 text-[13px]">
                Refresh
              </button>
            </>
          }
        />
      </GsapReveal>

      <div className="card mt-5 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label htmlFor="audit-scope" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Scope
          </label>
          <select id="audit-scope" value={scopeMode} onChange={(e) => setScopeMode(e.target.value)} className="select">
            <option value="ALL">All events</option>
            <option value="LIVE_JOB">Live — by job</option>
            <option value="LIVE_SOURCE">Live — by source</option>
          </select>
        </div>
        {scopeMode === 'LIVE_JOB' && (
          <div>
            <label htmlFor="audit-job" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
              Job ID
            </label>
            <input id="audit-job" placeholder="Job ID…" value={scopeJob} onChange={(e) => setScopeJob(e.target.value)} className="input w-[120px]" />
          </div>
        )}
        {scopeMode === 'LIVE_SOURCE' && (
          <div>
            <label htmlFor="audit-source" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
              Source ID
            </label>
            <input id="audit-source" placeholder="Source ID…" value={scopeSource} onChange={(e) => setScopeSource(e.target.value)} className="input w-[130px]" />
          </div>
        )}
        <div className="min-w-[220px] flex-1">
          <label htmlFor="audit-search" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Search
          </label>
          <div className="relative">
            <MagnifyingGlass size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              id="audit-search"
              placeholder="Search action, entity, id, details…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="input w-full py-2 pl-9"
            />
          </div>
        </div>
        <div>
          <label htmlFor="audit-action" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Action
          </label>
          <select id="audit-action" value={filterAction} onChange={(e) => setFilterAction(e.target.value)} className="select">
            <option value="">All actions</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <span className="pb-2 text-[12px] text-muted">
          {filtered.length}/{total} shown · auto-refresh 5s
          {scopeInfo.mode ? ` · scope: ${scopeInfo.mode}` : ''}
        </span>
      </div>

      <GsapReveal delay={0.04}>
        <section className="card mt-4 p-5" aria-label="Visible event summary">
          <h2 className="text-[14px] font-bold text-ink">Visible events by action</h2>
          <p className="mt-1 text-[12.5px] text-muted">Counts derived from the events currently loaded — they update with scope and refresh.</p>
          {actionCounts.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted">{loading ? 'Loading…' : 'No events in the current scope yet.'}</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {actionCounts.map(([action, count]) => (
                <span key={action} className="inline-flex items-center gap-2 rounded-[8px] border border-line bg-surface-2 px-3 py-1.5 text-[12.5px]">
                  <span className="font-medium text-ink-2">{action}</span>
                  <span className="tnum font-bold text-ink">{count}</span>
                </span>
              ))}
            </div>
          )}
        </section>
      </GsapReveal>

      {loading && logs.length === 0 ? (
        <div className="card mt-4 p-5" aria-busy="true">
          <SkeletonRows rows={6} />
        </div>
      ) : (
        <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.35fr_1fr]">
          <section className="card overflow-hidden" aria-label="Audit events">
            {filtered.length === 0 ? (
              <EmptyState
                title="No audit events match"
                message="Clear the search or widen the scope. Resolving a conflict writes new entries here within a few seconds."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table w-full min-w-[700px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="table-head">
                      <th scope="col" className="px-4 py-3">Time</th>
                      <th scope="col" className="px-3 py-3">Action</th>
                      <th scope="col" className="px-3 py-3">Entity · Details</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((log: any) => (
                      <tr
                        key={log.id}
                        onClick={() => setSelected(log)}
                        className={`cursor-pointer border-t border-line ${selected?.id === log.id ? 'bg-accent-soft/60 shadow-[inset_3px_0_0_var(--color-info)]' : ''}`}
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-[12px] text-muted">
                          {log.created_at ? new Date(log.created_at).toLocaleString() : '—'}
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setSelected(log) }}
                            className="max-w-[180px] truncate rounded-full border border-line bg-surface-2 px-2.5 py-1 align-middle text-[11.5px] font-semibold text-ink-2 hover:border-accent/40 hover:text-accent-strong"
                            aria-label={`Inspect audit log ${log.id}`}
                          >
                            {log.action}
                          </button>
                        </td>
                        <td className="max-w-[420px] px-3 py-3">
                          <div className="font-semibold text-ink">
                            {log.entity_type} <span className="tnum text-muted">#{log.entity_id}</span>
                          </div>
                          <div className="truncate text-[12px] text-muted">
                            {log.details ? Object.entries(log.details).map(([k, v]: any) => `${k}: ${v}`).join(' · ') : ''}
                            {log.job_id ? ` · job ${log.job_id}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={log.error ? 'danger' : 'ok'} dot>
                            {log.error ? 'Failed' : 'Success'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <aside className="card p-5 xl:sticky xl:top-[84px]" aria-label="Audit log detail" aria-live="polite">
            <h2 className="text-[15px] font-bold text-ink">{selected ? `Log #${selected.id}` : 'Select a log entry'}</h2>
            {selected ? (
              <div className="mt-4 text-[13px] leading-relaxed">
                <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2">
                  <dt className="text-muted">Action</dt>
                  <dd className="font-semibold text-ink">{selected.action}</dd>
                  <dt className="text-muted">Entity</dt>
                  <dd className="text-ink-2">{selected.entity_type} #{selected.entity_id}</dd>
                  <dt className="text-muted">Time</dt>
                  <dd className="text-ink-2">{selected.created_at ? new Date(selected.created_at).toLocaleString() : '—'}</dd>
                  <dt className="text-muted">Request</dt>
                  <dd className="tnum break-all text-[12px] text-ink-2">{selected.request_id || '—'}</dd>
                  <dt className="text-muted">Job</dt>
                  <dd className="text-ink-2">{selected.job_id || '—'}</dd>
                  <dt className="text-muted">Source</dt>
                  <dd className="text-ink-2">{selected.source_id || '—'}</dd>
                </dl>

                <h3 className="mt-4 text-[13px] font-bold" style={{ color: '#f2f6ff' }}>Stored details</h3>
                <pre className="mt-2 max-h-[220px] overflow-auto rounded-[8px] border border-line bg-navy-950/80 p-3 text-[11.5px] leading-relaxed text-[#c7d5ea]">
                  {JSON.stringify(selected.details || {}, null, 2)}
                </pre>

                <p className="mt-3 text-[12px] leading-relaxed text-muted">
                  Stored immutably in <span className="tnum">audit_logs</span>; conflict decisions also write{' '}
                  <span className="tnum">resolution_logs</span>. Verify with{' '}
                  <span className="tnum">GET /audit-logs?limit=50</span> and <span className="tnum">GET /jobs</span>.
                </p>

                <div className="mt-4 flex gap-2">
                  <button type="button" onClick={() => setSelected(null)} className="btn btn-secondary flex-1 px-3 py-2 text-[13px]">
                    Close
                  </button>
                  <Link to="/conflicts" className="btn btn-primary flex-1 px-3 py-2 text-center text-[13px]">
                    Go to Conflicts
                  </Link>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Select an event to inspect its stored action, entity, identifiers, and details JSON. Actor identities are
                shown only when the backend records them — nothing is inferred here. Actions taken in{' '}
                <Link to="/conflicts" className="font-semibold text-accent hover:underline">
                  Conflicts
                </Link>{' '}
                appear with the 5-second refresh.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  )
}
