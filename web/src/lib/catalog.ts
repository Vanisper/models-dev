// Central data + types module for the web app. Reads the merged catalog produced
// by scripts/build-catalog.mjs at build/dev time (Node fs — pages are SSR/SSG).
import { readFileSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_PATH = resolve(__dirname, "../../../data/catalog.merged.json")

export interface ModelCatalogCost {
  input: number
  output: number
  cacheRead?: number
  cacheWrite?: number
}

export interface ModelCatalogBenchmark {
  name: string
  score: number
  metric?: string
  harness?: string
  variant?: string
  dataset?: string
  version?: string
  source?: string
}

export interface ModelCatalogEntry {
  id: string
  lab: string
  slug: string
  name: string
  description?: string
  family?: string
  knowledge?: string
  releaseDate?: string
  lastUpdated?: string
  limit?: { context?: number; output?: number }
  modalities: { input: string[]; output: string[] }
  openWeights: boolean
  reasoning: boolean
  toolCall: boolean
  attachment: boolean
  temperature: boolean
  cost?: ModelCatalogCost
  costByProvider?: Record<string, ModelCatalogCost>
  weights: { label: string; url: string }[]
  benchmarks: ModelCatalogBenchmark[]
}

export interface ModelCatalogLab {
  id: string
  name: string
  description?: string
  logo?: string
  providerCount?: number
  modelCount?: number
  models: ModelCatalogEntry[]
}

export interface ProviderModelCostEntry extends ModelCatalogCost {
  provider: string
}

export interface ModelCatalog {
  models: ModelCatalogEntry[]
  labs: ModelCatalogLab[]
}

export interface Provider {
  id: string
  name?: string
  api?: string
  doc?: string
  npm?: string
  env?: string[]
  models: string[]
}

let cached: ModelCatalog | null = null
let cachedProviders: Provider[] | null = null

const PROVIDERS_PATH = resolve(__dirname, "../../../data/providers.json")

export function getCatalog(): ModelCatalog {
  if (cached) return cached
  cached = JSON.parse(readFileSync(DATA_PATH, "utf8")) as ModelCatalog
  return cached
}

export function getProviders(): Provider[] {
  if (cachedProviders) return cachedProviders
  try {
    cachedProviders = JSON.parse(readFileSync(PROVIDERS_PATH, "utf8")) as Provider[]
  } catch {
    cachedProviders = []
  }
  return cachedProviders
}

export function findModel(lab: string, slug: string): ModelCatalogEntry | undefined {
  return getCatalog().models.find(
    (m) => m.lab === lab && m.slug === slug,
  )
}

export function findLab(id: string): ModelCatalogLab | undefined {
  return getCatalog().labs.find((l) => l.id === id)
}

export function logoUrl(lab: string): string {
  return `/logos/labs/${lab}.svg`
}

// ---- formatting helpers (shared by pages + islands) ----

/** Cost is in USD per million tokens (matches models.dev convention). */
export function formatPrice(value?: number): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—"
  if (value === 0) return "$0"
  if (value < 0.01) return `$${value.toFixed(4)}`
  if (value < 1) return `$${value.toFixed(3)}`
  return `$${value.toFixed(2)}`
}

export function formatPricePerMTok(value?: number): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—"
  return `${formatPrice(value)}/M`
}

export function formatContext(n?: number): string {
  if (!n || !Number.isFinite(n)) return "—"
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

export function formatDate(iso?: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" })
}

export interface PriceRange {
  min: ModelCatalogCost
  max: ModelCatalogCost
  providers: number
}

/** Aggregate the per-provider pricing into a min/max range for a model. */
export function priceRange(model: ModelCatalogEntry): PriceRange | undefined {
  const entries = Object.entries(model.costByProvider ?? {})
  if (entries.length === 0 && model.cost) {
    return { min: model.cost, max: model.cost, providers: 1 }
  }
  if (entries.length === 0) return undefined
  const costs = entries.map(([, c]) => c)
  const pick = (sel: (a: number, b: number) => number, key: keyof ModelCatalogCost) => {
    const vals = costs.map((c) => c[key]).filter((v): v is number => typeof v === "number")
    return vals.length ? sel(...vals) : undefined
  }
  const min: ModelCatalogCost = {
    input: pick(Math.min, "input")!,
    output: pick(Math.min, "output")!,
    cacheRead: pick(Math.min, "cacheRead"),
    cacheWrite: pick(Math.min, "cacheWrite"),
  }
  const max: ModelCatalogCost = {
    input: pick(Math.max, "input")!,
    output: pick(Math.max, "output")!,
    cacheRead: pick(Math.max, "cacheRead"),
    cacheWrite: pick(Math.max, "cacheWrite"),
  }
  return { min, max, providers: entries.length }
}

export interface Stats {
  models: number
  labs: number
  withCost: number
  withBenchmarks: number
  openWeights: number
  reasoning: number
}

export function getStats(): Stats {
  const { models } = getCatalog()
  return {
    models: models.length,
    labs: getCatalog().labs.length,
    withCost: models.filter((m) => m.cost).length,
    withBenchmarks: models.filter((m) => m.benchmarks.length > 0).length,
    openWeights: models.filter((m) => m.openWeights).length,
    reasoning: models.filter((m) => m.reasoning).length,
  }
}
