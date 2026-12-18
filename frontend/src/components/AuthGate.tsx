import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export default function AuthGate({ children }: { children: ReactNode }) {
  const { state, devOpen, login } = useAuth()
  const [key, setKey] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  if (devOpen || state === 'authenticated') return <>{children}</>
  if (state === 'loading') {
    return <div className="py-16 text-center text-fog">Loading…</div>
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
    <div className="mx-auto max-w-md py-16">
      <div className="border border-line bg-ink-900 p-6">
        <h1 className="text-lg font-semibold text-paper">Sign in to view live data</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-fog">
          Production records are protected. Sign in with the operator key to unlock the live
          workspace — or browse the public demo on{' '}
          <Link to="/" className="text-accent underline">Home</Link> and{' '}
          <Link to="/benchmarks" className="text-accent underline">Benchmarks</Link>.
        </p>
        <form onSubmit={submit} className="mt-5">
          <label htmlFor="operator-key" className="text-[12px] uppercase tracking-wide text-fog">
            Operator key
          </label>
          <input
            id="operator-key"
            type="password"
            autoComplete="current-password"
            required
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="mt-2 w-full border border-line bg-ink-950 px-3 py-2 text-paper"
          />
          {err && <div className="mt-3 text-[13px] text-danger">{err}</div>}
          <button
            type="submit"
            disabled={busy || !key}
            className="sg-btn mt-4 bg-accent px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
