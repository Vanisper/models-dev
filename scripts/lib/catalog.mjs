// Faithful port of opencode packages/stats/app/src/routes/model-catalog.ts
// Enhancement: in addition to the canonical (last-wins) `cost`, each model also
// carries `costByProvider` aggregating pricing across every provider that lists it.
//
// Compatibility note: replaces Array.prototype.toSorted (Node 20+) with slice().sort()
// so the script runs on Node 18.

export const modelCatalogSourceUrl = "https://models.dev/catalog.json"
export const modelCatalogPricingUrl = "https://models.dev/api.json"
export const modelCatalogLabSourceUrl = "https://models.dev/labs"
export const modelCatalogOrigin = "https://models.dev"

/**
 * @typedef {Object} ModelCatalogCost
 * @property {number} input
 * @property {number} output
 * @property {number} [cacheRead]
 * @property {number} [cacheWrite]
 *
 * @typedef {Object} ModelCatalogBenchmark
 * @property {string} name
 * @property {number} score
 * @property {string} [metric]
 * @property {string} [harness]
 * @property {string} [variant]
 * @property {string} [dataset]
 * @property {string} [version]
 * @property {string} [source]
 *
 * @typedef {Object} ModelCatalogEntry
 * @property {string} id
 * @property {string} lab
 * @property {string} slug
 * @property {string} name
 * @property {string} [description]
 * @property {string} [family]
 * @property {string} [knowledge]
 * @property {string} [releaseDate]
 * @property {string} [lastUpdated]
 * @property {{ context?: number, output?: number }} [limit]
 * @property {{ input: string[], output: string[] }} modalities
 * @property {boolean} openWeights
 * @property {boolean} reasoning
 * @property {boolean} toolCall
 * @property {boolean} attachment
 * @property {boolean} temperature
 * @property {ModelCatalogCost} [cost]
 * @property {Record<string, ModelCatalogCost>} [costByProvider]
 * @property {{ label: string, url: string }[]} weights
 * @property {ModelCatalogBenchmark[]} benchmarks
 *
 * @typedef {Object} ModelCatalogLab
 * @property {string} id
 * @property {string} name
 * @property {string} [description]
 * @property {string} [logo]
 * @property {number} [providerCount]
 * @property {number} [modelCount]
 * @property {ModelCatalogEntry[]} models
 *
 * @typedef {Object} ModelCatalog
 * @property {ModelCatalogEntry[]} models
 * @property {ModelCatalogLab[]} labs
 *
 * @typedef {Object} ModelCatalogProvider
 * @property {string} id
 * @property {string} [name]
 * @property {string} [api]
 * @property {string} [doc]
 * @property {string} [npm]
 * @property {string[]} [env]
 * @property {string[]} [models]
 */

export function catalogSlug(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
}

export function catalogLabSlug(value) {
  const slug = catalogSlug(value)
  const aliases = {
    moonshot: "moonshotai",
    qwen: "alibaba",
    zhipu: "zhipuai",
    zai: "zhipuai",
  }
  return aliases[slug] ?? slug
}

export function catalogIdKey(value) {
  return value.split("/").map(catalogSlug).join("/")
}

export function formatCatalogLabName(lab) {
  const known = {
    alibaba: "Alibaba",
    anthropic: "Anthropic",
    cohere: "Cohere",
    deepseek: "DeepSeek",
    google: "Google",
    meta: "Meta",
    minimax: "MiniMax",
    mistral: "Mistral",
    moonshotai: "Moonshot",
    openai: "OpenAI",
    perplexity: "Perplexity",
    stepfun: "StepFun",
    tencent: "Tencent",
    xai: "xAI",
    xiaomi: "Xiaomi",
    zai: "Z.ai",
    qwen: "Qwen",
    zhipu: "Zhipu",
    zhipuai: "Zhipu",
  }
  return (
    known[catalogSlug(lab)] ??
    lab.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  )
}

export function findModelCatalogEntry(catalog, model, lab) {
  const normalizedId = lab ? `${catalogLabSlug(lab)}/${catalogSlug(model)}` : model.trim().toLowerCase()
  const leaf = catalogSlug(model)
  return (
    catalog.models.find((entry) => entry.id.toLowerCase() === normalizedId) ??
    catalog.models.find(
      (entry) => (lab ? entry.lab === catalogLabSlug(lab) : true) && entry.slug === leaf,
    ) ??
    catalog.models.find((entry) => entry.slug === leaf)
  )
}

export function findModelCatalogLab(catalog, lab) {
  const id = catalogLabSlug(lab)
  return catalog.labs.find((entry) => entry.id === id)
}

