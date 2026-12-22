import { useEffect, useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, EmptyState, ErrorAlert, PageHeader, SkeletonRows, statusTone } from '../components/ui'

export default function Jobs() {
  const [data, setData] = useState<any>(null)
  const [filter, setFilter] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [lastRefresh, setLastRefresh] = useState('')

  async function load() {
    try {
      const activeLive = typeof window !== 'undefined' ? localStorage.getItem('activeLiveSourceId') : null
      const srcQ = activeLive ? `&source_id=${activeLive}` : ''
      const r = await api.get(`/jobs?limit=20${filter ? `&status=${filter}` : ''}${srcQ}`)
      setData(r.data)
      setError('')
      setLastRefresh(new Date().toLocaleTimeString())
    } catch {
      setError('Could not refresh jobs from the API. Showing the last loaded list.')
    }
  }
  useEffect(() => {
    load()
    const iv = setInterval(load, 3000)
    return () => clearInterval(iv)
  }, [filter])

  async function create() {
    setCreating(true)
    try {
      await api.post('/jobs', { job_type: 'reconciliation', source_id: '1', idempotency_key: `job-${Date.now()}` })
      load()
    } catch {
      setError('Job creation failed. Check the server response and try again.')
    } finally {
      setCreating(false)
    }
  }

  const items = data?.items || []

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Jobs"
          description="Background reconciliation and sync runs. Progress is shown only when the backend reports it."
          actions={
            <>
              <label htmlFor="job-status-filter" className="sr-only">
                Filter by status
              </label>
              <select id="job-status-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="select w-[150px]">
                <option value="">All statuses</option>
                <option>queued</option>
                <option>processing</option>
                <option>completed</option>
                <option>failed</option>
              </select>
              <button type="button" onClick={load} className="btn btn-secondary px-3.5 py-2 text-[13px]">
                Refresh
              </button>
              <button type="button" onClick={create} disabled={creating} className="btn btn-primary px-3.5 py-2 text-[13px]">
                <Plus size={15} weight="bold" aria-hidden /> {creating ? 'Creating…' : 'New job'}
              </button>
            </>
          }
        />
      </GsapReveal>

      <p className="mt-3 text-[12.5px] text-muted" role="status">
        {data ? `${data.total} total` : ''} · Auto-refresh every 3s{lastRefresh ? ` · Last refreshed ${lastRefresh}` : ''}
      </p>

      {error ? (
        <div className="mt-3">
          <ErrorAlert message={error} onRetry={load} />
        </div>
      ) : null}

      <GsapReveal delay={0.04}>
        <section className="card mt-4 overflow-hidden" aria-label="Jobs list">
          {!data ? (
            <div className="p-5">
              <SkeletonRows rows={4} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="No jobs found"
              message={filter ? 'No jobs match this status filter.' : 'Create a reconciliation job, or start one from Live Analysis.'}
              action={
                !filter ? (
                  <button type="button" onClick={create} disabled={creating} className="btn btn-primary px-4 py-2 text-[13px]">
                    <Plus size={15} weight="bold" aria-hidden /> New job
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table w-full min-w-[760px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="table-head">
                    <th scope="col" className="px-5 py-3">Job</th>
                    <th scope="col" className="px-4 py-3">Type</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Progress</th>
                    <th scope="col" className="px-4 py-3">Created</th>
                    <th scope="col" className="px-5 py-3">Error</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((j: any) => {
                    const hasProgress = typeof j.progress === 'number'
                    return (
                      <tr key={j.id} className="border-t border-line align-top">
                        <td className="px-5 py-3 font-semibold text-ink">#{j.id}</td>
                        <td className="px-4 py-3 text-ink-2">{j.job_type}</td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone(j.status)} dot>
                            {j.status}
                          </Badge>
                        </td>
                        <td className="min-w-[170px] px-4 py-3">
                          {hasProgress ? (
                            <span className="flex items-center gap-2.5">
                              <span
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={Math.round(j.progress)}
                                aria-label={`Job ${j.id} progress ${Math.round(j.progress)} percent`}
                                className="h-2 w-[130px] overflow-hidden rounded-full bg-surface-3"
                              >
                                <span
                                  className={`block h-full rounded-full transition-[width] duration-500 ${j.status === 'failed' ? 'bg-danger' : 'bg-accent'}`}
                                  style={{ width: `${Math.max(0, Math.min(100, j.progress))}%` }}
                                />
                              </span>
                              <span className="tnum text-[12px] text-muted">{Math.round(j.progress)}%</span>
                            </span>
                          ) : (
                            <span className="text-muted">Not reported</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-muted">
                          {j.created_at ? new Date(j.created_at).toLocaleString() : '—'}
                        </td>
                        <td className="max-w-[260px] px-5 py-3 text-[12.5px] leading-snug text-danger">
                          {j.error_message || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </GsapReveal>
    </div>
  )
}
