import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, EmptyState, PageHeader, StatCard, statusTone } from '../components/ui'

const chartTooltip = {
  contentStyle: {
    background: '#101c30',
    border: '1px solid rgb(148 178 232 / 0.3)',
    borderRadius: '10px',
    boxShadow: '0 16px 40px -12px rgb(0 0 0 / 0.7)',
    color: '#f2f6ff',
    fontSize: '12px',
  },
}

export default function Dashboard() {
  const [live, setLive] = useState<any>({})
  const [recon, setRecon] = useState<any>(null)
  const [health, setHealth] = useState<any>(null)
  const [sources, setSources] = useState<any[]>([])
  const [recentJobs, setRecentJobs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    api.get('/health').then((r) => setHealth(r.data)).catch(() => setHealth(null))
    try {
      let activeLive = typeof window !== 'undefined' ? localStorage.getItem('activeLiveSourceId') : null
      if (!activeLive) {
        try {
          const s = await api.get('/sources')
          const liveSrc = (s.data as any[]).find((x: any) => x.config?.live)
          if (liveSrc) { activeLive = String(liveSrc.id); localStorage.setItem('activeLiveSourceId', activeLive) }
        } catch {}
      }
      const recQ = activeLive ? `/records?limit=1&source_id=${activeLive}` : '/records?limit=1'
      const confQ = activeLive ? `/conflicts?limit=1&source_id=${activeLive}` : '/conflicts?limit=1'
      const jobsQ = activeLive ? `/jobs?source_id=${activeLive}` : '/jobs'
      const statsQ = activeLive ? `/stats/summary?source_id=${activeLive}` : '/stats/summary'
      const results = await Promise.allSettled([api.get(recQ), api.get(confQ), api.get(jobsQ), api.get('/schemas'), api.get('/sources'), api.get(statsQ)])
      const [rec, conf, jobs, schemas, srcs, stats] = results.map((r: any) => r.status === 'fulfilled' ? (r as any).value.data : null)
      setLive({
        records: rec?.total ?? rec?.length ?? null,
        conflicts: Array.isArray(conf) ? conf.length : conf?.total ?? null,
        jobs: jobs?.total ?? jobs?.items?.length ?? null,
        schemas: Array.isArray(schemas) ? schemas.length : schemas?.length ?? null,
        sources: Array.isArray(srcs) ? srcs.length : srcs?.length ?? null,
      })
      setSources(Array.isArray(srcs) ? srcs : srcs?.items || [])
      setRecentJobs(Array.isArray(jobs) ? jobs : jobs?.items || [])
      if (stats) setRecon(stats)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const dash = (v: any) => (loading && v === null ? '—' : v ?? '—')
  const distribution = recon
    ? [
        { name: 'MATCH', value: recon.matches ?? 0 },
        { name: 'POSSIBLE', value: recon.possible ?? 0 },
        { name: 'NO MATCH', value: recon.nomatch ?? 0 },
      ]
    : []
  const outcomes = recon
    ? [
        { name: 'Resolved', value: recon.resolved ?? 0 },
        { name: 'Rejected', value: recon.rejected ?? 0 },
        { name: 'Deferred', value: recon.deferred ?? 0 },
        { name: 'Sync OK', value: recon.sync_success ?? 0 },
        { name: 'Sync failed', value: recon.sync_failed ?? 0 },
      ]
    : []

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Overview"
          description={
            health
              ? `${health.app} ${health.version} · ${health.status} · Live data (DB)${recon ? ` · Scope: ${recon.mode}` : ''}`
              : 'Checking backend health… all figures below come from the live API.'
          }
          actions={
            <button type="button" onClick={load} disabled={loading} className="btn btn-secondary px-3.5 py-2 text-[13px]">
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          }
        />
      </GsapReveal>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Records" value={dash(live.records)} tone="accent" hint="Persisted records in scope" />
        <StatCard label="Data sources" value={dash(live.sources)} hint="Registered connectors" />
        <StatCard label="Conflicts" value={dash(live.conflicts)} tone="warn" hint="Returned by the conflicts API" />
        <StatCard label="Jobs" value={dash(live.jobs)} hint="Reconciliation executions" />
        <StatCard label="Schemas" value={dash(live.schemas)} hint="Known schemas" />
        <StatCard label="Matches" value={recon ? recon.matches ?? 0 : '—'} tone="ok" hint="MATCH decisions persisted" />
        <StatCard label="Auto-resolvable" value={recon ? recon.auto_resolvable ?? 0 : '—'} hint="From the decision engine" />
        <StatCard label="Manual review" value={recon ? recon.manual_review ?? 0 : '—'} tone="warn" hint="Needs an operator decision" />
      </div>

      {recon ? (
        <GsapReveal delay={0.05}>
          <section className="card mt-4 p-5" aria-label="Reconciliation statistics">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-bold text-ink">Reconciliation — persisted backend data</h2>
              <span className="text-[12px] text-muted">Mode: {recon.mode}</span>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {[
                ['MATCH', recon.matches, 'text-ok'], ['POSSIBLE', recon.possible, 'text-warn'], ['NO MATCH', recon.nomatch, 'text-muted'],
                ['Auto-resolvable', recon.auto_resolvable, 'text-accent'], ['Manual review', recon.manual_review, 'text-warn'], ['High risk', recon.high_risk, 'text-danger'],
                ['Conflicts', recon.conflicts, 'text-warn'], ['Resolved', recon.resolved, 'text-ok'], ['Rejected', recon.rejected, 'text-danger'],
                ['Deferred', recon.deferred, 'text-muted'], ['Sync success', recon.sync_success, 'text-ok'], ['Sync failed', recon.sync_failed, 'text-danger'],
              ].map(([label, val, cls]: any) => (
                <div key={label} className="inset-panel px-2.5 py-3 text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</div>
                  <div className={`tnum mt-1 text-[20px] font-bold ${cls}`}>{val ?? 0}</div>
                </div>
              ))}
            </div>
          </section>
        </GsapReveal>
      ) : !loading ? (
        <div className="card mt-4">
          <EmptyState
            title="No reconciliation statistics yet"
            message="Run a live analysis to persist matches and conflicts; charts will appear here from real backend data."
            action={
              <Link to="/live" className="btn btn-primary px-4 py-2 text-[13px]">
                Open Live Analysis <ArrowRight size={15} aria-hidden />
              </Link>
            }
          />
        </div>
      ) : null}

      {recon ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <GsapReveal delay={0.06}>
            <section className="card p-5" aria-label="Match distribution chart">
              <h3 className="text-[14px] font-bold text-ink">Match distribution</h3>
              <p className="mt-1 text-[12px] text-muted">Decision counts persisted by the matching engine.</p>
              <div className="mt-3 h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={distribution} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
                    <CartesianGrid stroke="rgb(148 178 232 / 0.16)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" stroke="#a9bcd8" fontSize={11} tickLine={false} axisLine={{ stroke: 'rgb(148 178 232 / 0.3)' }} />
                    <YAxis stroke="#a9bcd8" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'rgb(255 255 255 / 0.06)' }} />
                    <Bar dataKey="value" name="Matches" radius={[6, 6, 0, 0]}>
                      <Cell fill="#4ade80" />
                      <Cell fill="#d97706" />
                      <Cell fill="#94a3b8" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </GsapReveal>
          <GsapReveal delay={0.09}>
            <section className="card p-5" aria-label="Resolution outcomes chart">
              <h3 className="text-[14px] font-bold text-ink">Resolution outcomes</h3>
              <p className="mt-1 text-[12px] text-muted">Operator decisions and verified-sync results.</p>
              <div className="mt-3 h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={outcomes} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
                    <CartesianGrid stroke="rgb(148 178 232 / 0.16)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" stroke="#a9bcd8" fontSize={11} tickLine={false} axisLine={{ stroke: 'rgb(148 178 232 / 0.3)' }} interval={0} />
                    <YAxis stroke="#a9bcd8" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'rgb(255 255 255 / 0.06)' }} />
                    <Bar dataKey="value" name="Count" radius={[6, 6, 0, 0]}>
                      <Cell fill="#4ade80" />
                      <Cell fill="#dc2626" />
                      <Cell fill="#94a3b8" />
                      <Cell fill="#5b93ff" />
                      <Cell fill="#dc2626" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </GsapReveal>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <GsapReveal delay={0.1}>
          <section className="card p-5" aria-label="Data sources">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-ink">Data sources</h3>
              <Link to="/sources" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent hover:underline">
                Manage <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
            {sources.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted">{loading ? 'Loading sources…' : 'No sources returned by the API yet.'}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {sources.slice(0, 6).map((s: any) => (
                  <li key={s.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-semibold text-ink">{s.name}</span>{' '}
                      <span className="text-muted">#{s.id}</span>
                    </span>
                    {s.config?.live ? <Badge tone="ok">Live dataset</Badge> : null}
                    <Badge tone="neutral">{s.source_type}</Badge>
                    {s.is_active ? <Badge tone="ok" dot>Active</Badge> : <span className="text-[12px] text-muted">Inactive</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </GsapReveal>
        <GsapReveal delay={0.12}>
          <section className="card p-5" aria-label="Recent jobs">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-ink">Recent jobs</h3>
              <Link to="/jobs" className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-accent hover:underline">
                View all <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
            {recentJobs.length === 0 ? (
              <p className="mt-3 text-[13px] text-muted">{loading ? 'Loading jobs…' : 'No jobs returned by the API yet.'}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {recentJobs.slice(0, 5).map((j: any) => (
                  <li key={j.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-semibold text-ink">Job #{j.id}</span>{' '}
                      <span className="text-muted">{j.job_type}</span>
                    </span>
                    <span className="hidden text-[12px] text-muted sm:block">
                      {j.created_at ? new Date(j.created_at).toLocaleString() : ''}
                    </span>
                    <Badge tone={statusTone(j.status)} dot>
                      {j.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
              Jobs poll <span className="tnum">GET /jobs</span>; idempotency is enforced by a database unique constraint.
            </p>
          </section>
        </GsapReveal>
      </div>
    </div>
  )
}
