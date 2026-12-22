import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  CaretDoubleLeft,
  CaretDoubleRight,
  ChartBar,
  ClockCounterClockwise,
  Database,
  FileText,
  GitBranch,
  House,
  Lightning,
  List,
  Scales,
  Scroll,
  SignOut,
  Table,
  X,
} from '@phosphor-icons/react'
import { useAuth } from '../hooks/useAuth'
import { Badge, Logo } from './ui'
import SceneLayer from './SceneLayer'

const NAV = [
  { to: '/dashboard', label: 'Overview', icon: House },
  { to: '/live', label: 'Live Analysis', icon: Lightning },
  { to: '/sources', label: 'Sources', icon: Database },
  { to: '/records', label: 'Records', icon: Table },
  { to: '/matching', label: 'Matching', icon: GitBranch },
  { to: '/conflicts', label: 'Conflicts', icon: Scales },
  { to: '/jobs', label: 'Jobs', icon: ClockCounterClockwise },
  { to: '/audit', label: 'Audit Trail', icon: Scroll },
  { to: '/benchmarks', label: 'Benchmarks', icon: ChartBar },
]

const TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/live': 'Live Analysis',
  '/sources': 'Sources',
  '/records': 'Records',
  '/matching': 'Matching',
  '/conflicts': 'Conflicts',
  '/jobs': 'Jobs',
  '/audit': 'Audit Trail',
  '/benchmarks': 'Benchmarks',
}

