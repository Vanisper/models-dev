# models-dev viewer

A local web viewer over the open [models.dev](https://models.dev) AI model catalog.
Fetches the upstream `catalog.json` / `api.json` / `/labs` sources, normalizes them
into a single merged catalog (faithful port of opencode's `model-catalog.ts`, plus a
`costByProvider` enhancement), and renders a static Astro site for browsing.

## Quick start

```bash
pnpm install              # installs web deps (run once)
pnpm data:update          # fetch the 3 sources + logos, then build merged catalog
pnpm dev                  # start the Astro dev server at http://localhost:4321
```

Build a static site for hosting:

```bash
pnpm build                # data:update + astro build → web/dist/
pnpm preview              # preview the built site
```

## Data pipeline

| script | does |
| --- | --- |
| `scripts/fetch-data.sh` | HTTP GET (with conditional `If-Modified-Since`) → `data/raw/{catalog.json,api.json,labs.html}` and 22 lab logos → `web/public/logos/labs/` |
| `scripts/build-catalog.mjs` | reads the raw sources, runs `buildModelCatalog` → `data/catalog.merged.json`, and `readProviders` → `data/providers.json` |
| `scripts/lib/catalog.mjs` | 1:1 port of `packages/stats/app/src/routes/model-catalog.ts` (`buildModelCatalog`, `catalogSlug`, `catalogLabSlug` aliases, `formatCatalogLabName`, …). The only addition is that `readCatalogCosts` also tracks per-provider pricing. |

### The `costByProvider` enhancement

Upstream keeps a single `cost` per model (last provider wins, matching models.dev).
We additionally attach `costByProvider: Record<providerId, Cost>` so the UI can show
price ranges and per-provider breakdowns. Verified: 151 / 235 models have pricing from
more than one provider.

## Pages

- **`/`** — overview stats, recently released, cheapest reasoning, largest context, labs.
- **`/models`** — searchable, multi-facet filter over all 235 models (Preact island).
- **`/models/[lab]/[slug]`** — detail page per model: pricing table across providers, benchmarks, capabilities, weights, siblings.
- **`/labs`** and **`/labs/[lab]`** — lab overview and per-lab model lists.
- **`/providers`** — 151 API providers with base URLs, SDK npm packages, auth env vars.
- **`/compare`** — pick any models, side-by-side specs/pricing/capabilities with best-value highlighting (`?ids=lab/slug,lab/slug` shareable URL).
- **`/charts`** — context-vs-price scatter + benchmark leaderboards (Chart.js).

## Requirements

- Node 18.17+ / 20+ (developed on 18.20.8; Astro 5). Astro 7 would require Node 22.
- pnpm 10+ (a `packageManager` field is pinned in the root `package.json`).
