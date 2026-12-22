import { useEffect, useRef, type ReactNode } from 'react'
import { ShieldCheck, WarningCircle } from '@phosphor-icons/react'

export function Logo({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-[9px] bg-accent text-white shadow-[0_2px_8px_rgb(37_99_235/0.45)]">
        <ShieldCheck size={19} weight="fill" aria-hidden />
      </span>
      {!compact ? (
        <span className="leading-none">
          <span className={`block text-[16px] font-bold tracking-tight ${dark ? 'text-white' : 'text-ink'}`}>SyncGuard</span>
          <span className={`mt-1 block text-[10px] font-semibold uppercase tracking-[0.14em] ${dark ? 'text-[#9db2d4]' : 'text-muted'}`}>
            Reconciliation
          </span>
        </span>
      ) : null}
    </span>
  )
}

/* Shared enterprise UI primitives. Visual language only — no data logic. */

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'ink',
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  tone?: 'ink' | 'accent' | 'ok' | 'warn' | 'danger'
}) {
  const toneClass =
    tone === 'accent'
      ? 'text-accent'
      : tone === 'ok'
        ? 'text-ok'
        : tone === 'warn'
          ? 'text-warn'
          : tone === 'danger'
            ? 'text-danger'
            : 'text-ink'
  return (
    <div className="card card-hover p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</div>
      <div className={`tnum mt-1.5 text-[26px] font-bold leading-none ${toneClass}`}>{value}</div>
      {hint ? <div className="mt-2 text-[12px] leading-snug text-muted">{hint}</div> : null}
    </div>
  )
}

type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'info'

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'border-line bg-surface-2 text-ink-2',
  accent: 'border-accent/25 bg-accent-soft text-accent-strong',
  ok: 'border-ok/25 bg-ok-soft text-ok',
  warn: 'border-warn/30 bg-warn-soft text-warn',
  danger: 'border-danger/25 bg-danger-soft text-danger',
  info: 'border-info/25 bg-info-soft text-info',
}

export function Badge({
  tone = 'neutral',
  dot,
  children,
  className = '',
}: {
  tone?: BadgeTone
  dot?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5 ${BADGE_TONES[tone]} ${className}`}
    >
      {dot ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  )
}

export function statusTone(status: string | null | undefined): BadgeTone {
  const s = (status || '').toLowerCase()
  if (['completed', 'success', 'approved', 'resolved', 'active'].includes(s)) return 'ok'
  if (['failed', 'error', 'rejected', 'critical'].includes(s)) return 'danger'
  if (['processing', 'running', 'pending', 'queued', 'deferred', 'high'].includes(s)) return 'warn'
  if (['low'].includes(s)) return 'ok'
  if (['medium'].includes(s)) return 'warn'
  return 'neutral'
}

export function riskTone(risk: string | null | undefined): BadgeTone {
  const r = (risk || '').toLowerCase()
  if (r === 'low') return 'ok'
  if (r === 'medium') return 'warn'
  if (r === 'high' || r === 'critical') return 'danger'
  return 'neutral'
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string
  message?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {message ? <p className="mx-auto mt-1.5 max-w-[52ch] text-[13px] leading-relaxed text-muted">{message}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function ErrorAlert({ message, onRetry }: { message: ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-[10px] border border-danger/25 bg-danger-soft px-4 py-3 text-[13px] text-danger"
    >
      <WarningCircle size={17} weight="fill" aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="btn btn-danger-soft px-3 py-1.5 text-[12px]">
          Retry
        </button>
      ) : null}
    </div>
  )
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton h-11 w-full" style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  )
}

export function ConfidenceMeter({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100))
  const barColor = value >= 0.8 ? 'bg-ok' : value >= 0.5 ? 'bg-warn' : 'bg-danger'
  return (
    <div>
      {label ? <div className="mb-1.5 text-[12px] font-medium text-muted">{label}</div> : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={label ? `${label} ${Math.round(pct)} percent` : `${Math.round(pct)} percent`}
        className="h-2 overflow-hidden rounded-full bg-surface-3"
      >
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', onKey)
    cancelRef.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open, busy, onCancel])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-4 sm:items-center" role="presentation">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 cursor-default bg-navy-950/50 backdrop-blur-[2px]"
        onClick={() => !busy && onCancel()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="card relative w-full max-w-[440px] p-6 shadow-pop"
      >
        <h2 id="confirm-dialog-title" className="text-[17px] font-bold tracking-tight text-ink">
          {title}
        </h2>
        <div className="mt-2 text-[13px] leading-relaxed text-muted">{description}</div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="btn btn-secondary px-4 py-2 text-[13px]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`btn px-4 py-2 text-[13px] text-white ${danger ? 'btn-danger' : 'btn-primary'}`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
