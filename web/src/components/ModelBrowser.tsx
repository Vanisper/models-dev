import { useMemo, useState } from "preact/hooks"

export interface ModelRow {
  id: string
  name: string
  lab: string
  labName: string
  slug: string
  description?: string
  reasoning: boolean
  toolCall: boolean
  openWeights: boolean
  attachment: boolean
  inputModalities: string[]
  outputModalities: string[]
  ctx?: number
  inMin?: number
  outMin?: number
  providers: number
  releaseDate?: string
}

interface Props {
  models: ModelRow[]
  labs: { id: string; name: string; count: number }[]
}

type SortKey = "released" | "name" | "ctx" | "priceIn" | "priceOut"

const capabilityChips: { key: keyof ModelRow; label: string; cls: string }[] = [
  { key: "reasoning", label: "reasoning", cls: "accent" },
  { key: "toolCall", label: "tools", cls: "green" },
  { key: "openWeights", label: "open weights", cls: "amber" },
  { key: "attachment", label: "vision", cls: "" },
]

export default function ModelBrowser({ models, labs }: Props) {
  const [q, setQ] = useState("")
  const [lab, setLab] = useState("")
  const [caps, setCaps] = useState<Record<string, boolean>>({})
  const [modality, setModality] = useState("")
  const [onlyPriced, setOnlyPriced] = useState(false)
  const [sort, setSort] = useState<SortKey>("released")

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let list = models.filter((m) => {
      if (needle) {
        const hay = `${m.name} ${m.id} ${m.description ?? ""} ${m.labName}`.toLowerCase()
        if (!hay.includes(needle)) return false
      }
      if (lab && m.lab !== lab) return false
      for (const c of capabilityChips) {
        if (caps[c.key] && !m[c.key]) return false
      }
      if (modality) {
        if (!m.inputModalities.includes(modality) && !m.outputModalities.includes(modality)) return false
      }
      if (onlyPriced && m.inMin === undefined) return false
      return true
    })
    list = list.sort((a, b) => {
      switch (sort) {
        case "name":
          return a.name.localeCompare(b.name)
        case "ctx":
          return (b.ctx ?? 0) - (a.ctx ?? 0)
        case "priceIn":
          return (a.inMin ?? Infinity) - (b.inMin ?? Infinity)
        case "priceOut":
          return (a.outMin ?? Infinity) - (b.outMin ?? Infinity)
        case "released":
        default:
          return (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "")
      }
    })
    return list
  }, [models, q, lab, caps, modality, onlyPriced, sort])

  const toggleCap = (k: string) => setCaps((s) => ({ ...s, [k]: !s[k] }))
  const reset = () => {
    setQ("")
    setLab("")
    setCaps({})
    setModality("")
    setOnlyPriced(false)
    setSort("released")
  }
  const activeCount =
    (lab ? 1 : 0) + Object.values(caps).filter(Boolean).length + (modality ? 1 : 0) + (onlyPriced ? 1 : 0)

  return (
    <div>
      <div class="toolbar">
        <div class="search-wrap">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            placeholder={`Search ${models.length} models by name, lab, description…`}
            value={q}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
          />
        </div>
        <select value={lab} onChange={(e) => setLab((e.target as HTMLSelectElement).value)} aria-label="Lab">
          <option value="">All labs</option>
          {labs.map((l) => (
            <option value={l.id}>
              {l.name} ({l.count})
            </option>
          ))}
        </select>
        <select value={modality} onChange={(e) => setModality((e.target as HTMLSelectElement).value)} aria-label="Modality">
          <option value="">Any modality</option>
          <option value="text">Text</option>
          <option value="image">Image</option>
          <option value="audio">Audio</option>
          <option value="pdf">PDF</option>
          <option value="video">Video</option>
        </select>
        <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value as SortKey)} aria-label="Sort">
          <option value="released">Newest</option>
          <option value="name">Name A–Z</option>
          <option value="ctx">Context (large first)</option>
          <option value="priceIn">Input price ↑</option>
          <option value="priceOut">Output price ↑</option>
        </select>
      </div>

      <div class="facets">
        {capabilityChips.map((c) => (
          <button
            type="button"
            class={`facet ${caps[c.key] ? "on " + c.cls : ""}`}
            onClick={() => toggleCap(c.key as string)}
          >
            {c.label}
          </button>
        ))}
        <label class={`facet ${onlyPriced ? "on" : ""}`}>
          <input type="checkbox" checked={onlyPriced} onChange={() => setOnlyPriced((v) => !v)} hidden />
          has pricing
        </label>
        {activeCount > 0 && (
          <button type="button" class="facet reset" onClick={reset}>
            clear ({activeCount})
          </button>
        )}
        <span class="spacer" />
        <span class="result-count">
          {filtered.length} / {models.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div class="empty">No models match your filters.</div>
      ) : (
        <div class="result-grid">
          {filtered.map((m) => (
            <a class="rcard" href={`/models/${m.lab}/${m.slug}`}>
              <div class="rhead">
                <img src={`/logos/labs/${m.lab}.svg`} alt="" width="22" height="22" class="lab-logo" loading="lazy" />
                <div class="rtitle">
                  <strong>{m.name}</strong>
                  <span class="tag">{m.id}</span>
                </div>
              </div>
              {m.description && <p class="rdesc">{m.description}</p>}
              <div class="chip-row" style="margin-bottom:9px;min-height:20px">
                {m.reasoning && <span class="badge accent">reasoning</span>}
                {m.toolCall && <span class="badge green">tools</span>}
                {m.openWeights && <span class="badge amber">open weights</span>}
                {m.attachment && <span class="badge">vision</span>}
              </div>
              <div class="rfoot">
                <span class="faint">ctx <span class="mono">{fmtCtx(m.ctx)}</span></span>
                <span class="faint">in <span class="mono">{fmtPrice(m.inMin)}</span></span>
                <span class="faint">out <span class="mono">{fmtPrice(m.outMin)}</span></span>
                {m.providers > 1 && <span class="badge" style="font-size:10px">{m.providers}p</span>}
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

function fmtPrice(v?: number): string {
  if (v === undefined || !Number.isFinite(v)) return "—"
  if (v === 0) return "$0/M"
  if (v < 0.01) return `$${v.toFixed(4)}/M`
  if (v < 1) return `$${v.toFixed(3)}/M`
  return `$${v.toFixed(2)}/M`
}
function fmtCtx(n?: number): string {
  if (!n || !Number.isFinite(n)) return "—"
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}
