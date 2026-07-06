import { useEffect, useMemo, useState } from "preact/hooks"

export interface CompareModel {
  id: string
  name: string
  lab: string
  labName: string
  slug: string
  ctx?: number
  maxOut?: number
  inMin?: number
  outMin?: number
  providers: number
  reasoning: boolean
  toolCall: boolean
  openWeights: boolean
  attachment: boolean
  temperature: boolean
  knowledge?: string
  releaseDate?: string
  family?: string
  benchmarks: { name: string; score: number }[]
}

interface Props {
  models: CompareModel[]
  initialIds: string[]
}

export default function Compare({ models, initialIds }: Props) {
  const byId = useMemo(() => new Map(models.map((m) => [m.id, m])), [models])
  const [ids, setIds] = useState<string[]>(initialIds.filter((id) => byId.has(id)))
  const [q, setQ] = useState("")

  // Hydrate selection from the URL on mount (static build can't read query server-side).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const urlIds = (params.get("ids") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((id) => id && byId.has(id) && !ids.includes(id))
    if (urlIds.length) setIds((cur) => [...cur, ...urlIds])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selected = ids.map((id) => byId.get(id)!).filter(Boolean)

  const syncUrl = (next: string[]) => {
    const params = new URLSearchParams()
    if (next.length) params.set("ids", next.join(","))
    const url = params.toString() ? `/compare?${params}` : "/compare"
    window.history.replaceState(null, "", url)
  }
  const add = (id: string) => {
    if (ids.includes(id)) return
    const next = [...ids, id]
    setIds(next)
    syncUrl(next)
    setQ("")
  }
  const remove = (id: string) => {
    const next = ids.filter((x) => x !== id)
    setIds(next)
    syncUrl(next)
  }

  const suggestions = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return []
    return models
      .filter((m) => !ids.includes(m.id))
      .filter((m) => `${m.name} ${m.id} ${m.labName}`.toLowerCase().includes(needle))
      .slice(0, 8)
  }, [models, ids, q])

  // best-value helpers
  const min = (sel: CompareModel[], get: (m: CompareModel) => number | undefined) => {
    const vals = sel.map(get).filter((v): v is number => typeof v === "number")
    if (!vals.length) return undefined
    return Math.min(...vals)
  }
  const max = (sel: CompareModel[], get: (m: CompareModel) => number | undefined) => {
    const vals = sel.map(get).filter((v): v is number => typeof v === "number")
    if (!vals.length) return undefined
    return Math.max(...vals)
  }
  const minIn = selected.length >= 2 ? min(selected, (m) => m.inMin) : undefined
  const minOut = selected.length >= 2 ? min(selected, (m) => m.outMin) : undefined
  const maxCtx = selected.length >= 2 ? max(selected, (m) => m.ctx) : undefined

  // shared benchmark names across selected models
  const sharedBenchNames = useMemo(() => {
    if (selected.length < 2) return []
    const counts: Record<string, number> = {}
    for (const m of selected) {
      for (const b of m.benchmarks) counts[b.name] = (counts[b.name] ?? 0) + 1
    }
    return Object.entries(counts)
      .filter(([, c]) => c >= 2)
      .map(([n]) => n)
      .slice(0, 8)
  }, [selected])

  return (
    <div>
      <div class="add-bar">
        <div class="search-wrap">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <input
            type="search"
            placeholder="Add models to compare…"
            value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          />
        </div>
        {suggestions.length > 0 && (
          <div class="suggest">
            {suggestions.map((s) => (
              <button type="button" class="suggest-item" onClick={() => add(s.id)}>
                <img src={`/logos/labs/${s.lab}.svg`} alt="" width="18" height="18" class="lab-logo" />
                <span>{s.name}</span>
                <span class="tag">{s.id}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected.length === 0 ? (
        <div class="empty">Add two or more models above to compare specs, pricing, and capabilities side by side.</div>
      ) : (
        <div class="cmp-scroll">
          <table class="table cmp-table">
            <thead>
              <tr>
                <th class="label-col"> </th>
                {selected.map((m) => (
                  <th>
                    <div class="cmp-head">
                      <a href={`/models/${m.lab}/${m.slug}`}>{m.name}</a>
                      <button type="button" class="x" onClick={() => remove(m.id)} aria-label="remove">
                        ×
                      </button>
                    </div>
                    <div class="tag">{m.id}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <SpecRow label="Lab" cells={selected.map((m) => m.labName)} />
              <SpecRow label="Released" cells={selected.map((m) => m.releaseDate ?? "—")} />
              <SpecRow label="Family" cells={selected.map((m) => m.family ?? "—")} />
              <SpecRow label="Knowledge" cells={selected.map((m) => m.knowledge ?? "—")} />
              <NumRow label="Context" cells={selected.map((m) => m.ctx)} fmt={fmtCtx} best={maxCtx} bestIsMax />
              <NumRow label="Max output" cells={selected.map((m) => m.maxOut)} fmt={fmtCtx} />
              <NumRow
                label="Input $/M (min)"
                cells={selected.map((m) => m.inMin)}
                fmt={fmtPrice}
                best={minIn}
              />
              <NumRow
                label="Output $/M (min)"
                cells={selected.map((m) => m.outMin)}
                fmt={fmtPrice}
                best={minOut}
              />
              <NumRow label="Providers" cells={selected.map((m) => m.providers)} fmt={String} />
              <FlagRow label="Reasoning" cells={selected.map((m) => m.reasoning)} />
              <FlagRow label="Tool calls" cells={selected.map((m) => m.toolCall)} />
              <FlagRow label="Open weights" cells={selected.map((m) => m.openWeights)} />
              <FlagRow label="Vision" cells={selected.map((m) => m.attachment)} />

              {sharedBenchNames.map((bn) => {
                const scores = selected.map((m) => m.benchmarks.find((b) => b.name === bn)?.score)
                const best = max(selected, (_m, i) => scores[i])
                return (
                  <NumRow label={`benhmark · ${bn}`} cells={scores} fmt={fmtScore} best={best} bestIsMax />
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function SpecRow({ label, cells }: { label: string; cells: string[] }) {
  return (
    <tr>
      <td class="label-col">{label}</td>
      {cells.map((c) => (
        <td>{c}</td>
      ))}
    </tr>
  )
}
function NumRow({
  label,
  cells,
  fmt,
  best,
  bestIsMax,
}: {
  label: string
  cells: (number | undefined)[]
  fmt: (n: number) => string
  best?: number
  bestIsMax?: boolean
}) {
  return (
    <tr>
      <td class="label-col">{label}</td>
      {cells.map((c) => {
        const isBest = best !== undefined && c === best && cells.filter((x) => x === best).length < cells.length
        return (
          <td class={`num ${isBest ? "best" : ""}`}>
            {c === undefined ? "—" : fmt(c)}
          </td>
        )
      })}
    </tr>
  )
}
function FlagRow({ label, cells }: { label: string; cells: boolean[] }) {
  return (
    <tr>
      <td class="label-col">{label}</td>
      {cells.map((c) => (
        <td>{c ? <span class="badge green" style="font-size:10px">yes</span> : <span class="tag">no</span>}</td>
      ))}
    </tr>
  )
}

function fmtPrice(v: number): string {
  if (v === 0) return "$0/M"
  if (v < 0.01) return `$${v.toFixed(4)}/M`
  if (v < 1) return `$${v.toFixed(3)}/M`
  return `$${v.toFixed(2)}/M`
}
function fmtCtx(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}
function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}
