import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth'
import AuthGate from './components/AuthGate'
import AppShell from './components/AppShell'

/* Route-level code splitting: page chunks (including Recharts on
   Dashboard/Benchmarks and GSAP hero code on Landing) load on demand
   instead of inflating the initial bundle. The shell and auth gate
   stay eager so navigation and sign-in are immediate. */
const Landing = lazy(() => import('./pages/Landing'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Records = lazy(() => import('./pages/Records'))
const Matching = lazy(() => import('./pages/Matching'))
const Conflicts = lazy(() => import('./pages/Conflicts'))
const Sources = lazy(() => import('./pages/Sources'))
const Jobs = lazy(() => import('./pages/Jobs'))
const LiveAnalysis = lazy(() => import('./pages/LiveAnalysis'))
const Benchmarks = lazy(() => import('./pages/Benchmarks'))
const Audit = lazy(() => import('./pages/Audit'))

function PageFallback() {
  return (
    <div className="py-4" aria-busy="true" aria-label="Loading page">
      <div className="skeleton h-8 w-56" />
      <div className="skeleton mt-4 h-64 w-full" />
    </div>
  )
}

function LandingFallback() {
  return <div className="min-h-dvh bg-navy-950" aria-busy="true" aria-label="Loading SyncGuard" />
}

function Shell() {
  return (
    <AppShell>
      <Routes>
        <Route path="/dashboard" element={<AuthGate><Suspense fallback={<PageFallback />}><Dashboard /></Suspense></AuthGate>} />
        <Route path="/live" element={<AuthGate><Suspense fallback={<PageFallback />}><LiveAnalysis /></Suspense></AuthGate>} />
        <Route path="/benchmarks" element={<Suspense fallback={<PageFallback />}><Benchmarks /></Suspense>} />
        <Route path="/records" element={<AuthGate><Suspense fallback={<PageFallback />}><Records /></Suspense></AuthGate>} />
        <Route path="/matching" element={<AuthGate><Suspense fallback={<PageFallback />}><Matching /></Suspense></AuthGate>} />
        <Route path="/conflicts" element={<AuthGate><Suspense fallback={<PageFallback />}><Conflicts /></Suspense></AuthGate>} />
        <Route path="/sources" element={<AuthGate><Suspense fallback={<PageFallback />}><Sources /></Suspense></AuthGate>} />
        <Route path="/jobs" element={<AuthGate><Suspense fallback={<PageFallback />}><Jobs /></Suspense></AuthGate>} />
        <Route path="/audit" element={<AuthGate><Suspense fallback={<PageFallback />}><Audit /></Suspense></AuthGate>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Suspense fallback={<LandingFallback />}><Landing /></Suspense>} />
        <Route path="/*" element={<Shell />} />
      </Routes>
    </AuthProvider>
  )
}
