import { useEffect, useState } from 'react'
import { Plus, Trash, Wrench } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, ConfirmDialog, EmptyState, ErrorAlert, PageHeader, SkeletonRows } from '../components/ui'

export default function Sources() {
  const [data, setData] = useState<any[]>([])
  const [name, setName] = useState('CRM')
  const [type, setType] = useState('csv')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<any>(null)
  const [deleting, setDeleting] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const r = await api.get('/sources')
      setData(Array.isArray(r.data) ? r.data : r.data.items || [])
    } catch {
      setError('Could not load sources from the API. Existing entries below may be stale.')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  async function create() {
    setMsg('')
    try {
      const r = await api.post('/sources', { name, source_type: type })
      setMsg(`Created #${r.data.id}`)
      load()
    } catch (e: any) {
      setMsg(e?.response?.data?.detail || 'Failed')
    }
  }

  async function del(id: number) {
    setDeleting(true)
    try {
      await api.delete(`/sources/${id}`)
      load()
    } catch (e: any) {
      setMsg(e?.response?.data?.detail || 'Delete failed')
    } finally {
      setDeleting(false)
      setPendingDelete(null)
    }
  }

  async function validate(kind: string) {
    setMsg('')
    try {
      const r = await api.get(`/connectors/${kind}/validate?source=data/demo/records.${kind === 'rest' ? 'csv' : kind}`)
      setMsg(JSON.stringify(r.data))
    } catch (e: any) {
      setMsg('Validate failed — the demo file named by the server is not available, but the connector endpoint responded. Check the server logs.')
    }
  }

  return (
    <div>
      <GsapReveal>
        <PageHeader
          title="Sources"
          description="Manage CSV, JSON, and REST connectors. A source is shown as active only when the backend reports it active."
        />
      </GsapReveal>

      <GsapReveal delay={0.04}>
        <section className="card mt-5 p-5" aria-label="Create source">
          <h2 className="text-[14px] font-bold text-ink">Register a source</h2>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="source-name" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Name
              </label>
              <input id="source-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="name" className="input w-[220px]" />
            </div>
            <div>
              <label htmlFor="source-type" className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Type
              </label>
              <select id="source-type" value={type} onChange={(e) => setType(e.target.value)} className="select w-[140px]">
                <option>csv</option>
                <option>json</option>
                <option>rest</option>
              </select>
            </div>
            <button type="button" onClick={create} className="btn btn-primary px-4 py-2 text-[13px]">
              <Plus size={15} weight="bold" aria-hidden /> Create source
            </button>
            <button type="button" onClick={() => validate('csv')} className="btn btn-secondary px-3.5 py-2 text-[13px]">
              <Wrench size={15} aria-hidden /> Validate CSV
            </button>
            <button type="button" onClick={() => validate('json')} className="btn btn-secondary px-3.5 py-2 text-[13px]">
              <Wrench size={15} aria-hidden /> Validate JSON
            </button>
          </div>
          {msg ? (
            <p role="status" className="mt-3 max-h-32 overflow-auto rounded-[8px] bg-surface-2 px-3 py-2 font-mono text-[12px] leading-relaxed text-ink-2">
              {msg}
            </p>
          ) : null}
        </section>
      </GsapReveal>

      {error ? (
        <div className="mt-4">
          <ErrorAlert message={error} onRetry={load} />
        </div>
      ) : null}

      <GsapReveal delay={0.06}>
        <section className="card mt-4 overflow-hidden" aria-label="Registered sources">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-[14px] font-bold text-ink">Registered sources</h2>
            <Badge tone="neutral">{data.length} total</Badge>
          </div>
          {loading ? (
            <div className="p-5">
              <SkeletonRows rows={4} />
            </div>
          ) : data.length === 0 ? (
            <EmptyState
              title="No sources yet"
              message="Create a source above, or upload a dataset from Live Analysis to register a live source."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table w-full min-w-[640px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="table-head">
                    <th scope="col" className="px-5 py-3">Source</th>
                    <th scope="col" className="px-4 py-3">Type</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Dataset</th>
                    <th scope="col" className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((s: any) => (
                    <tr key={s.id} className="border-t border-line">
                      <td className="px-5 py-3">
                        <span className="font-semibold text-ink">{s.name}</span>{' '}
                        <span className="tnum text-muted">#{s.id}</span>
                      </td>
                      <td className="px-4 py-3 text-ink-2">{s.source_type}</td>
                      <td className="px-4 py-3">
                        {s.is_active ? (
                          <Badge tone="ok" dot>
                            Active
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Inactive</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.config?.live ? <Badge tone="accent">Live dataset</Badge> : <span className="text-muted">—</span>}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPendingDelete(s)}
                          className="btn btn-danger-soft px-3 py-1.5 text-[12px]"
                        >
                          <Trash size={13} aria-hidden /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </GsapReveal>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete this source?"
        description={
          <>
            <span className="font-semibold text-ink">{pendingDelete?.name} (#{pendingDelete?.id})</span> will be marked
            inactive on the server. This does not delete already-ingested records.
          </>
        }
        confirmLabel="Delete source"
        danger
        busy={deleting}
        onConfirm={() => pendingDelete && del(pendingDelete.id)}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
