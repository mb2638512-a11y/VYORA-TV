import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const BASE = 'https://api.tvmaze.com'
const MAX_PAGES = Math.min(100, Math.max(1, Number.parseInt(process.env.TVMAZE_MAX_PAGES || '40', 10)))
const START_OVERRIDE = process.env.TVMAZE_START_PAGE
const DELAY_MS = Math.max(600, Number.parseInt(process.env.TVMAZE_DELAY_MS || '650', 10))
const CATALOGUE = 'server/data/vod/cartoons.json'
const STATE = 'server/data/vod/tvmaze-state.json'
const MIRRORS = [
  CATALOGUE,
  'web/public/data/vod/cartoons.json',
  'web/dist/data/vod/cartoons.json',
  'android/app/assets/data/vod/cartoons.json',
]
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function readJSON(file, fallback) {
  try { return JSON.parse(await fs.readFile(path.join(ROOT, file), 'utf8')) }
  catch { return fallback }
}

async function fetchPage(page) {
  const url = \`\${BASE}/shows?page=\${page}\`
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'VYORA-TV metadata sync (https://github.com/mb2638512-a11y/VYORA-TV)' },
      signal: AbortSignal.timeout(30000),
    })
    if (response.status === 404) return null
    if (response.status === 429 || response.status >= 500) {
      await sleep(Math.max(3000, Number(response.headers.get('retry-after') || 3) * 1000) * (attempt + 1))
      continue
    }
    if (!response.ok) throw new Error(\`TVMaze HTTP \${response.status} at page \${page}\`)
    return response.json()
  }
  throw new Error(\`TVMaze retries exhausted at page \${page}\`)
}

function normalize(show) {
  const genres = Array.isArray(show.genres) ? show.genres : []
  if (!genres.some(g => String(g).toLowerCase() === 'animation')) return null
  if (String(show.language || '').toLowerCase() === 'japanese' ||
      String(show.network?.country?.code || show.webChannel?.country?.code || '').toUpperCase() === 'JP') return null
  if (!show.name) return null
  return {
    id: \`tvmaze-\${show.id}\`,
    source: 'tvmaze',
    sourceId: show.id,
    title: show.name,
    description: String(show.summary || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
    contentType: 'cartoon-series',
    format: show.type || 'TV',
    status: show.status || 'UNKNOWN',
    premiered: show.premiered || null,
    ended: show.ended || null,
    releaseYear: show.premiered ? Number(show.premiered.slice(0, 4)) : null,
    genres,
    language: show.language || null,
    runtime: show.averageRuntime || show.runtime || null,
    averageScore: show.rating?.average || null,
    popularity: 0,
    poster: show.image?.original || show.image?.medium || null,
    backdrop: null,
    network: show.network?.name || show.webChannel?.name || null,
    schedule: show.schedule || null,
    metadataUrl: show.url || \`https://www.tvmaze.com/shows/\${show.id}\`,
    playback: { available: false, message: 'Metadata only; connect a licensed playback source.' },
    updatedAt: show.updated ? new Date(show.updated * 1000).toISOString() : null,
  }
}

async function main() {
  const existing = await readJSON(CATALOGUE, { items: [] })
  const state = await readJSON(STATE, { nextPage: 0, maxShowId: 0, scanComplete: false })
  const byId = new Map((existing.items || []).map(item => [item.id, item]))
  const startPage = START_OVERRIDE === undefined ? (state.nextPage || 0) : Math.max(0, Number.parseInt(START_OVERRIDE, 10) || 0)
  let pagesFetched = 0
  let nextPage = startPage
  let scanComplete = !!state.scanComplete
  let maxShowId = Number(state.maxShowId || 0)

  if (!scanComplete) {
    for (let page = startPage; page < startPage + MAX_PAGES; page++) {
      if (pagesFetched) await sleep(DELAY_MS)
      const shows = await fetchPage(page)
      if (!shows || !shows.length) {
        scanComplete = true
        break
      }
      pagesFetched++
      nextPage = page + 1
      for (const show of shows) {
        maxShowId = Math.max(maxShowId, Number(show.id || 0))
        const item = normalize(show)
        if (item) byId.set(item.id, item)
      }
    }
  }

  const items = [...byId.values()].sort((a, b) =>
    (b.premiered || '').localeCompare(a.premiered || '') ||
    (b.updatedAt || '').localeCompare(a.updatedAt || '') ||
    a.title.localeCompare(b.title)
  )
  const payload = {
    source: 'TVmaze public API',
    license: 'CC BY-SA; attribution required. Link each title to TVmaze.',
    generatedAt: new Date().toISOString(),
    pagesFetchedThisRun: pagesFetched,
    nextPage,
    scanComplete,
    total: items.length,
    policy: 'Metadata only. No unauthorized playback URLs are created.',
    items,
  }
  const json = JSON.stringify(payload, null, 2) + '\n'
  for (const relative of MIRRORS) {
    const target = path.join(ROOT, relative)
    await fs.mkdir(path.dirname(target), { recursive: true })
    const temp = target + '.tmp'
    await fs.writeFile(temp, json, 'utf8')
    await fs.rename(temp, target)
  }
  const nextState = { nextPage, maxShowId, scanComplete, updatedAt: new Date().toISOString() }
  const statePath = path.join(ROOT, STATE)
  await fs.mkdir(path.dirname(statePath), { recursive: true })
  await fs.writeFile(statePath, JSON.stringify(nextState, null, 2) + '\n', 'utf8')
  console.log(\`TVMaze sync batch complete: \${items.length} animated series stored; \${pagesFetched} pages scanned this run; next page \${nextPage}; full index scan \${scanComplete ? 'complete' : 'in progress'}.\`)
}
main().catch(error => {
  console.error('[tvmaze-sync] Failed:', error.message)
  process.exitCode = 1
})
