import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import {
  ArrowRight,
  CheckCircle,
  Database,
  FileCsv,
  Flask,
  FlowArrow,
  GitBranch,
  List,
  PlugsConnected,
  Scales,
  ShieldCheck,
  SignOut,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import api from '../services/api-client'
import { useAuth } from '../hooks/useAuth'
import { GsapReveal } from '../components/Gsap'
import SceneLayer from '../components/SceneLayer'
import { Badge, Logo } from '../components/ui'

gsap.registerPlugin(useGSAP)

type Live = { records: number; sources: number; matches: number; conflicts: number; jobs: number }

function useLandingData() {
  const [live, setLive] = useState<Live | null>(null)
  const [liveOk, setLiveOk] = useState(false)
  const [specMatch, setSpecMatch] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([
      api.get('/records?limit=1'),
      api.get('/sources'),
      api.get('/matches?decision=MATCH&limit=100'),
      api.get('/conflicts?limit=1'),
      api.get('/jobs'),
    ])
      .then((results) => {
        if (cancelled) return
        const [rec, src, mat, conf, jobs] = results.map((r: any) =>
          r.status === 'fulfilled' ? r.value.data : null,
        )
        const statuses = results.map((r: any) =>
          r.status === 'fulfilled' ? r.value.status : r.reason?.response?.status ?? null,
        )
        if (results.some((r: any) => r.status === 'fulfilled')) {
          setLiveOk(true)
        } else if (!statuses.includes(401) && statuses.some((s: any) => s !== null)) {
          // 401 (or a response browsers hide entirely — no status at all)
          // simply means live data requires sign-in, which is expected for
          // anonymous visitors now that production auth is enabled. Only
          // warn when the backend answered with a real non-401 failure.
          setError('Live backend data is unavailable right now. Operators can open the workspace to check again.')
        }
        setLive({
          records: rec?.total ?? 0,
          sources: Array.isArray(src) ? src.length : 0,
          matches: mat?.total ?? mat?.items?.length ?? 0,
          conflicts: Array.isArray(conf) ? conf.length : conf?.total ?? 0,
          jobs: jobs?.total ?? 0,
        })
        if (mat?.items?.length) {
          const ravi = mat.items.find((m: any) =>
            m.evidence?.email?.val_a?.includes('ravi@gmail.com'),
          )
          setSpecMatch(ravi ?? mat.items[0])
        }
      })
      .catch(() => {
        if (!cancelled) setError('Live backend data is unavailable right now. Operators can open the workspace to check again.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  return { live, liveOk, specMatch, loading, error }
}

function PublicHeader() {
  const { state, devOpen, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const signedIn = state === 'authenticated' && !devOpen

  const links = [
    { label: 'Workflow', to: '/#workflow', anchor: true },
    { label: 'Live evidence', to: '/#evidence', anchor: true },
    { label: 'Benchmarks', to: '/benchmarks', anchor: false },
  ]

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-navy-950/95 backdrop-blur">
      <div className="mx-auto flex h-[64px] w-full max-w-7xl items-center gap-3 px-4 md:px-6">
        <Link to="/" aria-label="SyncGuard home" onClick={() => setOpen(false)}>
          <Logo dark />
        </Link>
        <nav aria-label="Primary" className="ml-8 hidden items-center gap-1 md:flex">
          {links.map((l) =>
            l.anchor ? (
              <a key={l.label} href={l.to} className="rounded-[8px] px-3 py-2 text-[13.5px] font-medium text-[#c7d5ea] transition-colors hover:bg-white/5 hover:text-white">
                {l.label}
              </a>
            ) : (
              <Link key={l.label} to={l.to} className="rounded-[8px] px-3 py-2 text-[13.5px] font-medium text-[#c7d5ea] transition-colors hover:bg-white/5 hover:text-white">
                {l.label}
              </Link>
            ),
          )}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            <span className="hidden sm:block">
              <button type="button" onClick={() => void logout()} className="btn border border-white/20 bg-transparent px-3.5 py-2 text-[13px] text-white hover:bg-white/10">
                <SignOut size={15} aria-hidden /> Sign out
              </button>
            </span>
          ) : null}
          <Link to="/dashboard" className="btn btn-primary px-4 py-2 text-[13px]">
            Open live overview <ArrowRight size={14} weight="bold" aria-hidden />
          </Link>
          <span className="md:hidden">
            <button
              type="button"
              className="btn grid size-10 place-items-center border border-white/20 bg-transparent px-0 text-white hover:bg-white/10"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X size={19} aria-hidden /> : <List size={19} aria-hidden />}
            </button>
          </span>
        </div>
      </div>
      {open ? (
        <nav aria-label="Mobile" className="border-t border-white/10 px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {links.map((l) =>
              l.anchor ? (
                <a key={l.label} href={l.to} onClick={() => setOpen(false)} className="rounded-[8px] px-3 py-2.5 text-[14px] font-medium text-[#c7d5ea] hover:bg-white/5 hover:text-white">
                  {l.label}
                </a>
              ) : (
                <Link key={l.label} to={l.to} onClick={() => setOpen(false)} className="rounded-[8px] px-3 py-2.5 text-[14px] font-medium text-[#c7d5ea] hover:bg-white/5 hover:text-white">
                  {l.label}
                </Link>
              ),
            )}
            {signedIn ? (
              <button type="button" onClick={() => { void logout(); setOpen(false) }} className="btn mt-1 border border-white/20 bg-transparent px-3 py-2.5 text-[13px] text-white hover:bg-white/10">
                <SignOut size={15} aria-hidden /> Sign out
              </button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </header>
  )
}

function FieldTick({ ok, warn, label }: { ok: boolean; warn?: boolean; label: string }) {
  const Icon = ok ? CheckCircle : WarningCircle
  const cls = ok ? 'text-ok' : warn ? 'text-warn' : 'text-danger'
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${cls}`}>
      <Icon size={15} weight="fill" aria-hidden />
      {label}
    </span>
  )
}

function EvidenceBar({ label, pct, tone }: { label: string; pct: number; tone: 'ok' | 'warn' | 'danger' }) {
  return (
    <div className="flex items-center gap-3 text-[12px]">
      <span className="w-16 shrink-0 font-medium text-ink-2">{label}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        <span className={`block h-full rounded-full ${tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-danger'}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="tnum w-10 shrink-0 text-right font-semibold text-ink">{pct}%</span>
    </div>
  )
}

function Hero() {
  const ref = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const q = gsap.utils.selector(ref.current)
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      tl.fromTo(q('[data-hero]'), { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.1 })
      tl.fromTo(q('[data-hero-cta]'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.08 }, '-=0.45')
      return () => { tl.kill() }
    },
    { scope: ref },
  )

  return (
    <section ref={ref} className="relative overflow-hidden bg-navy-950 text-white">
      <SceneLayer />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(52rem_26rem_at_50%_-10%,rgb(47_107_255/0.22),transparent_65%),radial-gradient(40rem_22rem_at_85%_110%,rgb(21_128_61/0.10),transparent_60%),linear-gradient(to_bottom,rgba(6,11,22,0.3),rgba(6,11,22,0.38))]" />
      {/* Source labels for the 3D scene (hidden on small screens) */}
      <div aria-hidden className="pointer-events-none absolute left-6 top-24 hidden text-left lg:block xl:left-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7db4ff]">Source A</p>
        <p className="mt-1 text-[12px] text-[#a9bcd8]">CRM extract</p>
      </div>
      <div aria-hidden className="pointer-events-none absolute right-6 top-24 hidden text-right lg:block xl:right-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6ee7a8]">Source B</p>
        <p className="mt-1 text-[12px] text-[#a9bcd8]">Billing extract</p>
      </div>
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[46%] hidden -translate-x-1/2 text-center lg:block">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9cc2ff]">Decision core</p>
      </div>
      <div className="relative mx-auto flex w-full max-w-7xl flex-col items-center px-4 pb-20 pt-20 text-center md:px-6 md:pt-28">
        <p data-hero>
          <Badge tone="accent">Explainable reconciliation · Verified synchronization</Badge>
        </p>
        <h1
          data-hero
          className="mt-6 max-w-4xl text-balance font-bold leading-[1.04] tracking-tight"
          style={{ fontSize: 'clamp(2.5rem, 5vw, 4.5rem)' }}
        >
          Two systems disagree. SyncGuard proves which value wins.
        </h1>
        <p data-hero className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-[#a9bcd8]">
          Evidence, review, dry run, and verified sync for customer records split across two systems.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link data-hero-cta to="/dashboard" className="btn btn-primary group px-6 py-3 text-[15px]">
            Open live overview
            <ArrowRight size={16} weight="bold" aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
          <Link data-hero-cta to="/benchmarks" className="btn border border-white/25 bg-white/5 px-6 py-3 text-[15px] text-white hover:bg-white/10">
            View benchmarks
          </Link>
        </div>
        <ul data-hero className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] font-medium text-[#8fb0e8]">
          {['Per-field evidence stored with every decision', 'Human review for contradictions', 'Dry run before every write'].map((t) => (
            <li key={t} className="inline-flex items-center gap-1.5">
              <CheckCircle size={14} weight="fill" aria-hidden /> {t}
            </li>
          ))}
        </ul>
        <p data-hero className="mt-3 hidden text-[11px] font-medium uppercase tracking-[0.16em] text-[#5f7fb8] md:block">
          Move your pointer — the scene follows
        </p>

        {/* Genuine UI preview (illustrative values, labelled as such) */}
        <div data-hero className="card mt-14 w-full max-w-3xl p-5 text-left shadow-pop sm:p-6" aria-label="Product preview: match evidence panel">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-bold text-ink">Match evidence</span>
            <Badge tone="warn">POSSIBLE MATCH</Badge>
            <span className="ml-auto">
              <Badge tone="neutral">Illustrative preview</Badge>
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2.5">
              <EvidenceBar label="Email" pct={100} tone="ok" />
              <EvidenceBar label="Name" pct={92} tone="ok" />
              <EvidenceBar label="Phone" pct={0} tone="danger" />
              <EvidenceBar label="Postcode" pct={100} tone="ok" />
            </div>
            <div className="rounded-[10px] border border-line bg-surface-2 p-3.5 text-[12.5px] leading-relaxed text-ink-2">
              <p>
                <span className="font-semibold text-ink">Why:</span> email and postcode match exactly; phone is missing in
                Source B, so the pair routes to manual review instead of auto-merging.
              </p>
              <p className="mt-2 flex items-center gap-1.5 font-medium text-warn">
                <WarningCircle size={14} weight="fill" aria-hidden /> Missing phone — reviewer decision required
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function CapabilityStrip() {
  const row = [
    { icon: Database, word: 'PostgreSQL targets' },
    { icon: FileCsv, word: 'CSV & JSON extracts' },
    { icon: PlugsConnected, word: 'REST connectors' },
    { icon: FlowArrow, word: 'Guarded pipelines' },
    { icon: ShieldCheck, word: 'Verified writes' },
    { icon: GitBranch, word: 'Match evidence' },
  ]
  return (
    <section aria-label="Capabilities" className="border-b border-line bg-navy-900/40">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-10 gap-y-4 px-4 py-7 md:px-6">
        {row.map((c) => (
          <span key={c.word} className="inline-flex items-center gap-2.5 text-muted">
            <c.icon size={20} weight="duotone" aria-hidden className="text-accent" />
            <span className="text-[13px] font-semibold uppercase tracking-wide">{c.word}</span>
          </span>
        ))}
      </div>
    </section>
  )
}

function Workflow() {
  const steps = [
    {
      icon: Database,
      title: 'Ingest and normalize',
      text: 'Load CSV, JSON, or REST extracts. Names, phones, emails, and addresses normalize to one comparable form before any comparison runs.',
      visual: (
        <div className="flex flex-wrap gap-1.5">
          {['CSV', 'JSON', 'REST'].map((t) => (
            <span key={t} className="rounded-[6px] border border-line bg-white/5 px-2 py-1 text-[11px] font-semibold text-ink-2">{t}</span>
          ))}
          <span aria-hidden className="self-center text-faint">→</span>
          <span className="rounded-[6px] border border-ok/25 bg-ok-soft px-2 py-1 text-[11px] font-semibold text-ok">normalized</span>
        </div>
      ),
    },
    {
      icon: GitBranch,
      title: 'Match with evidence',
      text: 'Blocking proposes candidates. A trained matcher scores each pair and stores per-field reasons, penalties, and risk with the decision.',
      visual: (
        <div className="space-y-1.5">
          <EvidenceBar label="Email" pct={100} tone="ok" />
          <EvidenceBar label="Name" pct={88} tone="ok" />
          <EvidenceBar label="Phone" pct={0} tone="danger" />
        </div>
      ),
    },
    {
      icon: Scales,
      title: 'Review conflicts',
      text: 'Contradictions route to a reviewer with both values visible. Use A, use B, edit, reject, or defer. Originals stay preserved either way.',
      visual: (
        <div className="grid grid-cols-2 gap-2 text-[11.5px]">
          <div className="rounded-[8px] border border-accent/25 bg-accent-soft/60 p-2">
            <div className="font-semibold uppercase tracking-wide text-accent-strong">Source A</div>
            <div className="tnum mt-0.5 font-semibold text-ink">+1 415 555 0132</div>
          </div>
          <div className="rounded-[8px] border border-warn/30 bg-warn-soft/60 p-2">
            <div className="font-semibold uppercase tracking-wide text-warn">Source B</div>
            <div className="tnum mt-0.5 font-semibold text-ink">missing</div>
          </div>
        </div>
      ),
    },
    {
      icon: ShieldCheck,
      title: 'Dry run, then guarded sync',
      text: 'Preview the exact mutation first. Writes carry version guards and idempotency keys, then read back to verify before the trail closes.',
      visual: (
        <div className="space-y-1.5 text-[11.5px]">
          <p className="tnum text-muted">current → <span className="font-semibold text-ok">proposed</span></p>
          <p className="inline-flex items-center gap-1.5 font-semibold text-ok">
            <CheckCircle size={14} weight="fill" aria-hidden /> Write verified after push
          </p>
        </div>
      ),
    },
  ]

  return (
    <section id="workflow" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-20 md:px-6 md:py-28" aria-labelledby="workflow-title">
      <GsapReveal>
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">How it works</p>
        <h2 id="workflow-title" className="mt-3 max-w-[24ch] text-balance text-4xl font-bold tracking-tight text-ink md:text-5xl">
          Every step keeps its proof
        </h2>
        <p className="mt-4 max-w-[65ch] text-[15px] leading-relaxed text-muted">
          Raw extracts move to a verified write. Each decision stores the evidence that produced it, so review and audit
          read backend truth instead of frontend guesses.
        </p>
      </GsapReveal>
      <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <GsapReveal key={s.title} delay={i * 0.06}>
            <article className="card card-hover flex h-full flex-col p-6">
              <div className="flex items-center justify-between">
                <s.icon size={24} weight="duotone" className="text-accent" aria-hidden />
                <span className="tnum text-[12px] font-bold text-faint">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-[17px] font-bold tracking-tight text-ink">{s.title}</h3>
              <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-muted">{s.text}</p>
              <div className="mt-5 border-t border-line pt-4">{s.visual}</div>
            </article>
          </GsapReveal>
        ))}
      </div>
    </section>
  )
}

