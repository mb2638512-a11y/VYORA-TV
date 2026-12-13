import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const CATALOGUES = [
  { name: 'anime', file: 'anime.json', title: item => item.title || item.titleRomaji },
  { name: 'cartoons', file: 'cartoons.json', title: item => item.title },
  { name: 'cartoon-movies', file: 'cartoon-movies.json', title: item => item.title },
  { name: 'international-tv', file: 'international-tv.json', title: item => item.title },
]
const MIRRORS = [
  'server/data/vod',
  'web/public/data/vod',
  'web/dist/data/vod',
  'android/app/assets/data/vod',
]

function fail(message) {
  throw new Error(`Metadata catalogue validation failed: ${message}`)
}

for (const catalogue of CATALOGUES) {
  const sourcePath = path.join(ROOT, MIRRORS[0], catalogue.file)
  const raw = await fs.readFile(sourcePath, 'utf8')
  let parsed
  try { parsed = JSON.parse(raw) } catch (error) {
    fail(`${catalogue.name}: invalid JSON (${error.message})`)
  }
  if (!Array.isArray(parsed.items)) fail(`${catalogue.name}: items must be an array`)
  if (Number(parsed.total) !== parsed.items.length) {
    fail(`${catalogue.name}: total=${parsed.total}, actual=${parsed.items.length}`)
  }
  const ids = new Set()
  for (const [index, item] of parsed.items.entries()) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) {
      fail(`${catalogue.name}: item ${index} has no id`)
    }
    if (ids.has(item.id)) fail(`${catalogue.name}: duplicate id ${item.id}`)
    ids.add(item.id)
    const title = catalogue.title(item)
    if (typeof title !== 'string' || !title.trim()) {
      fail(`${catalogue.name}: ${item.id} has no display title`)
    }
    if (item.playback && item.playback.available !== false) {
      fail(`${catalogue.name}: ${item.id} must not claim unverified playback`)
    }
  }
  for (const mirror of MIRRORS.slice(1)) {
    const mirrorPath = path.join(ROOT, mirror, catalogue.file)
    const mirrorRaw = await fs.readFile(mirrorPath, 'utf8')
    if (mirrorRaw !== raw) fail(`${mirror}/${catalogue.file} differs from ${MIRRORS[0]}/${catalogue.file}`)
  }
  console.log(`OK ${catalogue.name}: ${parsed.items.length} unique records; all four mirrors match.`)
}

console.log('All VYORA metadata catalogues validated.')
