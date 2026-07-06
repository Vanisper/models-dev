import { useEffect, useMemo, useRef, useState } from "preact/hooks"
import Chart from "chart.js/auto"

export interface ChartModel {
  id: string
  name: string
  lab: string
  slug: string
  ctx?: number
  inMin?: number
  outMin?: number
  benchmarks: { name: string; score: number }[]
}

interface Props {
  models: ChartModel[]
}

const PALETTE = [
  "#6ea8fe", "#8b7dff", "#4ade80", "#fbbf24", "#f87171", "#22d3ee",
  "#f472b6", "#a78bfa", "#34d399", "#fcd34d", "#fb923c", "#60a5fa",
  "#c084fc", "#2dd4bf", "#facc15", "#fda4af", "#93c5fd", "#86efac",
]

export default function Charts({ models }: Props) {
  const scatterRef = useRef<HTMLCanvasElement>(null)
  const barRef = useRef<HTMLCanvasElement>(null)
  const scatterChart = useRef<Chart | null>(null)
  const barChart = useRef<Chart | null>(null)

  // benchmark options
  const benchCounts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const m of models) for (const b of m.benchmarks) c[b.name] = (c[b.name] ?? 0) + 1
    return Object.entries(c)
      .filter(([, n]) => n >= 5)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
  }, [models])
  const [bench, setBench] = useState(benchCounts[0] ?? "")

  // ---- scatter: context vs min output price ----
  const scatterPoints = useMemo(() => {
    const labs = [...new Set(models.map((m) => m.lab))]
    const colorOf = (lab: string) => PALETTE[labs.indexOf(lab) % PALETTE.length]
    return models
      .filter((m) => m.ctx && m.outMin !== undefined && m.outMin > 0)
      .map((m) => ({
        x: m.ctx!,
        y: m.outMin!,
        label: m.name,
        id: m.id,
        lab: m.lab,
        color: colorOf(m.lab),
      }))
  }, [models])

  useEffect(() => {
    if (!scatterRef.current) return
    const datasets = groupByLab(scatterPoints)
    scatterChart.current = new Chart(scatterRef.current, {
      type: "scatter",
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: true, position: "right", labels: { color: "#9aa3b3", boxWidth: 10, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const p = (ctx.raw as any).label
                const x = (ctx.raw as any).x
                const y = (ctx.raw as any).y
                return `${p}  ·  ctx ${fmtCtx(x)}  ·  out ${fmtPrice(y)}`
              },
            },
          },
        },
        scales: {
          x: {
            type: "logarithmic",
            title: { display: true, text: "Context window (tokens, log)", color: "#6b7488" },
            ticks: { color: "#6b7488" },
            grid: { color: "rgba(120,130,150,0.12)" },
          },
          y: {
            type: "logarithmic",
            title: { display: true, text: "Min output $/M tok (log)", color: "#6b7488" },
            ticks: { color: "#6b7488", callback: (v) => fmtPrice(Number(v)) },
            grid: { color: "rgba(120,130,150,0.12)" },
          },
        },
      },
    })
    return () => scatterChart.current?.destroy()
  }, [scatterPoints])

  // ---- bar: leaderboard for selected benchmark ----
  useEffect(() => {
    if (!barRef.current || !bench) return
    const rows = models
      .map((m) => ({ m, score: m.benchmarks.find((b) => b.name === bench)?.score }))
      .filter((r): r is { m: ChartModel; score: number } => r.score !== undefined)
      .sort((a, b) => b.score - a.score)
      .slice(0, 25)

    barChart.current = new Chart(barRef.current, {
      type: "bar",
      data: {
        labels: rows.map((r) => r.m.name),
        datasets: [
          {
            label: bench,
            data: rows.map((r) => r.score),
            backgroundColor: rows.map((r) => labColor(r.m.lab)),
            borderRadius: 3,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#6b7488" }, grid: { color: "rgba(120,130,150,0.12)" } },
          y: { ticks: { color: "#9aa3b3", font: { size: 11 } }, grid: { display: false } },
        },
        onClick: (_e, els) => {
          if (els[0]) {
            const r = rows[els[0].index]
            if (r) window.open(`/models/${r.m.lab}/${r.m.slug}`, "_self")
          }
        },
      },
    })
    return () => barChart.current?.destroy()
  }, [bench, models])

  return (
    <div>
      <div class="chart-card" style="margin-bottom:14px">
        <h3>Context window vs. price</h3>
        <p class="hint">
          Each dot is a model. Larger context and lower output price sit toward the bottom-right. Colour encodes the lab.
        </p>
        <div style="position:relative;height:440px">
          <canvas ref={scatterRef} />
        </div>
      </div>

      <div class="chart-card">
        <div class="split wrap" style="margin-bottom:6px">
          <h3 style="margin:0">Benchmark leaderboard</h3>
          <select value={bench} onChange={(e) => setBench((e.target as HTMLSelectElement).value)} aria-label="Benchmark">
            {benchCounts.map((b) => (
              <option value={b}>{b}</option>
            ))}
          </select>
        </div>
        <p class="hint">Top 25 models for the selected benchmark. Click a bar to open the model.</p>
        <div style="position:relative;height:560px">
          <canvas ref={barRef} />
        </div>
      </div>
    </div>
  )
}

function groupByLab(points: { x: number; y: number; label: string; id: string; lab: string; color: string }[]) {
  const map: Record<string, typeof points> = {}
  for (const p of points) (map[p.lab] ??= []).push(p)
  return Object.entries(map).map(([lab, data]) => ({
    label: lab,
    data,
    backgroundColor: data[0]?.color,
    pointRadius: 4,
    pointHoverRadius: 6,
  }))
}
function labColor(lab: string): string {
  const labs = [
    "alibaba","anthropic","cohere","deepseek","google","meta","minimax","mistral",
    "moonshotai","openai","perplexity","xai","xiaomi","zhipuai","nvidia","microsoft",
  ]
  return PALETTE[labs.indexOf(lab) % PALETTE.length] ?? "#6ea8fe"
}
function fmtCtx(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}
function fmtPrice(v: number): string {
  if (v === 0) return "$0"
  if (v < 0.01) return `$${v.toFixed(4)}`
  if (v < 1) return `$${v.toFixed(3)}`
  return `$${v.toFixed(2)}`
}
