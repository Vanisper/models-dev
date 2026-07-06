// Prints lab slugs (one per line) extracted from the embedded search-index in labs.html.
import { readFile } from "node:fs/promises"
import { readLabSearchIndex } from "./catalog.mjs"

const file = process.argv[2]
if (!file) {
  console.error("usage: node lib/lab-slugs.mjs <labs.html>")
  process.exit(2)
}
try {
  const html = await readFile(file, "utf8")
  const labs = readLabSearchIndex(html) ?? []
  for (const lab of labs) {
    if (lab && typeof lab.id === "string" && lab.id.trim()) console.log(lab.id)
  }
} catch (err) {
  console.error(`could not read ${file}: ${err.message}`)
  process.exit(1)
}
