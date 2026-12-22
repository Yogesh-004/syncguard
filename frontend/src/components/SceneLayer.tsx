import { lazy, Suspense } from 'react'

/* The 3D scene is heavy (Three.js) — load it as a separate chunk after
   first paint so the hero text/CTAs render instantly. If WebGL is
   unavailable, the CSS gradient behind it remains as the fallback. */
const NodeScene = lazy(() => import('./NodeScene'))

export default function SceneLayer({ className = '' }: { className?: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 ${className}`} aria-hidden="true">
      <Suspense fallback={null}>
        <NodeScene className="h-full w-full" />
      </Suspense>
    </div>
  )
}
