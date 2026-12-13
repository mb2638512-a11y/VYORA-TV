import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const ENDPOINT = 'https://query-next.wikidata.org/sparql'
const PAGE_SIZE = Math.min(500, Math.max(100, Number.parseInt(process.env.WIKIDATA_PAGE_SIZE || '250', 10)))
const MAX_PAGES = Math.min(20, Math.max(1, Number.parseInt(process.env.WIKIDATA_MAX_PAGES || '8', 10)))
const REQUEST_DELAY_MS = Math.max(1000, Number.parseInt(process.env.WIKIDATA_DELAY_MS || '1500', 10))
const MIRRORS = [
  'server/data/vod/cartoon-movies.json',
  'web/public/data/vod/cartoon-movies.json',
  'web/dist/data/vod/cartoon-movies.json',
  'android/app/assets/data/vod/cartoon-movies.json',
]
function buildQuery(offset) {
  return [
  'SELECT DISTINCT ?item ?itemLabel ?itemDescription ?originalTitle ?releaseDate ?image ?imdbId ?countryLabel WHERE {',
  '  { ?item wdt:P31 ?class. VALUES ?class { wd:Q202866 wd:Q29168811 } }',
  '  UNION { ?item wdt:P31 wd:Q11424; wdt:P136 wd:Q202866. }',
  '  OPTIONAL { ?item wdt:P1476 ?originalTitle. FILTER(lang(?originalTitle) = "en") }',
  '  OPTIONAL { ?item wdt:P577 ?releaseDate. }',
  '  OPTIONAL { ?item wdt:P18 ?image. }',
  '  OPTIONAL { ?item wdt:P345 ?imdbId. }',
  '  OPTIONAL { ?item wdt:P495 ?country. }',
  '  FILTER NOT EXISTS { ?item wdt:P495 wd:Q17. }',
  '  FILTER NOT EXISTS { ?item wdt:P136 wd:Q1107. }',
  '  FILTER NOT EXISTS { ?item wdt:P31 wd:Q20650540. }',
  '  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }',
  '}',
  'ORDER BY DESC(?releaseDate) STR(?item)',
  'LIMIT ' + PAGE_SIZE,
  'OFFSET ' + offset,
].join('\n')
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function fetchResults(offset) {
  const url = new URL(ENDPOINT)
  url.searchParams.set('query', buildQuery(offset))
  url.searchParams.set('timeout', '30s')
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(url, {
      headers: {
        accept: 'application/sparql-results+json',
        'user-agent': 'VYORA-TV metadata sync (https://github.com/mb2638512-a11y/VYORA-TV)',
      },
      signal: AbortSignal.timeout(40000),
    })
    if (response.status === 429 || response.status >= 500) {
      await sleep(Math.max(3000, Number(response.headers.get('retry-after') || 3) * 1000) * (attempt + 1))
      continue
    }
    if (!response.ok) throw new Error('Wikidata HTTP ' + response.status)
    const payload = await response.json()
    if (payload.results && payload.results.bindings) return payload.results.bindings
    throw new Error('Wikidata returned an unexpected SPARQL result shape.')
  }
  throw new Error('Wikidata retries exhausted.')
}

function field(row, key) {
  return row[key] && row[key].value ? row[key].value : null
}

async function main() {
  const existing = await fs.readFile(path.join(ROOT, MIRRORS[0]), 'utf8').then(JSON.parse).catch(() => ({ items: [] }))
  const byId = new Map((existing.items || []).map(item => [String(item.sourceId || item.id || '').replace(/^wikidata-/, ''), item]))
  let fetched = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    if (page) await sleep(REQUEST_DELAY_MS)
    const bindings = await fetchResults(page * PAGE_SIZE)
    fetched += bindings.length
    for (const row of bindings) {
      const uri = field(row, 'item')
      const qid = uri && uri.match(/\/(Q\d+)$/)?.[1]
      const label = field(row, 'itemLabel')
      const originalTitle = field(row, 'originalTitle')
      const title = label && !/^Q\d+$/.test(label) ? label : originalTitle
      if (!qid || !title) continue
      const releaseDate = field(row, 'releaseDate')
      const fileName = field(row, 'image')
      const poster = fileName
        ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(fileName.replace(/ /g, '_')) + '?width=500'
        : null
      byId.set(qid, {
        id: 'wikidata-' + qid,
        source: 'wikidata',
        sourceId: qid,
        title,
        description: field(row, 'itemDescription'),
        contentType: 'cartoon-movie',
        format: 'MOVIE',
        releaseDate: releaseDate ? releaseDate.slice(0, 10) : null,
        releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
        country: field(row, 'countryLabel'),
        imdbId: field(row, 'imdbId'),
        genres: ['Animation'],
        poster,
        metadataUrl: uri,
        playback: { available: false, message: 'Metadata only; connect a licensed playback source.' },
      })
    }
    if (bindings.length < PAGE_SIZE) break
  }
  const items = [...byId.values()].sort((a, b) =>
    (b.releaseDate || '').localeCompare(a.releaseDate || '') ||
    a.title.localeCompare(b.title)
  )
  if (!fetched) throw new Error('Wikidata returned no animated films; refusing to overwrite the catalogue.')
  if (existing.items?.length && items.length < Math.max(100, Math.floor(existing.items.length * 0.8))) {
    throw new Error(`Wikidata result unexpectedly shrank to ${items.length} records; refusing to overwrite the catalogue.`)
  }
  const payload = {
    source: 'Wikidata Query Service',
    license: 'Wikidata structured data is CC0; linked Wikimedia Commons images retain their own file licenses.',
    generatedAt: new Date().toISOString(),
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
  console.log('Wikidata sync complete: ' + fetched + ' fetched rows across up to ' + MAX_PAGES + ' pages; ' + items.length + ' unique animated film records, ' + MIRRORS.length + ' mirrors.')
}
main().catch(error => {
  console.error('[wikidata-animation-sync] Failed:', error.message)
  process.exitCode = 1
})
