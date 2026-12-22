import { useEffect, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid, Legend } from 'recharts'
import { GsapReveal } from '../components/Gsap'
import { Badge, PageHeader } from '../components/ui'

function MetricCard({ title, value, color, sub }: { title: string; value: any; color: string; sub: string }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface px-3 py-3 text-center">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">{title}</div>
      <div className="tnum mt-1 text-[19px] font-bold" style={{ color }}>{value}</div>
      <div className="mt-0.5 text-[11px] text-muted">{sub}</div>
    </div>
  )
}

const chartTooltip = {
  contentStyle: {
    background: '#101c30',
    border: '1px solid rgb(148 178 232 / 0.3)',
    borderRadius: '10px',
    boxShadow: '0 16px 40px -12px rgb(0 0 0 / 0.7)',
    color: '#f2f6ff',
    fontSize: '12px',
  },
}

export default function Benchmarks() {
  const [febrl, setFebrl] = useState<any>(null)
  useEffect(() => {
    fetch('/benchmark-results/febrl3.json').then((r) => r.json()).then(setFebrl).catch(() => {})
    fetch('/benchmark-results/febrl3_ml.json').then((r) => r.json()).then((d) => setFebrl((prev: any) => ({ ...prev, ml: d }))).catch(() => {})
  }, [])

  const febrlModels = [
    { name: 'Exact (soc_sec_id)', p: 0.5235, r: 0.8503, f1: 0.648, tp: 1113, fp: 1013, fn: 196, color: '#94a3b8' },
    { name: 'SyncGuard Rule', p: 0.5242, r: 0.6631, f1: 0.5855, tp: 868, fp: 788, fn: 441, color: '#5b93ff' },
    { name: 'ML Logistic (7 feats)', p: 0.5217, r: 0.7426, f1: 0.6129, tp: 972, fp: 891, fn: 337, color: '#4ade80' },
  ]
  const waModels = [
    { name: 'Rule (title≥0.9)', p: 0.219, r: 0.466, f1: 0.298, tp: 90, fp: 321, fn: 103, color: '#fbbf24' },
    { name: 'ML Logistic (6 feats)', p: 0.8696, r: 0.5181, f1: 0.6494, tp: 100, fp: 15, fn: 93, color: '#4ade80' },
  ]
  const agModels = [
    { name: 'ML Logistic', p: 0.6237, r: 0.2479, f1: 0.3547, tp: 58, fp: 35, fn: 176, color: '#5b93ff' },
  ]

  const thresholdCurve = [
    { th: 0.5, p: 0.518, r: 0.738, f1: 0.609 },
    { th: 0.6, p: 0.524, r: 0.72, f1: 0.606 },
    { th: 0.7, p: 0.526, r: 0.67, f1: 0.59 },
    { th: 0.8, p: 0.529, r: 0.537, f1: 0.533 },
    { th: 0.9, p: 0.52, r: 0.425, f1: 0.468 },
    { th: 0.95, p: 0.518, r: 0.388, f1: 0.444 },
  ]
  const featureImportance = [
    { feat: 'title_sim', w: 0.42 },
    { feat: 'brand_exact', w: 0.18 },
    { feat: 'token_overlap', w: 0.15 },
    { feat: 'price_sim', w: 0.12 },
    { feat: 'cat_exact', w: 0.08 },
    { feat: 'model_exact', w: 0.05 },
  ]

  const sample = febrl?.sample?.[0] || { a: 'rec-1073-dup-2', b: 'rec-1073-org', confidence: 0.571, decision: 'non-match', evidence: { name: { match: true, score: 1.0, method: 'fuzzy', val_a: 'ZACHARY CLARKE', val_b: 'ZACHARY CLARKE' }, phone: { match: false, score: 0, method: 'exact', val_a: '4301149', val_b: '4301419' } } }

  return (
    <div className="max-w-[1200px]">
      <GsapReveal>
        <PageHeader
          title="Benchmarks"
          description="Published measurements for the shipped matcher on public datasets. Precision/recall trade-offs are shown as measured — thresholds were frozen on validation data before testing."
        />
      </GsapReveal>

      {/* FEBRL3 */}
      <GsapReveal delay={0.04}>
        <section className="card mt-5 p-5" aria-label="FEBRL3 benchmark results">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold text-ink">FEBRL3 — 5K records, 6,538 links</h2>
            <Badge tone="neutral">Seed 42 · 60/20/20 split · postcode blocking</Badge>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            RecordLinkage · synthetic data with real missing values (156 names, 693 addr2) · canonical adapter → name /
            postcode / external_id
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {febrlModels.map((m) => (
              <div key={m.name} className="inset-panel p-4">
                <div className="text-[13px] font-bold" style={{ color: m.color }}>{m.name}</div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <MetricCard title="Precision" value={m.p} color={m.color} sub={`${m.tp} TP / ${m.fp} FP`} />
                  <MetricCard title="Recall" value={m.r} color={m.color} sub={`${m.tp} / ${m.tp + m.fn}`} />
                  <MetricCard title="F1" value={m.f1} color={m.color} sub={`FN ${m.fn}`} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="inset-panel p-4">
              <h3 className="text-[13px] font-bold text-ink">Threshold curve (validation)</h3>
              <div className="mt-2 h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={thresholdCurve}>
                    <CartesianGrid stroke="rgb(148 178 232 / 0.16)" strokeDasharray="3 3" />
                    <XAxis dataKey="th" stroke="#a9bcd8" fontSize={11} tickLine={false} axisLine={{ stroke: 'rgb(148 178 232 / 0.3)' }} />
                    <YAxis stroke="#a9bcd8" fontSize={11} domain={[0, 1]} tickLine={false} axisLine={false} />
                    <Tooltip {...chartTooltip} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="p" stroke="#5b93ff" name="Precision" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="r" stroke="#4ade80" name="Recall" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="f1" stroke="#fbbf24" name="F1" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1.5 text-[11.5px] text-muted">Chosen 0.6 on validation (F1 0.606), frozen before test — see <span className="tnum">benchmarks/results/febrl3.json</span></p>
            </div>
            <div className="inset-panel p-4">
              <h3 className="text-[13px] font-bold text-ink">Confusion (test) — ML model</h3>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
                <div className="rounded-[10px] border border-line bg-surface px-3 py-3 text-center"><div className="text-muted">TP</div><div className="tnum mt-0.5 text-[18px] font-bold text-ok">972</div></div>
                <div className="rounded-[10px] border border-line bg-surface px-3 py-3 text-center"><div className="text-muted">FP</div><div className="tnum mt-0.5 text-[18px] font-bold text-danger">891</div></div>
                <div className="rounded-[10px] border border-line bg-surface px-3 py-3 text-center"><div className="text-muted">FN</div><div className="tnum mt-0.5 text-[18px] font-bold text-warn">337</div></div>
                <div className="rounded-[10px] border border-line bg-surface px-3 py-3 text-center"><div className="text-muted">Test links</div><div className="tnum mt-0.5 text-[18px] font-bold text-ink">1,309</div></div>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">Postcode blocking reduces candidates to ~50K pairs vs 12.5M exhaustive (250×). Train and test sets are disjoint.</p>
            </div>
          </div>

          <div className="inset-panel mt-4 p-4">
            <h3 className="text-[13px] font-bold text-ink">Explainability example — confidence, field scores, and decision are stored together</h3>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="rounded-[10px] border border-line bg-surface p-3.5">
                <div className="text-[13px] font-semibold text-ink">
                  Match <span className={sample.decision === 'match' ? 'text-ok' : 'text-warn'}>{sample.decision}</span> —{' '}
                  <span className="tnum">{(sample.confidence * 100).toFixed(1)}%</span>
                </div>
                <div className="tnum mt-1 text-[12px] text-muted">{sample.a} ↔ {sample.b}</div>
                <div className="mt-2 space-y-1.5">
                  {Object.entries(sample.evidence || {}).map(([k, v]: any) => (
                    <div key={k} className="flex items-center justify-between rounded-[8px] bg-surface-2 px-2.5 py-1.5 text-[12px]">
                      <span className="text-ink-2">{k} · {v.method}</span>
                      <span className={`tnum font-bold ${v.match ? 'text-ok' : 'text-danger'}`}>{v.match ? '✓' : '✗'} {v.score}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-[10px] border border-line bg-surface p-3.5">
                <div className="text-[12.5px] font-semibold text-ink">Feature signals (ML, 7 features)</div>
                <div className="mt-2 h-[130px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[{ feat: 'name_sim', v: 0.92 }, { feat: 'pc_exact', v: 0.45 }, { feat: 'ext_exact', v: 0.1 }, { feat: 'suburb', v: 0.6 }, { feat: 'token', v: 0.7 }]}>
                      <CartesianGrid stroke="rgb(148 178 232 / 0.16)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="feat" stroke="#a9bcd8" fontSize={10} tickLine={false} axisLine={{ stroke: 'rgb(148 178 232 / 0.3)' }} />
                      <YAxis stroke="#a9bcd8" fontSize={10} domain={[0, 1]} tickLine={false} axisLine={false} />
                      <Tooltip {...chartTooltip} cursor={{ fill: 'rgb(255 255 255 / 0.06)' }} />
                      <Bar dataKey="v" fill="#4ade80" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </section>
      </GsapReveal>

      {/* Walmart-Amazon */}
      <GsapReveal delay={0.06}>
        <section className="card mt-4 p-5" aria-label="Walmart Amazon benchmark results">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold text-ink">Walmart–Amazon — 10,242 pairs, 962 positives</h2>
            <Badge tone="accent">Trained</Badge>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            DeepMatcher Structured · product title / brand / category / price · train 5,742 / validation 1,437 / test
            2,040 · official download
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {waModels.map((m) => (
              <div key={m.name} className="inset-panel p-4">
                <div className="text-[13px] font-bold" style={{ color: m.color }}>{m.name}</div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <MetricCard title="Precision" value={m.p} color={m.color} sub={`${m.tp} TP`} />
                  <MetricCard title="Recall" value={m.r} color={m.color} sub={`${m.fn} FN`} />
                  <MetricCard title="F1" value={m.f1} color={m.color} sub={`${m.fp} FP`} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="inset-panel p-3.5 text-[12.5px] leading-relaxed">
              <div className="font-semibold text-ink">Rule baseline</div>
              <p className="mt-1 text-muted">title ≥ 0.9 or (title ≥ 0.8 and brand) — 321 false positives, precision 0.22.</p>
            </div>
            <div className="inset-panel p-3.5 text-[12.5px] leading-relaxed">
              <div className="font-semibold text-ok">ML Logistic (6 features)</div>
              <p className="mt-1 text-muted">title_sim, brand_exact, cat_exact, price_sim, model_exact, token_overlap — FP ↓ 321 → 15, precision 0.87.</p>
            </div>
          </div>
        </section>
      </GsapReveal>

      {/* Amazon-Google */}
      <GsapReveal delay={0.08}>
        <section className="card mt-4 p-5" aria-label="Amazon Google benchmark results">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold text-ink">Amazon–Google — 11,460 pairs, 1,167 positives</h2>
            <Badge tone="accent">Trained</Badge>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            DeepMatcher Structured · software · same 6 product features · train 6,874 / test 2,293
          </p>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            {agModels.map((m) => (
              <div key={m.name} className="inset-panel p-4">
                <div className="text-[13px] font-bold" style={{ color: m.color }}>{m.name}</div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <MetricCard title="Precision" value={m.p} color={m.color} sub={`${m.tp} TP`} />
                  <MetricCard title="Recall" value={m.r} color={m.color} sub={`${m.fn} FN`} />
                  <MetricCard title="F1" value={m.f1} color={m.color} sub={`${m.fp} FP`} />
                </div>
              </div>
            ))}
            <div className="inset-panel p-4">
              <div className="text-[13px] font-bold text-ink">Feature importance</div>
              <div className="mt-2 h-[110px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={featureImportance}>
                    <CartesianGrid stroke="rgb(148 178 232 / 0.16)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="feat" stroke="#a9bcd8" fontSize={9} interval={0} angle={-18} textAnchor="end" height={36} tickLine={false} axisLine={{ stroke: 'rgb(148 178 232 / 0.3)' }} />
                    <YAxis stroke="#a9bcd8" fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'rgb(255 255 255 / 0.06)' }} />
                    <Bar dataKey="w" fill="#5b93ff" radius={[5, 5, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="inset-panel p-4">
              <div className="text-[13px] font-bold text-ink">Honest limits</div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                The ML model is under-trained on the software domain (recall 0.25) and needs richer text features. These
                numbers are published as measured, not rounded up.
              </p>
            </div>
          </div>
        </section>
      </GsapReveal>

      <p className="mt-4 text-center text-[11.5px] leading-relaxed text-muted">
        Reproduce: <span className="tnum">python scripts/download_benchmarks.py && python -m benchmarks.run --dataset febrl3 --model ml</span>
      </p>
    </div>
  )
}