function NavItems({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          aria-label={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            `group relative flex items-center gap-3 rounded-[8px] px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
              collapsed ? 'justify-center' : ''
            } ${
              isActive
                ? 'bg-navy-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]'
                : 'text-[#a9bcd8] hover:bg-navy-800 hover:text-white'
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <span aria-hidden className="absolute left-0 top-1/2 h-5 w-[3px] -translate-x-[9px] -translate-y-1/2 rounded-full bg-accent" />
              ) : null}
              <item.icon size={19} weight={isActive ? 'fill' : 'regular'} aria-hidden className="shrink-0" />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function OperatorBlock({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { state, devOpen, logout } = useAuth()

  if (devOpen) {
    return collapsed ? (
      <div className="flex justify-center" title="Development mode: no key configured">
        <Badge tone="warn">Dev</Badge>
      </div>
    ) : (
      <div className="px-4 py-3">
        <Badge tone="warn" dot>
          Dev open — no key set
        </Badge>
      </div>
    )
  }

  if (state === 'authenticated') {
    return collapsed ? (
      <div className="flex flex-col items-center gap-2">
        <span
          aria-hidden
          className="grid size-9 place-items-center rounded-full bg-accent text-[12px] font-bold text-white"
          title="Operator session"
        >
          OP
        </span>
        <button
          type="button"
          onClick={() => void logout()}
          title="Sign out"
          aria-label="Sign out"
          className="grid size-9 place-items-center rounded-[8px] text-[#a9bcd8] transition-colors hover:bg-navy-800 hover:text-white"
        >
          <SignOut size={18} aria-hidden />
        </button>
      </div>
    ) : (
      <div className="px-4 py-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-bold text-white">
            OP
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-semibold text-white">Operator</div>
            <div className="text-[11px] text-[#9db2d4]">Signed in</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="btn mt-3 w-full border border-white/15 bg-transparent px-3 py-2 text-[12.5px] text-[#c7d5ea] hover:bg-navy-800 hover:text-white"
        >
          <SignOut size={15} aria-hidden /> Sign out
        </button>
      </div>
    )
  }

  return collapsed ? (
    <div className="flex justify-center">
      <Link
        to="/dashboard"
        onClick={onNavigate}
        title="Sign in"
        aria-label="Sign in"
        className="grid size-9 place-items-center rounded-full bg-accent text-white transition-colors hover:bg-accent-strong"
      >
        <FileText size={17} aria-hidden />
      </Link>
    </div>
  ) : (
    <div className="px-4 py-3">
      <p className="text-[12px] leading-relaxed text-[#9db2d4]">Live workspace data is protected.</p>
      <Link
        to="/dashboard"
        onClick={onNavigate}
        className="btn btn-primary mt-2.5 w-full px-3 py-2 text-[12.5px]"
      >
        Sign in
      </Link>
    </div>
  )
}

export default function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { state, devOpen } = useAuth()
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sg-sidebar-collapsed') === '1'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    try {
      localStorage.setItem('sg-sidebar-collapsed', collapsed ? '1' : '0')
    } catch {
      /* storage unavailable — collapse simply will not persist */
    }
  }, [collapsed])

  const title = TITLES[location.pathname] || 'SyncGuard'

  return (
    <div className="relative min-h-dvh bg-navy-950 text-ink">
      {/* One continuous 3D world behind every app page */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <SceneLayer />
        <div className="absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_-10%,rgb(47_107_255/0.16),transparent_65%),linear-gradient(to_bottom,rgba(6,11,22,0.42),rgba(6,11,22,0.62))]" />
      </div>
      <div className="relative z-[1]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[90] focus:rounded-[8px] focus:bg-accent focus:px-4 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-white/10 bg-navy-900/75 shadow-sidebar backdrop-blur-md transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[78px]' : 'w-[264px]'
        }`}
      >
        <div className={`flex items-center border-b border-white/10 px-4 py-4 ${collapsed ? 'justify-center px-2' : 'justify-between'}`}>
          <Link to="/" aria-label="SyncGuard home" className="min-w-0">
            <Logo dark compact={collapsed} />
          </Link>
          {!collapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="grid size-8 shrink-0 place-items-center rounded-[8px] text-[#a9bcd8] transition-colors hover:bg-navy-800 hover:text-white"
            >
              <CaretDoubleLeft size={17} aria-hidden />
            </button>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto py-4">
          <NavItems collapsed={collapsed} />
          {collapsed ? (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="grid size-9 place-items-center rounded-[8px] text-[#a9bcd8] transition-colors hover:bg-navy-800 hover:text-white"
              >
                <CaretDoubleRight size={17} aria-hidden />
              </button>
            </div>
          ) : null}
        </div>

        <div className="border-t border-white/10 py-2">
          <OperatorBlock collapsed={collapsed} />
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 cursor-default bg-navy-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-[284px] max-w-[86vw] flex-col bg-navy-900 shadow-pop">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <Link to="/" aria-label="SyncGuard home">
                <Logo dark />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="grid size-9 place-items-center rounded-[8px] text-[#c7d5ea] hover:bg-navy-800 hover:text-white"
              >
                <X size={19} aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4">
              <NavItems onNavigate={() => setMobileOpen(false)} />
            </div>
            <div className="border-t border-white/10 py-2">
              <OperatorBlock onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        </div>
      ) : null}

      {/* Content column */}
      <div className={`transition-[padding] duration-200 ${collapsed ? 'lg:pl-[78px]' : 'lg:pl-[264px]'}`}>
        <header className="sticky top-0 z-30 border-b border-line bg-navy-900/70 backdrop-blur-md">
          <div className="mx-auto flex h-[60px] w-full max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <span className="shrink-0 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                aria-expanded={mobileOpen}
                className="btn btn-ghost grid size-10 place-items-center px-0"
              >
                <List size={21} aria-hidden />
              </button>
            </span>
            <Link to="/" className="shrink-0 lg:hidden" aria-label="SyncGuard home">
              <Logo compact />
            </Link>
            <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-[13px] sm:flex">
              <Link to="/dashboard" className="font-medium text-muted transition-colors hover:text-ink">
                SyncGuard
              </Link>
              <span aria-hidden className="text-faint">
                /
              </span>
              <span aria-current="page" className="truncate font-semibold text-ink">
                {title}
              </span>
            </nav>
            <div className="ml-auto flex items-center gap-2">
              {devOpen ? (
                <span className="hidden md:inline-flex">
                  <Badge tone="warn" dot>
                    Dev open
                  </Badge>
                </span>
              ) : state === 'authenticated' ? (
                <span className="hidden md:inline-flex">
                  <Badge tone="ok" dot>
                    Operator session
                  </Badge>
                </span>
              ) : state === 'anonymous' ? (
                <span className="hidden md:inline-flex">
                  <Badge tone="neutral">Signed out</Badge>
                </span>
              ) : null}
              <span className="hidden sm:block">
                <Link to="/live" className="btn btn-primary px-3.5 py-2 text-[13px]">
                  <Lightning size={15} weight="fill" aria-hidden /> New analysis
                </Link>
              </span>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8" style={{ textShadow: '0 1px 10px rgb(3 7 18 / 0.55)' }}>
          <div key={location.pathname} className="page-enter">
            {children}
          </div>
          <footer className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-5 text-[12px] text-muted">
            <span className="font-semibold text-ink-2">SyncGuard</span>
            <span>Explainable reconciliation · Verified synchronization</span>
            <span className="ml-auto flex gap-4">
              <Link to="/dashboard" className="transition-colors hover:text-ink">
                Overview
              </Link>
              <Link to="/benchmarks" className="transition-colors hover:text-ink">
                Benchmarks
              </Link>
            </span>
          </footer>
        </main>
      </div>
      </div>{/* close relative wrapper */}
    </div>
  )
}