export function buildModelCatalog(payload, pricingPayload, labPayload) {
  const { costs, costByProvider } = readCatalogCosts(pricingPayload)
  const labDescriptions = readCatalogLabDescriptions(payload, pricingPayload, labPayload)
  const labMeta = readCatalogLabMeta(labPayload)

  const models = readCatalogModels(payload)
    .flatMap(readModelCatalogEntry)
    .map((model) => {
      const key = catalogIdKey(model.id)
      return {
        ...model,
        cost:
          costs.get(key) ??
          costs.get(`${model.lab}/${model.slug}`) ??
          costs.get(model.slug) ??
          model.cost,
        costByProvider:
          costByProvider.get(key) ?? costByProvider.get(`${model.lab}/${model.slug}`),
      }
    })
    .sort(
      (a, b) =>
        a.lab.localeCompare(b.lab) || displayDateTime(b.releaseDate) - displayDateTime(a.releaseDate),
    )

  const labs = Object.values(
    models.reduce((acc, model) => {
      acc[model.lab] = {
        id: model.lab,
        name: formatCatalogLabName(model.lab),
        description: acc[model.lab]?.description ?? labDescriptions.get(model.lab),
        logo: acc[model.lab]?.logo ?? labMeta.get(model.lab)?.logo,
        providerCount: acc[model.lab]?.providerCount ?? labMeta.get(model.lab)?.providerCount,
        modelCount: acc[model.lab]?.modelCount ?? labMeta.get(model.lab)?.modelCount,
        models: [...(acc[model.lab]?.models ?? []), model],
      }
      return acc
    }, {}),
  ).sort((a, b) => a.name.localeCompare(b.name))

  return { models, labs }
}

function readCatalogModels(payload) {
  if (Array.isArray(payload)) return payload
  if (!isRecord(payload)) return []
  if (Array.isArray(payload.models)) return payload.models
  if (isRecord(payload.models)) return Object.values(payload.models)
  return Object.values(payload)
}

function readModelCatalogEntry(value) {
  if (!isRecord(value)) return []
  const id = stringValue(value.id)
  const name = stringValue(value.name)
  const lab = id?.split("/")[0]
  const slug = id?.split("/").slice(1).join("/")
  if (!id || !name || !lab || !slug) return []
  return [
    {
      id,
      lab: catalogSlug(lab),
      slug: catalogSlug(slug),
      name,
      description: stringValue(value.description),
      family: stringValue(value.family),
      knowledge: stringValue(value.knowledge),
      releaseDate: stringValue(value.release_date),
      lastUpdated: stringValue(value.last_updated),
      limit: readCatalogLimit(value.limit),
      modalities: readCatalogModalities(value.modalities),
      openWeights: booleanValue(value.open_weights),
      reasoning: booleanValue(value.reasoning),
      toolCall: booleanValue(value.tool_call),
      attachment: booleanValue(value.attachment),
      temperature: booleanValue(value.temperature),
      cost: readCatalogCost(value.cost),
      weights: readCatalogWeights(value.weights),
      benchmarks: readCatalogBenchmarks(value.benchmarks),
    },
  ]
}

function readCatalogLabDescriptions(...payloads) {
  const descriptions = new Map()
  const add = (value, fallbackId) => {
    if (!isRecord(value)) return
    const description = stringValue(value.description)
    if (!description) return
    const id = stringValue(value.id) ?? fallbackId
    const name = stringValue(value.name)
    const title = stringValue(value.title)
    ;[id, name, title].forEach((key) => {
      if (!key) return
      descriptions.set(catalogLabSlug(key), description)
    })
  }
  const addCollection = (value) => {
    if (Array.isArray(value)) {
      value.forEach((item) => add(item))
      return
    }
    if (!isRecord(value)) return
    Object.entries(value).forEach(([key, item]) => add(item, key))
  }

  payloads.forEach((payload) => {
    if (Array.isArray(payload)) {
      payload.forEach((item) => add(item))
      return
    }
    if (!isRecord(payload)) return
    addCollection(payload.labs)
    addCollection(payload.providers)
    Object.entries(payload).forEach(([key, value]) => add(value, key))
  })

  return descriptions
}

function readCatalogLabMeta(labPayload) {
  const meta = new Map()
  if (!Array.isArray(labPayload)) return meta
  for (const item of labPayload) {
    if (!isRecord(item)) continue
    const id = stringValue(item.id)
    if (!id) continue
    meta.set(catalogLabSlug(id), {
      logo: stringValue(item.logo),
      providerCount: numberValue(item.providerCount),
      modelCount: numberValue(item.modelCount),
    })
  }
  return meta
}

