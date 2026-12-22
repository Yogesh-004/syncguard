import { useEffect, useState } from 'react'
import { CheckCircle, Flask, PaperPlaneTilt } from '@phosphor-icons/react'
import api from '../services/api-client'
import { ConfirmDialog } from './ui'

type PendingAction = { title: string; description: string; confirmLabel: string; danger?: boolean; run: () => void }

export default function ResolutionPanel({ conflict, onUpdate }: any) {
  const [resolutions, setResolutions] = useState<any[]>([])
  const [editVal, setEditVal] = useState('')
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState('')
  const [dry, setDry] = useState<any>(null)
  const [sync, setSync] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<PendingAction | null>(null)

  async function load() {
    try {
      const r = await api.get(`/conflicts/${conflict.id}/resolutions`)
      setResolutions(r.data || [])
    } catch {}
  }
  useEffect(() => {
    load()
    setDry(null)
    setSync(null)
    setMsg('')
  }, [conflict.id])
  const latest = resolutions[resolutions.length - 1]

  async function act(action: string, extra: any = {}) {
    setBusy(true)
    setMsg('')
    try {
      await api.post(`/conflicts/${conflict.id}/resolve`, { action, reason: reason || undefined, ...extra })
      const c = await api.get(`/conflicts/${conflict.id}`)
      onUpdate(c.data)
      await load()
      setMsg(`${action} saved — resolution persisted, originals preserved`)
    } catch (e: any) {
      setMsg(`Failed: ${e?.response?.data?.detail || e.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function doDry() {
    if (!latest) return
    setBusy(true)
    try {
      const r = await api.post(`/resolutions/${latest.id}/dry-run`)
      setDry(r.data)
      setMsg('Dry run complete — destination NOT modified')
    } catch (e: any) {
      setMsg(`Dry run failed: ${e?.response?.data?.detail || e.message}`)
    } finally {
      setBusy(false)
    }
  }

  async function doPush() {
    if (!latest) return
    setBusy(true)
    try {
      const r = await api.post(`/resolutions/${latest.id}/push`, { confirm: true })
      setSync(r.data)
      const s = await api.get(`/sync-jobs/${r.data.sync_job_id}`)
      setSync({ ...r.data, detail: s.data })
      setMsg(r.data.result)
      const c = await api.get(`/conflicts/${conflict.id}`)
      onUpdate(c.data)
    } catch (e: any) {
      setMsg(`Push failed: ${e?.response?.data?.detail || e.message}`)
    } finally {
      setBusy(false)
    }
  }

  const resolved = conflict.resolution_status && conflict.resolution_status !== 'pending'
  const fv = conflict.field_values || {}
  const field = conflict.field || 'value'

  const ask = (p: PendingAction) => setPending(p)
  const confirmPending = () => {
    const p = pending
    setPending(null)
    p?.run()
  }

  return (
    <section className="mt-3 rounded-[10px] border border-line bg-surface-2 p-4" aria-label="Resolution">
      <h3 className="text-[13px] font-bold text-ink">Resolution</h3>
      {!resolved ? (
        <>
          <p className="mt-1 text-[12px] text-muted">
            A: <span className="tnum font-semibold text-ink">{String(fv.a ?? 'NULL')}</span> · B:{' '}
            <span className="tnum font-semibold text-ink">{String(fv.b ?? 'NULL')}</span> — choose a value, edit it, reject,
            or defer. Actions are saved through the backend and written to the audit trail.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                ask({
                  title: 'Use the Source A value?',
                  description: `The ${field} from Source A (“${String(fv.a ?? 'NULL')}”) will be saved as the resolution for conflict #${conflict.id}. Originals stay preserved.`,
                  confirmLabel: 'Use Source A',
                  run: () => act('USE_SOURCE_A'),
                })
              }
              className="btn bg-ok px-3.5 py-2 text-[12.5px] text-white hover:brightness-95"
            >
              Use Source A
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                ask({
                  title: 'Use the Source B value?',
                  description: `The ${field} from Source B (“${String(fv.b ?? 'NULL')}”) will be saved as the resolution for conflict #${conflict.id}. Originals stay preserved.`,
                  confirmLabel: 'Use Source B',
                  run: () => act('USE_SOURCE_B'),
                })
              }
              className="btn btn-primary px-3.5 py-2 text-[12.5px]"
            >
              Use Source B
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                ask({
                  title: 'Reject this conflict?',
                  description: `Conflict #${conflict.id} will be marked rejected. No value is written to the destination.`,
                  confirmLabel: 'Reject conflict',
                  danger: true,
                  run: () => act('REJECT'),
                })
              }
              className="btn btn-danger-soft px-3.5 py-2 text-[12.5px]"
            >
              Reject
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                ask({
                  title: 'Defer this conflict?',
                  description: `Conflict #${conflict.id} will be deferred for later review. No value is written.`,
                  confirmLabel: 'Defer conflict',
                  run: () => act('DEFER'),
                })
              }
              className="btn btn-secondary px-3.5 py-2 text-[12.5px]"
            >
              Defer
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <label htmlFor="resolution-edit" className="sr-only">
              New value for {field}
            </label>
            <input
              id="resolution-edit"
              placeholder={`New value for ${field}…`}
              value={editVal}
              onChange={(e) => setEditVal(e.target.value)}
              className="input min-w-[200px] flex-1 py-2 text-[13px]"
            />
            <button
              type="button"
              disabled={busy || !editVal}
              onClick={() =>
                ask({
                  title: 'Save this edited value?',
                  description: `A manual edit for ${field} (“${editVal}”) will be saved as the resolution. The backend validates it by field type (email / phone / date / numeric).`,
                  confirmLabel: 'Save edit',
                  run: () => act('MANUAL_EDIT', { modified_values: { [field]: editVal } }),
                })
              }
              className="btn btn-primary px-3.5 py-2 text-[12.5px]"
            >
              Save edit
            </button>
          </div>
          <label htmlFor="resolution-reason" className="sr-only">
            Reason (optional)
          </label>
          <input
            id="resolution-reason"
            placeholder="Reason (optional)…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="input mt-2 w-full py-2 text-[13px]"
          />
        </>
      ) : (
        <div className="mt-2 text-[12.5px] leading-relaxed text-ink-2">
          <p>
            Action: <b className="text-ink">{latest?.action}</b> · Value:{' '}
            <b className="tnum text-ok">{String(latest?.resolved_value ?? '—')}</b>{' '}
            {latest?.selected_source ? <span className="text-muted">(from {latest.selected_source})</span> : null}
          </p>
          {latest && ['approved', 'modified'].includes(latest.status) && latest.resolved_value !== null && latest.resolved_value !== undefined ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={doDry} className="btn bg-warn px-3.5 py-2 text-[12.5px] text-white hover:brightness-95">
                <Flask size={14} aria-hidden /> Run dry run
              </button>
              <button
                type="button"
                disabled={busy || !dry}
                onClick={() =>
                  ask({
                    title: 'Push this verified change?',
                    description: 'The dry run has been reviewed. Confirming pushes the approved value to the destination connector and records a sync job. This is the step that writes.',
                    confirmLabel: 'Confirm push',
                    danger: true,
                    run: doPush,
                  })
                }
                className="btn btn-primary px-3.5 py-2 text-[12.5px]"
              >
                <PaperPlaneTilt size={14} aria-hidden /> Confirm push
              </button>
            </div>
          ) : null}
          {dry && (
            <div className="mt-3 rounded-[8px] border border-line bg-surface p-3 text-[12px] leading-relaxed">
              <div className="font-bold text-ink">Dry run — {dry.destination} (no write)</div>
              <p className="mt-1 text-muted">
                Destination: <b className="text-ink">{dry.destination}</b> · Field: {dry.field} · Op: {dry.operation}
              </p>
              <p className="mt-0.5 text-muted">
                Current: <span className="tnum">{String(dry.current_value ?? 'NULL')}</span> → Proposed:{' '}
                <b className="tnum text-ok">{String(dry.proposed_value ?? 'NULL')}</b>
              </p>
              <p className="mt-1 font-medium text-ok">{dry.result}</p>
            </div>
          )}
          {sync && (
            <div className="mt-3 rounded-[8px] border border-line bg-surface p-3 text-[12px] leading-relaxed">
              <div className="flex items-center gap-2 font-bold text-ink">
                <CheckCircle size={15} weight="fill" className="text-ok" aria-hidden />
                Sync — {sync.destination}
                {sync.destination && String(sync.destination).startsWith('MOCK') ? ' (MOCK)' : ''}
              </div>
              {sync.detail?.review ? (
                <>
                  <p className="mt-1.5">
                    Outcome: <b className="text-ink">{sync.detail.review.outcome}</b> · Verification:{' '}
                    <b className="text-ink">{sync.detail.review.verification}</b>
                  </p>
                  <p className="mt-1 text-muted">{sync.detail.review.explanation}</p>
                  <p className="text-muted">{sync.detail.review.verification_explanation}</p>
                  {sync.detail.review.requires_human_action ? <p className="mt-1 font-semibold text-warn">Human action required.</p> : null}
                  {sync.detail.review.retry_allowed ? <p className="text-muted">Retry is allowed under the existing policy.</p> : null}
                </>
              ) : (
                <>
                  <p className="mt-1.5">
                    Status:{' '}
                    <b className={sync.status === 'SUCCESS' ? 'text-ok' : 'text-danger'}>{sync.status}</b> · Verified:{' '}
                    {String(sync.verified)} · Attempts: {sync.attempt_count}
                  </p>
                  <p className={`mt-0.5 font-medium ${sync.status === 'SUCCESS' ? 'text-ok' : 'text-danger'}`}>{sync.result}</p>
                  {sync.error ? <p className="text-danger">Error: {sync.error}</p> : null}
                </>
              )}
            </div>
          )}
        </div>
      )}
      {msg ? (
        <p role="status" className="mt-3 text-[12px] font-medium text-ink-2">
          {msg}
        </p>
      ) : null}

      <ConfirmDialog
        open={!!pending}
        title={pending?.title || ''}
        description={pending?.description}
        confirmLabel={pending?.confirmLabel}
        danger={pending?.danger}
        busy={busy}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </section>
  )
}
