import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeSlash, FileText, GitBranch, Scales, ShieldCheck } from '@phosphor-icons/react'
import { useAuth } from '../hooks/useAuth'
import { Logo } from './ui'
import SceneLayer from './SceneLayer'

const VALUE_PROPS = [
  { icon: GitBranch, title: 'Match evidence', text: 'Every decision stores its scoring reasons.' },
  { icon: Scales, title: 'Human review', text: 'Contradictions route to a reviewer, never auto-merged.' },
  { icon: ShieldCheck, title: 'Verified writes', text: 'Dry-run first, then a guarded, read-back-checked sync.' },
  { icon: FileText, title: 'Audit trail', text: 'Resolutions and syncs are traceable end to end.' },
]

export default function AuthGate({ children }: { children: ReactNode }) {
  const { state, devOpen, login } = useAuth()
  const [key, setKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  if (devOpen || state === 'authenticated') return <>{children}</>
  if (state === 'loading') {
    return (
      <div className="mx-auto max-w-md py-16" aria-busy="true">
        <div className="skeleton h-64 w-full" />
        <p className="mt-3 text-center text-[13px] text-muted">Checking session…</p>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await login(key)
      setKey('')
    } catch {
      setErr('Sign-in failed. Check your key and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl py-6 sm:py-10">
      <div className="card grid overflow-hidden shadow-pop md:grid-cols-[1fr_1.05fr]">
        {/* Brand panel (dark navy, subtle node network) */}
        <div className="relative hidden overflow-hidden bg-navy-900 p-8 text-white md:flex md:flex-col">
          <SceneLayer />
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(28rem_18rem_at_20%_0%,rgb(47_107_255/0.20),transparent_65%),linear-gradient(to_bottom,rgba(6,11,22,0.35),rgba(6,11,22,0.15))]" />
          <div className="relative">
            <Logo dark />
          </div>
          <div className="relative mt-10">
            <h2 className="max-w-[20ch] text-[26px] font-bold leading-snug tracking-tight">
              Explainable reconciliation, verified sync.
            </h2>
            <ul className="mt-7 space-y-4">
              {VALUE_PROPS.map((v) => (
                <li key={v.title} className="flex gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] border border-white/15 bg-white/5 text-[#9db9f2]">
                    <v.icon size={16} weight="duotone" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-semibold">{v.title}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-[#a9bcd8]">{v.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="relative mt-auto pt-10 text-[12px] leading-relaxed text-[#9db2d4]">
            Production records are protected. Sign in with the operator key to unlock the live workspace.
          </p>
        </div>

        {/* Sign-in form */}
        <div className="p-6 sm:p-8">
          <div className="md:hidden">
            <Logo />
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent md:mt-0">Operator portal</p>
          <h1 className="mt-2 text-[24px] font-bold tracking-tight text-ink">Sign in to view live data</h1>
          <p className="mt-2 max-w-[46ch] text-[13.5px] leading-relaxed text-muted">
            Production records are protected. Sign in with the operator key to unlock the live workspace — or browse the
            public demo on{' '}
            <Link to="/" className="font-semibold text-accent underline-offset-2 hover:underline">
              Home
            </Link>{' '}
            and{' '}
            <Link to="/benchmarks" className="font-semibold text-accent underline-offset-2 hover:underline">
              Benchmarks
            </Link>
            .
          </p>

          <form onSubmit={submit} className="mt-6" noValidate={false}>
            <label htmlFor="operator-key" className="block text-[13px] font-semibold text-ink-2">
              Operator key
            </label>
            <div className="relative mt-2">
              <input
                id="operator-key"
                type={showKey ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={key}
                onChange={(e) => setKey(e.target.value)}
                className="input w-full py-2.5 pr-11"
                aria-describedby={err ? 'operator-key-error' : undefined}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
                aria-pressed={showKey}
                className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-[8px] text-muted transition-colors hover:text-ink"
              >
                {showKey ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            {err && (
              <p id="operator-key-error" role="alert" className="mt-3 rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">
                {err}
              </p>
            )}
            <button type="submit" disabled={busy || !key} className="btn btn-primary mt-5 w-full px-4 py-2.5 text-[14px]">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="mt-4 text-center text-[12px] leading-relaxed text-muted">
              Your session is held in a secure cookie. The key itself is never stored in this browser.
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}
