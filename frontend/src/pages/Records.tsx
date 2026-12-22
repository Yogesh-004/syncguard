import { useEffect, useMemo, useState } from 'react'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, EmptyState, ErrorAlert, PageHeader } from '../components/ui'

const PAGE_SIZE = 25

export default function Records() {
  const [filter, setFilter] = useState('')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [liveInfo, setLiveInfo] = useState<string>('')
  const [page, setPage] = useState(1)

  async function load() {
    setLoading(true)
    setError('')
    let activeLive = typeof window !== 'undefined' ? localStorage.getItem('activeLiveSourceId') : null
    if (!activeLive) {
      try {
        const s = await api.get('/sources')
        const liveSrc = (s.data as any[]).find((x: any) => x.config?.live)
        if (liveSrc) { activeLive = String(liveSrc.id); localStorage.setItem('activeLiveSourceId', activeLive) }
      } catch {}
    }
    const q = activeLive ? `/records?limit=500&source_id=${activeLive}` : '/records?limit=50'
    if (activeLive) setLiveInfo(`Live dataset #${activeLive} isolated — training data hidden`)
    else setLiveInfo('Training data (benchmark) — upload via Live Analysis to isolate')
    try {
      const r = await api.get(q)
      setData(r.data)
    } catch {
      setError('Could not load records from the API.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])
  useEffect(() => { setPage(1) }, [filter])

  const allItems = useMemo(() => {
    const items = data?.items || []
    if (!filter) return items
    const f = filter.toLowerCase()
    return items.filter(
      (r: any) =>
        String(r.source_id).includes(f) ||
        String(r.source_record_id ?? '').toLowerCase().includes(f) ||
        String(r.data?.name ?? '').toLowerCase().includes(f) ||
        String(r.id).includes(f),
    )
  }, [data, filter])

  const pages = Math.max(1, Math.ceil(allItems.length / PAGE_SIZE))
  const items = allItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const isLive = liveInfo.includes('Live dataset')

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Records"
          description={data ? `${Number(data.total ?? 0).toLocaleString()} total in scope · ${liveInfo}` : 'Live from the API.'}
          actions={
            <button type="button" onClick={load} disabled={loading} className="btn btn-secondary px-3.5 py-2 text-[13px]">
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          }
        />
      </GsapReveal>

      {liveInfo ? (
        <div className="mt-4">
          <Badge tone={isLive ? 'ok' : 'neutral'} dot>
            {liveInfo}
          </Badge>
        </div>
      ) : null}

      <div className="relative mt-4 max-w-[380px]">
        <label htmlFor="records-filter" className="sr-only">
          Filter records by source, record id, or name
        </label>
        <MagnifyingGlass size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <input
          id="records-filter"
          placeholder="Filter by source / id / name…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="input w-full py-2.5 pl-9"
        />
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorAlert message={error} onRetry={load} />
        </div>
      ) : null}

      <GsapReveal delay={0.04}>
        <section className="card mt-4 overflow-visible" aria-label="Records table">
          {loading ? (
            <div className="space-y-2 p-5" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton h-10 w-full" style={{ opacity: 1 - i * 0.1 }} />
              ))}
            </div>
          ) : allItems.length === 0 ? (
            <EmptyState
              title={filter ? 'No records match this filter' : 'No records in scope'}
              message={
                filter
                  ? 'Try a different source, record id, or name. Clear the filter to see all loaded records.'
                  : 'Upload a dataset from Live Analysis, or seed the demo dataset, then records will appear here.'
              }
              action={
                filter ? (
                  <button type="button" onClick={() => setFilter('')} className="btn btn-secondary px-4 py-2 text-[13px]">
                    Clear filter
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="data-table w-full min-w-[820px] border-collapse text-left text-[13.5px]">
                  <thead>
                    <tr className="table-head">
                      <th scope="col" className="px-4 py-3">ID</th>
                      <th scope="col" className="px-3 py-3">Source</th>
                      <th scope="col" className="px-3 py-3">Record</th>
                      <th scope="col" className="px-3 py-3">Name</th>
                      <th scope="col" className="px-3 py-3">Email</th>
                      <th scope="col" className="px-3 py-3">Phone</th>
                      <th scope="col" className="px-4 py-3">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r: any) => (
                      <tr key={r.id} className="border-t border-line">
                        <td className="tnum px-4 py-2.5 text-muted">{r.id}</td>
                        <td className="tnum px-3 py-2.5">{r.source_id}</td>
                        <td className="tnum px-3 py-2.5 text-ink-2">{r.source_record_id}</td>
                        <td className="px-3 py-2.5 font-medium text-ink">{r.data?.name ?? '—'}</td>
                        <td className="px-3 py-2.5 text-ink-2">{r.data?.email ?? '—'}</td>
                        <td className="tnum px-3 py-2.5 text-ink-2">{r.data?.phone ?? 'NULL'}</td>
                        <td className="tnum px-4 py-2.5 text-ink-2">{r.data?.amount ?? r.data?.transaction_amount ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
                <span className="text-[12.5px] text-muted">
                  Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, allItems.length)} of {allItems.length} loaded
                  {data?.total !== undefined && !filter ? ` · ${Number(data.total).toLocaleString()} total in scope` : ''}
                </span>
                <span className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn btn-secondary px-3 py-1.5 text-[12.5px] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-[12.5px] text-muted">
                    Page {page} of {pages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= pages}
                    onClick={() => setPage((p) => Math.min(pages, p + 1))}
                    className="btn btn-secondary px-3 py-1.5 text-[12.5px] disabled:opacity-40"
                  >
                    Next
                  </button>
                </span>
              </div>
            </>
          )}
        </section>
      </GsapReveal>
    </div>
  )
}
