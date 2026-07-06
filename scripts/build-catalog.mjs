#!/usr/bin/env node
// Reads the three raw sources and emits data/catalog.merged.json (the normalized catalog
// consumed by the Astro frontend). Faithful to models.dev's buildModelCatalog, plus the
// costByProvider enhancement.
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  buildModelCatalog,
  modelCatalogSourceUrl,
  modelCatalogPricingUrl,
  readLabSearchIndex,
  readProviders,
} from "./lib/catalog.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, "..")
const RAW = resolve(ROOT, "data/raw")
const OUT = resolve(ROOT, "data/catalog.merged.json")

const readJson = async (file) => {
  try {
    return JSON.parse(await readFile(file, "utf8"))
  } catch (err) {
    console.warn(`  warn: could not read ${file}: ${err.message}`)
    return undefined
  }
}

const main = async () => {
  console.log("==> loading raw sources")
  const catalog = await readJson(resolve(RAW, "catalog.json"))
  const pricing = await readJson(resolve(RAW, "api.json"))
  let labs = undefined
  try {
    const labsHtml = await readFile(resolve(RAW, "labs.html"), "utf8")
    labs = readLabSearchIndex(labsHtml)
  } catch (err) {
    console.warn(`  warn: could not read labs.html: ${err.message}`)
  }

  if (!catalog) {
    console.error("  fatal: catalog.json missing or invalid. Run `pnpm data:fetch` first.")
    process.exit(1)
  }

  console.log("==> building merged catalog")
  const result = buildModelCatalog(catalog, pricing, labs)

  // Light-weight build-time stats so we can eyeball correctness in CI logs.
  const withCost = result.models.filter((m) => m.cost).length
  const withByProvider = result.models.filter((m) => m.costByProvider).length
  const withBenchmarks = result.models.filter((m) => m.benchmarks.length > 0).length
  console.log(
    `  models: ${result.models.length} | labs: ${result.labs.length} | with cost: ${withCost} | with costByProvider: ${withByProvider} | with benchmarks: ${withBenchmarks}`,
  )

  await mkdir(dirname(OUT).replace("catalog.merged.json", ""), { recursive: true })
  await writeFile(OUT, JSON.stringify(result, null, 2), "utf8")
  console.log(`  wrote ${OUT.replace(ROOT + "/", "")} (${(Buffer.byteLength(JSON.stringify(result)) / 1024).toFixed(0)} KB)`)

  // Providers (normalized from api.json, falling back to catalog.json providers).
  console.log("==> building providers index")
  const providers = readProviders(pricing ?? catalog)
  const PROVIDERS_OUT = resolve(ROOT, "data/providers.json")
  await writeFile(PROVIDERS_OUT, JSON.stringify(providers, null, 2), "utf8")
  console.log(
    `  wrote ${PROVIDERS_OUT.replace(ROOT + "/", "")} — ${providers.length} providers`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