function ConflictClose() {
  const cards = [
    {
      step: 'Compare',
      title: 'Both values, side by side',
      body: 'The conflicting field is highlighted on each record. Missing values are called out instead of hidden.',
      visual: (
        <div className="grid grid-cols-2 gap-2 text-[12px]">
          <div className="rounded-[8px] border border-accent/25 bg-accent-soft/60 p-2.5">
            <div className="font-semibold text-accent-strong">Source A</div>
            <div className="tnum mt-1 font-semibold text-ink">ada@example.com</div>
          </div>
          <div className="rounded-[8px] border border-danger/25 bg-danger-soft/70 p-2.5">
            <div className="font-semibold text-danger">Source B</div>
            <div className="tnum mt-1 font-semibold text-ink">ada@old-corp.example</div>
          </div>
        </div>
      ),
    },
    {
      step: 'Decide',
      title: 'Resolve, then dry-run the write',
      body: 'Pick a value or edit it, add a reason, and preview the exact destination mutation before anything changes.',
      visual: (
        <div className="space-y-1.5 text-[12px]">
          <p className="flex items-center gap-1.5 font-medium text-ink-2"><CheckCircle size={14} weight="fill" className="text-ok" aria-hidden /> Resolution saved</p>
          <p className="flex items-center gap-1.5 font-medium text-ink-2"><Flask size={14} weight="duotone" className="text-accent" aria-hidden /> Dry run: destination unchanged</p>
        </div>
      ),
    },
    {
      step: 'Verify',
      title: 'Push once, verify, audit',
      body: 'The guarded push writes with version checks, reads back to verify, and closes with a sync result in the audit trail.',
      visual: (
        <div className="space-y-1.5 text-[12px]">
          <p className="flex items-center gap-1.5 font-medium text-ink-2"><CheckCircle size={14} weight="fill" className="text-ok" aria-hidden /> Sync verified</p>
          <p className="text-muted">Recorded in Audit Trail with the resolution that produced it.</p>
        </div>
      ),
    },
  ]

  return (
    <section className="border-y border-line bg-navy-900/40" aria-labelledby="conflict-close-title">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-20 md:px-6 md:py-28 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <GsapReveal>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">Human review</p>
              <h2 id="conflict-close-title" className="mt-3 text-balance text-4xl font-bold tracking-tight text-ink md:text-5xl">
                Watch a conflict close
              </h2>
              <p className="mt-5 max-w-[48ch] text-[16px] leading-relaxed text-muted">
                Source A and Source B disagree on one field. The reviewer picks a value, previews the mutation, pushes
                once, and the system verifies the write landed.
              </p>
              <Link to="/conflicts" className="btn btn-primary mt-7 px-5 py-2.5 text-[14px]">
                Review live conflicts <ArrowRight size={15} weight="bold" aria-hidden />
              </Link>
            </GsapReveal>
          </div>
        </div>
        <div className="grid gap-4 lg:col-span-7">
          {cards.map((c, i) => (
            <GsapReveal key={c.step} delay={i * 0.07}>
              <article className="card card-hover p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">{c.step}</p>
                <h3 className="mt-1.5 text-[17px] font-bold text-ink">{c.title}</h3>
                <p className="mt-1.5 max-w-[58ch] text-[13.5px] leading-relaxed text-muted">{c.body}</p>
                <div className="mt-4">{c.visual}</div>
              </article>
            </GsapReveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function LiveEvidence({ loading, liveOk, hasSpec, confidence, emailOk, phoneMissing, nameScore, recommendation, risk, metrics }: any) {
  return (
    <section id="evidence" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 py-20 md:px-6 md:py-28" aria-labelledby="evidence-title">
      <div className="grid items-end gap-6 lg:grid-cols-12">
        <GsapReveal className="lg:col-span-7">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">Live evidence</p>
          <h2 id="evidence-title" className="mt-3 text-balance text-4xl font-bold tracking-tight text-ink md:text-5xl">
            Live evidence, not mock certainty
          </h2>
        </GsapReveal>
        <GsapReveal className="lg:col-span-5" delay={0.08}>
          <p className="max-w-[52ch] text-[15px] leading-relaxed text-muted">
            This panel renders stored backend truth. When live data is unavailable it says so instead of inventing
            precision.
          </p>
        </GsapReveal>
      </div>

      <div className="mt-10 grid gap-4 lg:grid-cols-12">
        <GsapReveal className="lg:col-span-7">
          <div className="card overflow-hidden">
            {loading ? (
              <div className="p-5" aria-busy="true">
                <div className="skeleton h-40" />
                <div className="skeleton mt-3 h-5 w-2/3" />
              </div>
            ) : (
              <div className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[15px] font-bold text-ink">
                    Confidence{' '}
                    <span className="tnum text-ok">{confidence !== null && confidence !== undefined ? `${confidence}%` : '—'}</span>
                  </span>
                  {hasSpec ? <Badge tone="accent">Model scored</Badge> : liveOk ? <Badge tone="neutral">No stored match yet</Badge> : <Badge tone="neutral">Live data unavailable</Badge>}
                </div>
                {hasSpec ? (
                  <>
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
                      <FieldTick ok={emailOk} label={emailOk ? 'Email exact' : 'Email differs'} />
                      <FieldTick ok={!phoneMissing} warn={phoneMissing} label={phoneMissing ? 'Phone missing' : 'Phone exact'} />
                      <FieldTick ok label={`Name ${nameScore}`} />
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Badge tone="accent">{recommendation}</Badge>
                      <Badge tone="neutral">{risk} risk</Badge>
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-[13.5px] leading-relaxed text-muted">
                    {liveOk
                      ? 'No stored match is available to feature here yet. Run a live analysis to persist matches with evidence.'
                      : 'Sign in to the operator workspace to view live records, matches, and conflicts. Scores never render without stored reasons.'}
                  </p>
                )}
                <p className="mt-5 border-t border-line pt-4 text-[13px] text-muted">
                  Scores never render without stored reasons. Penalties and risk travel with the decision.
                </p>
              </div>
            )}
          </div>
        </GsapReveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-5">
          {[
            { label: 'Records', value: metrics.records },
            { label: 'Matches', value: metrics.matches },
            { label: 'Conflicts', value: metrics.conflicts },
            { label: 'Sync jobs', value: metrics.jobs },
          ].map((m, i) => (
            <GsapReveal key={m.label} delay={i * 0.06}>
              <div className="card card-hover h-full p-6">
                <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{m.label}</div>
                <div className="tnum mt-2 text-4xl font-bold text-ink">{loading ? '—' : liveOk ? Number(m.value).toLocaleString() : '—'}</div>
                <div className="mt-2 text-[12px] text-muted">{liveOk ? 'Live from API' : loading ? 'Loading…' : 'Unavailable'}</div>
              </div>
            </GsapReveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function BenchmarkPreview() {
  const cards = [
    {
      title: 'FEBRL3 person records',
      stat: 'F1 0.613',
      body: 'ML Logistic (7 features): precision 0.522, recall 0.743 on 5K synthetic records with real missing values.',
    },
    {
      title: 'Walmart–Amazon products',
      stat: 'F1 0.649',
      body: 'ML Logistic (6 features) cuts false positives from 321 (rules) to 15 at precision 0.870.',
    },
    {
      title: 'Amazon–Google software',
      stat: 'F1 0.355',
      body: 'The same approach is under-trained on software titles — published as measured, with the limits stated.',
    },
  ]
  return (
    <section className="border-y border-line bg-navy-900/40" aria-labelledby="benchmark-preview-title">
      <div className="mx-auto w-full max-w-7xl px-4 py-20 md:px-6 md:py-28">
        <GsapReveal>
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">Measured in public</p>
          <h2 id="benchmark-preview-title" className="mt-3 max-w-[26ch] text-balance text-4xl font-bold tracking-tight text-ink md:text-5xl">
            Trained once, measured in public
          </h2>
          <p className="mt-4 max-w-[65ch] text-[15px] leading-relaxed text-muted">
            One logistic-regression matcher serves every feature set. Thresholds stay frozen between validation and
            test. The Benchmarks page publishes precision, recall, and confusion counts for each dataset.
          </p>
        </GsapReveal>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {cards.map((b, i) => (
            <GsapReveal key={b.title} delay={i * 0.06}>
              <article className="card card-hover flex h-full flex-col p-6">
                <p className="tnum text-[30px] font-bold text-ink">{b.stat}</p>
                <h3 className="mt-2 text-[16px] font-bold text-ink">{b.title}</h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-muted">{b.body}</p>
                <Link to="/benchmarks" className="btn btn-secondary mt-5 w-fit px-4 py-2 text-[13px]">
                  View benchmarks <ArrowRight size={14} aria-hidden />
                </Link>
              </article>
            </GsapReveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function Closing() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-20 md:px-6 md:py-28" aria-labelledby="closing-title">
      <GsapReveal>
        <div className="relative overflow-hidden rounded-[20px] bg-navy-900 px-8 py-12 text-white md:px-14 md:py-16">
          <SceneLayer />
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(36rem_20rem_at_15%_0%,rgb(47_107_255/0.22),transparent_65%),linear-gradient(to_right,rgba(6,11,22,0.55),rgba(6,11,22,0.25))]" />
          <div className="relative grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-8">
              <h2 id="closing-title" className="max-w-[22ch] text-balance text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl">
                Upload two extracts today
              </h2>
              <p className="mt-4 max-w-[56ch] text-[16px] leading-relaxed text-[#a9bcd8]">
                Run the flow from upload to verified write against your own sample — every decision keeps its evidence.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:col-span-4 md:justify-end">
              <Link to="/dashboard" className="btn btn-primary group px-6 py-3 text-[15px]">
                Open live overview
                <ArrowRight size={16} weight="bold" aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </div>
      </GsapReveal>
      <footer className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-line pt-6 text-[13px] text-muted">
        <span className="inline-flex items-center gap-2.5">
          <Logo compact />
          <span>Explainable reconciliation · Verified synchronization</span>
        </span>
        <nav aria-label="Footer" className="ml-auto flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/dashboard" className="transition-colors hover:text-ink">Overview</Link>
          <Link to="/matching" className="transition-colors hover:text-ink">Matching</Link>
          <Link to="/conflicts" className="transition-colors hover:text-ink">Conflicts</Link>
          <Link to="/audit" className="transition-colors hover:text-ink">Audit</Link>
          <Link to="/benchmarks" className="transition-colors hover:text-ink">Benchmarks</Link>
        </nav>
      </footer>
    </section>
  )
}

export default function Landing() {
  const { live, liveOk, specMatch, loading, error } = useLandingData()

  const metrics: Live = live ?? { records: 0, sources: 0, matches: 0, conflicts: 0, jobs: 0 }
  const confidence = specMatch ? (Math.min(specMatch.confidence, 0.999) * 100).toFixed(1) : null
  const evidence = specMatch?.evidence ?? {}
  const emailOk = evidence.email?.match ?? true
  const phoneMissing = evidence.phone?.reason === 'missing_field' || evidence.phone?.match === false
  const nameScore = evidence.name?.score ? `${Math.round(evidence.name.score * 100)} percent` : 'fuzzy'
  const recommendation: string = specMatch?.evidence?.recommendation ?? 'MANUAL REVIEW'
  const risk: string = specMatch?.evidence?.risk ?? specMatch?.risk ?? 'MEDIUM'

  return (
    <div className="min-h-dvh bg-navy-950 text-ink">
      <PublicHeader />
      <Hero />
      <CapabilityStrip />
      {error && (
        <div className="mx-auto w-full max-w-7xl px-4 md:px-6">
          <div role="status" className="mt-8 rounded-[10px] border border-warn/30 bg-warn-soft px-5 py-4 text-[13.5px] font-medium text-warn">
            {error}
          </div>
        </div>
      )}
      <Workflow />
      <ConflictClose />
      <LiveEvidence
        loading={loading}
        liveOk={liveOk}
        hasSpec={!!specMatch}
        confidence={confidence}
        emailOk={emailOk}
        phoneMissing={phoneMissing}
        nameScore={nameScore}
        recommendation={recommendation}
        risk={risk}
        metrics={metrics}
      />
      <BenchmarkPreview />
      <Closing />
    </div>
  )
}