export function readLabSearchIndex(html) {
  const match = /<script[^>]*id=["']search-index["'][^>]*>([\s\S]*?)<\/script>/.exec(html ?? "")
  if (!match) return undefined
  const parsed = JSON.parse(match[1])
  if (!Array.isArray(parsed)) return undefined
  return parsed.filter((item) => isRecord(item) && item.type === "lab")
}

function readCatalogCosts(payload) {
  const costs = new Map()
  /** @type {Map<string, Record<string, ModelCatalogCost>>} */
  const costByProvider = new Map()

  const trackByProvider = (key, providerId, cost) => {
    if (!providerId) return
    const existing = costByProvider.get(key) ?? {}
    // Faithful to upstream overwrite semantics: last provider wins per (model, provider) key.
    existing[providerId] = cost
    costByProvider.set(key, existing)
  }

  const add = (model, provider) => {
    if (!isRecord(model)) return
    const id = stringValue(model.id)
    const cost = readCatalogCost(model.cost)
    if (!id || !cost) return
    const key = catalogIdKey(id)
    costs.set(key, cost)
    costs.set(catalogSlug(id), cost)
    const providerSlug = provider ? catalogSlug(provider) : undefined
    if (provider && !id.includes("/")) {
      const composite = `${providerSlug}/${catalogSlug(id)}`
      costs.set(composite, cost)
      trackByProvider(composite, providerSlug, cost)
    } else {
      trackByProvider(key, providerSlug, cost)
    }
  }

  if (Array.isArray(payload)) {
    payload.forEach((model) => add(model))
    return { costs, costByProvider }
  }
  if (!isRecord(payload)) return { costs, costByProvider }

  Object.entries(payload).forEach(([key, value]) => {
    if (!isRecord(value)) return
    if (isRecord(value.models)) {
      const providerId = stringValue(value.id) ?? key
      Object.values(value.models).forEach((model) => add(model, providerId))
      return
    }
    add(value)
  })
  return { costs, costByProvider }
}

function readCatalogCost(value) {
  if (!isRecord(value)) return undefined
  const input = numberValue(value.input)
  const output = numberValue(value.output)
  if (input === undefined || output === undefined) return undefined
  return {
    input,
    output,
    cacheRead: numberValue(value.cache_read),
    cacheWrite: numberValue(value.cache_write),
  }
}

function readCatalogLimit(value) {
  if (!isRecord(value)) return undefined
  return {
    context: numberValue(value.context),
    output: numberValue(value.output),
  }
}

function readCatalogModalities(value) {
  if (!isRecord(value)) return { input: [], output: [] }
  return {
    input: stringArrayValue(value.input),
    output: stringArrayValue(value.output),
  }
}

function readCatalogWeights(value) {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    const label = stringValue(item.label)
    const url = stringValue(item.url)
    return label && url ? [{ label, url }] : []
  })
}

function readCatalogBenchmarks(value) {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    const name = stringValue(item.name)
    const score = numberValue(item.score)
    return name && score !== undefined
      ? [
          {
            name,
            score,
            metric: stringValue(item.metric),
            harness: stringValue(item.harness),
            variant: stringValue(item.variant),
            dataset: stringValue(item.dataset),
            version: stringValue(item.version),
            source: stringValue(item.source),
          },
        ]
      : []
  })
}

function displayDateTime(value) {
  return value ? new Date(value).getTime() || 0 : 0
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stringValue(value) {
  return typeof value === "string" && value.trim() ? value : undefined
}

function numberValue(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function booleanValue(value) {
  return value === true
}

function stringArrayValue(value) {
  return Array.isArray(value)
    ? value.filter((item) => typeof item === "string" && item.trim() !== "")
    : []
}

/**
 * Normalize the providers section of api.json / catalog.json into a flat list.
 * @param {unknown} payload
 * @returns {ModelCatalogProvider[]}
 */
export function readProviders(payload) {
  if (!isRecord(payload)) return []
  const source = isRecord(payload.providers) ? payload.providers : payload
  if (!isRecord(source)) return []
  return Object.entries(source)
    .map(([key, value]) => {
      if (!isRecord(value)) return null
      const id = stringValue(value.id) ?? key
      const models = isRecord(value.models) ? Object.keys(value.models) : []
      return {
        id,
        name: stringValue(value.name) ?? id,
        api: stringValue(value.api),
        doc: stringValue(value.doc),
        npm: stringValue(value.npm),
        env: stringArrayValue(value.env),
        models,
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name))
}
