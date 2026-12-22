import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle, CloudArrowUp, Trash } from '@phosphor-icons/react'
import { GsapReveal } from '../components/Gsap'
import api from '../services/api-client'
import { Badge, ConfirmDialog, ErrorAlert, PageHeader, statusTone } from '../components/ui'

const STEPS = ['Upload', 'Reconciliation', 'Persisted results']

export default function LiveAnalysis() {
  const [file, setFile] = useState<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [jobId, setJobId] = useState<number | null>(null)
  const [status, setStatus] = useState<string>('')
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  const [liveSource, setLiveSource] = useState<string | null>(localStorage.getItem('activeLiveSourceId'))
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function poll(job: number, tries = 150) {
    for (let i = 0; i < tries; i++) {
      try {
        const j = await api.get(`/reconciliation/${job}`)
        setStatus(j.data.status)
        if (j.data.status === 'completed' || j.data.status === 'failed') {
          const r = await api.get(`/jobs/${job}/results`)
          setResult({ ...r.data, job: j.data })
          return
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 5000))
    }
    setError('Timed out waiting for job — check the Jobs page')
  }

  async function submit() {
    setError('')
    setResult(null)
    setStatus('QUEUED')
    setBusy(true)
    if (!file) {
      setError('Choose a CSV or JSON file')
      setBusy(false)
      return
    }
    try {
      const fd = new FormData()
      fd.append('file', file)
      const up = await api.post('/uploads', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      const sid = String(up.data.source_id)
      localStorage.setItem('activeLiveSourceId', sid)
      localStorage.setItem('activeLiveSourceName', up.data.filename || file.name)
      setLiveSource(sid)
      const r = await api.post('/reconciliation', { source_ids: [sid], config: {} }, { headers: { 'Idempotency-Key': `live-${Date.now()}` } })
      const id = r.data.job_id || r.data.id
      setJobId(id)
      setStatus(r.data.status || 'QUEUED')
      await poll(id)
    } catch (e: any) {
      const msg = e?.response?.data?.detail || 'Upload failed'
      setError(Array.isArray(msg) ? 'Upload failed — check the file format and try again.' : msg)
      setStatus('FAILED')
    } finally {
      setBusy(false)
    }
  }

  async function clearLive() {
    if (!liveSource) return
    try {
      await api.delete(`/sources/${liveSource}`)
    } catch {}
    localStorage.removeItem('activeLiveSourceId')
    localStorage.removeItem('activeLiveSourceName')
    setLiveSource(null)
    setResult(null)
    setJobId(null)
    setStatus('')
    setError('')
    setConfirmDelete(false)
  }

  function pickFile(f: File | null) {
    setFile(f)
    setError('')
  }

  const stepIndex = result ? 2 : status ? (status === 'QUEUED' || status === 'queued' ? 1 : 1) : liveSource ? 0 : 0
  const failed = status?.toLowerCase() === 'failed'

  return (
    <div className="mx-auto max-w-[1080px]">
      <GsapReveal>
        <PageHeader
          title="Live Analysis"
          description="Upload a CSV or JSON extract. Records are normalized, matched by the trained model, and persisted — no demo or benchmark data is involved."
          actions={
            <Badge tone="ok" dot>
              Live mode
            </Badge>
          }
        />
      </GsapReveal>

      {liveSource ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[10px] border border-ok/25 bg-ok-soft px-4 py-3" role="status">
          <span className="text-[13px] font-semibold text-ok">Live dataset active — Source #{liveSource}</span>
          <button type="button" onClick={() => setConfirmDelete(true)} className="btn btn-danger-soft ml-auto px-3 py-1.5 text-[12px]">
            <Trash size={13} aria-hidden /> Delete and restore
          </button>
        </div>
      ) : null}

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1.1fr_1fr]">
        <GsapReveal delay={0.03}>
          <section className="card p-5" aria-label="Upload and run">
            <h2 className="text-[15px] font-bold text-ink">Upload and analyze</h2>
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                pickFile(e.dataTransfer.files?.[0] || null)
              }}
              className={`mt-4 rounded-[12px] border border-dashed p-6 text-center transition-colors ${
                dragOver ? 'border-accent bg-accent-soft/60' : 'border-line-strong bg-surface-2'
              }`}
            >
              <CloudArrowUp size={30} weight="duotone" className="mx-auto text-accent" aria-hidden />
              <p className="mt-3 text-[13.5px] text-ink-2">
                {file ? (
                  <>
                    <span className="font-semibold text-ink">{file.name}</span>{' '}
                    <span className="tnum text-muted">({Math.max(1, Math.round(file.size / 1024))} KB)</span>
                  </>
                ) : (
                  'Drop a CSV or JSON file here, or browse to choose one.'
                )}
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json"
                onChange={(e) => pickFile(e.target.files?.[0] || null)}
                className="sr-only"
                id="live-file"
                aria-label="Choose a CSV or JSON file"
              />
              <label htmlFor="live-file" className="btn btn-secondary mt-4 cursor-pointer px-4 py-2 text-[13px]">
                Choose file
              </label>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" onClick={submit} disabled={busy || !file} className="btn btn-primary px-5 py-2.5 text-[13.5px] disabled:opacity-50">
                {busy ? 'Processing…' : 'Upload and analyze'}
              </button>
              <Link to="/records" className="btn btn-secondary px-4 py-2.5 text-[13px]">
                Records <ArrowRight size={14} aria-hidden />
              </Link>
              <Link to="/matching" className="btn btn-secondary px-4 py-2.5 text-[13px]">
                Matching <ArrowRight size={14} aria-hidden />
              </Link>
            </div>

            {error ? (
              <div className="mt-4">
                <ErrorAlert message={error} />
              </div>
            ) : null}
            {jobId ? (
              <p className="mt-4 text-[13px] text-muted" role="status">
                Job <span className="tnum font-semibold text-ink">#{jobId}</span> · Status:{' '}
                <span className={`font-semibold ${failed ? 'text-danger' : 'text-ink'}`}>{status}</span> (live backend state, not simulated)
              </p>
            ) : null}
          </section>
        </GsapReveal>

        <GsapReveal delay={0.06}>
          <section className="card p-5" aria-label="Run status and results">
            <h2 className="text-[15px] font-bold text-ink">Run status</h2>
            <ol className="mt-4 space-y-3">
              {STEPS.map((label, i) => {
                const done = result ? true : i < stepIndex
                const current = !result && i === stepIndex && (busy || status)
                return (
                  <li key={label} className="flex items-center gap-3 text-[13.5px]">
                    <span
                      aria-hidden
                      className={`grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-bold ${
                        failed && i === stepIndex
                          ? 'border-danger/30 bg-danger-soft text-danger'
                          : done
                            ? 'border-ok/30 bg-ok-soft text-ok'
                            : current
                              ? 'border-accent/40 bg-accent-soft text-accent-strong'
                              : 'border-line bg-surface-2 text-faint'
                      }`}
                    >
                      {done ? <CheckCircle size={14} weight="fill" aria-hidden /> : i + 1}
                    </span>
                    <span className={done || current ? 'font-medium text-ink' : 'text-muted'}>{label}</span>
                    {current && !failed ? <span className="tnum text-[12px] text-muted">{status}</span> : null}
                    {failed && i === stepIndex ? <span className="text-[12px] font-semibold text-danger">Failed</span> : null}
                  </li>
                )
              })}
            </ol>

            {result ? (
              <div className="mt-5 border-t border-line pt-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14px] font-bold text-ink">Results — SyncGuard Matcher v{result.model_version}</h3>
                  <Badge tone={statusTone(result.job?.status || result.status)} dot>
                    {result.job?.status || result.status || 'completed'}
                  </Badge>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="inset-panel px-3 py-3.5 text-center">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Records processed</div>
                    <div className="tnum mt-1 text-[22px] font-bold text-ink">{result.records_processed}</div>
                  </div>
                  <div className="inset-panel px-3 py-3.5 text-center">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Matches</div>
                    <div className="tnum mt-1 text-[22px] font-bold text-ok">{result.matches_found}</div>
                  </div>
                  <div className="inset-panel px-3 py-3.5 text-center">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">Conflicts</div>
                    <div className="tnum mt-1 text-[22px] font-bold text-warn">{result.conflicts}</div>
                  </div>
                </div>
                <p className="mt-3 text-[12px] text-muted">
                  Job #{result.job_id} · Inference started {result.job?.created_at || '—'} · Input source #{liveSource}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/matching" className="btn btn-secondary px-4 py-2 text-[13px]">
                    Review matches
                  </Link>
                  <Link to="/conflicts" className="btn btn-secondary px-4 py-2 text-[13px]">
                    Review conflicts
                  </Link>
                </div>
              </div>
            ) : (
              <p className="mt-5 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
                Results appear here when the backend finishes the job. Counts come from the persisted job record — matches
                and conflicts can then be inspected in Matching and Conflicts.
              </p>
            )}
          </section>
        </GsapReveal>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete the live dataset?"
        description={
          <>
            Source <span className="tnum font-semibold text-ink">#{liveSource}</span> will be marked inactive and the
            workspace returns to benchmark data. Uploaded records remain in the database but will no longer be the active
            scope.
          </>
        }
        confirmLabel="Delete and restore"
        danger
        onConfirm={clearLive}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
