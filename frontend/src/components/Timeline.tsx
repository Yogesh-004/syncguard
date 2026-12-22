import { useEffect, useState } from 'react'
import api from '../services/api-client'

export default function Timeline({ conflictId }: any) {
  const [items, setItems] = useState<any[]>([])
  useEffect(() => {
    api.get(`/conflicts/${conflictId}/audit`).then((r) => setItems(r.data || [])).catch(() => {})
  }, [conflictId])

  if (!items.length)
    return <p className="mt-3 text-[12px] text-muted">No audit events yet for this conflict.</p>

  return (
    <section className="mt-3 rounded-[10px] border border-line bg-surface-2 p-4" aria-label="Conflict audit timeline">
      <h3 className="text-[13px] font-bold text-ink">Timeline — database-backed</h3>
      <ol className="mt-3 space-y-0">
        {items.map((a: any, i: number) => (
          <li key={a.id} className="relative flex gap-3 pb-3 text-[12px] last:pb-0">
            {i < items.length - 1 ? (
              <span aria-hidden className="absolute left-[3px] top-3 h-full w-px bg-line" />
            ) : null}
            <span aria-hidden className="relative z-[1] mt-1.5 size-[7px] shrink-0 rounded-full bg-accent" />
            <span className="tnum w-[86px] shrink-0 text-muted">
              {a.created_at ? new Date(a.created_at).toLocaleTimeString() : ''}
            </span>
            <span className="min-w-0">
              <span className="font-semibold text-ink">{a.action}</span>{' '}
              <span className="text-muted">
                {a.entity_type} #{a.entity_id}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
