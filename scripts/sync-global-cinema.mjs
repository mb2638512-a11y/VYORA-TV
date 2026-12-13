import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const ENDPOINT = 'https://query-next.wikidata.org/sparql'
const PAGE_SIZE = Math.min(500, Math.max(100, Number.parseInt(process.env.WIKIDATA_CINEMA_PAGE_SIZE || '250', 10)))
const MAX_PAGES = Math.min(40, Math.max(1, Number.parseInt(process.env.WIKIDATA_CINEMA_MAX_PAGES || '20', 10)))
const REQUEST_DELAY_MS = Math.max(1000, Number.parseInt(process.env.WIKIDATA_CINEMA_DELAY_MS || '1500', 10))
const MIRRORS = [
  'server/data/vod/global-cinema.json',
  'web/public/data/vod/global-cinema.json',
  'web/dist/data/vod/global-cinema.json',
  'android/app/assets/data/vod/global-cinema.json',
]
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function buildQuery(kind, offset) {
  const classId = kind === 'movie' ? 'Q11424' : 'Q5398426'
  const datePattern = kind === 'movie'
    ? '?item wdt:P577 ?releaseDate.'
    : 'OPTIONAL { ?item wdt:P580 ?startDate. } OPTIONAL { ?item wdt:P571 ?inceptionDate. } BIND(COALESCE(?startDate, ?inceptionDate) AS ?releaseDate) FILTER(BOUND(?releaseDate))'
  return [
    'SELECT ?item ?itemLabel ?itemDescription ?releaseDate ?image ?imdbId',
    '(GROUP_CONCAT(DISTINCT ?countryName; separator="|") AS ?countries)',
    '(GROUP_CONCAT(DISTINCT ?languageName; separator="|") AS ?languages)',
    '(GROUP_CONCAT(DISTINCT ?genreName; separator="|") AS ?genres) WHERE {',
    `  ?item wdt:P31/wdt:P279* wd:${classId}.`,
    `  ${datePattern}`,
    '  FILTER(?releaseDate >= "2025-01-01T00:00:00Z"^^xsd:dateTime)',
    '  OPTIONAL { ?item wdt:P18 ?image. }',
    '  OPTIONAL { ?item wdt:P345 ?imdbId. }',
    '  OPTIONAL { ?item wdt:P495 ?country. ?country rdfs:label ?countryName. FILTER(lang(?countryName)="en") }',
    '  OPTIONAL { ?item wdt:P364 ?language. ?language rdfs:label ?languageName. FILTER(lang(?languageName)="en") }',
    '  OPTIONAL { ?item wdt:P136 ?genre. ?genre rdfs:label ?genreName. FILTER(lang(?genreName)="en") }',
    '  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }',
    '}',
    'GROUP BY ?item ?itemLabel ?itemDescription ?releaseDate ?image ?imdbId',
    'ORDER BY DESC(?releaseDate) STR(?item)',
    'LIMIT ' + PAGE_SIZE,
    'OFFSET ' + offset,
  ].join('\\n')
}

async function fetchPage(kind, offset) {
  const url = new URL(ENDPOINT)
  url.searchParams.set('query', buildQuery(kind, offset))
  url.searchParams.set('timeout', '45s')
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(url, {
      headers: {
        accept: 'application/sparql-results+json',
        'user-agent': 'VYORA-TV global cinema metadata sync (https://github.com/mb2638512-a11y/VYORA-TV)',
      },
      signal: AbortSignal.timeout(55000),
    })
    if (response.status === 429 || response.status >= 500) {
      const retry = Number(response.headers.get('retry-after') || 3)
      await sleep(Math.max(3000, retry * 1000) * (attempt + 1))
      continue
    }
    if (!response.ok) throw new Error(`Wikidata ${kind} HTTP ${response.status}`)
    const payload = await response.json()
    const rows = payload?.results?.bindings
    if (!Array.isArray(rows)) throw new Error(`Wikidata ${kind} returned an unexpected response shape`)
    return rows
  }
  throw new Error(`Wikidata ${kind} retries exhausted at offset ${offset}`)
}

function value(row, key) {
  return row[key]?.value || null
}
function split(row, key) {
  return (value(row, key) || '').split('|').map(x => x.trim()).filter(Boolean)
}
function industryCategories(countries, languages, kind) {
  const country = countries.join(' ').toLowerCase()
  const language = languages.join(' ').toLowerCase()
  const categories = []
  const add = (v) => { if (!categories.includes(v)) categories.push(v) }
  if (country.includes('united states') || country.includes('usa')) add(kind === 'series' ? 'Hollywood Series' : 'Hollywood')
  if (country.includes('india')) {
    if (language.includes('hindi')) add(kind === 'series' ? 'Bollywood Series' : 'Bollywood')
    if (language.includes('telugu')) add(kind === 'series' ? 'Tollywood Series' : 'Tollywood')
    if (language.includes('tamil')) add(kind === 'series' ? 'Kollywood Series' : 'Kollywood')
    if (language.includes('malayalam')) add(kind === 'series' ? 'Mollywood Series' : 'Mollywood')
    if (language.includes('kannada')) add(kind === 'series' ? 'Sandalwood Series' : 'Sandalwood')
    if (language.includes('bengali')) add(kind === 'series' ? 'Bengali Series' : 'Bengali Cinema')
    if (language.includes('marathi')) add(kind === 'series' ? 'Marathi Series' : 'Marathi Cinema')
    add(kind === 'series' ? 'Indian Series' : 'Indian Cinema')
  }
  if (country.includes('south korea') || country.includes('republic of korea')) add(kind === 'series' ? 'Korean Dramas' : 'Korean Cinema')
  if (country.includes('china')) add(kind === 'series' ? 'Chinese Dramas' : 'Chinese Cinema')
  if (country.includes('japan')) add(kind === 'series' ? 'Japanese Series' : 'Japanese Cinema')
  if (country.includes('pakistan')) add(kind === 'series' ? 'Pakistani Series' : 'Pakistani Cinema')
  if (country.includes('bangladesh')) add(kind === 'series' ? 'Bangladeshi Series' : 'Dhallywood')
  if (country.includes('turkey') || country.includes('türkiye')) add(kind === 'series' ? 'Turkish Dramas' : 'Turkish Cinema')
  if (country.includes('nigeria')) add(kind === 'series' ? 'Nollywood Series' : 'Nollywood')
  if (country.includes('united kingdom')) add(kind === 'series' ? 'British Series' : 'British Cinema')
  if (country.includes('france')) add(kind === 'series' ? 'French Series' : 'French Cinema')
  if (country.includes('spain') || country.includes('mexico') || country.includes('argentina')) add(kind === 'series' ? 'Spanish-language Series' : 'Latin & Spanish Cinema')
  add(kind === 'series' ? 'International Series' : 'World Cinema')
  return categories
}

function normalize(row, kind) {
  const uri = value(row, 'item')
  const qid = uri?.match(/\\/(Q\\d+)$/)?.[1]
  const title = value(row, 'itemLabel')
  if (!qid || !title || /^Q\\d+$/.test(title)) return null
  const releaseDate = value(row, 'releaseDate')
  const countries = split(row, 'countries')
  const languages = split(row, 'languages')
  const genres = split(row, 'genres')
  const image = value(row, 'image')
  const poster = image
    ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(image.split('/').pop().replace(/ /g, '_')) + '?width=500'
    : null
  return {
    id: 'wikidata-' + qid,
    source: 'wikidata',
    sourceId: qid,
    title,
    description: value(row, 'itemDescription'),
    contentType: kind === 'movie' ? 'movie' : 'series',
    industryCategories: industryCategories(countries, languages, kind),
    releaseDate: releaseDate ? releaseDate.slice(0, 10) : null,
    releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    countries,
    languages,
    genres,
    imdbId: value(row, 'imdbId'),
    poster,
    metadataUrl: uri,
    playback: { available: false, message: 'Metadata only; playback requires a separately verified and licensed provider.' },
  }
}

async function syncKind(kind, previous) {
  const existing = Array.isArray(previous?.[kind]) ? previous[kind] : []
  const byId = new Map(existing.map(item => [item.id, item]))
  let fetched = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    if (page) await sleep(REQUEST_DELAY_MS)
    const rows = await fetchPage(kind, page * PAGE_SIZE)
    fetched += rows.length
    for (const row of rows) {
      const item = normalize(row, kind)
      if (item) byId.set(item.id, { ...byId.get(item.id), ...item })
    }
    console.log(`[${kind}] page ${page + 1}: ${rows.length} rows`)
    if (rows.length < PAGE_SIZE) break
  }
  if (!fetched && !existing.length) throw new Error(`Wikidata returned no ${kind} records; refusing to create an empty catalogue`)
  const items = [...byId.values()].sort((a, b) =>
    (b.releaseDate || '').localeCompare(a.releaseDate || '') || a.title.localeCompare(b.title)
  )
  if (existing.length && items.length < Math.max(50, Math.floor(existing.length * 0.8))) {
    throw new Error(`${kind} catalogue unexpectedly shrank; refusing to overwrite`)
  }
  return { fetched, items }
}

async function main() {
  const file = path.join(ROOT, MIRRORS[0])
  const existing = await fs.readFile(file, 'utf8').then(JSON.parse).catch(() => ({}))
  const movies = await syncKind('movie', existing)
  const series = await syncKind('series', existing)
  const payload = {
    source: 'Wikidata Query Service',
    license: 'Wikidata structured data is CC0; Wikimedia Commons image files retain their own licenses.',
    generatedAt: new Date().toISOString(),
    coverage: 'Worldwide films and television series with a recorded release/start date from 2025 onward; results are paginated and refreshed on each scheduled run.',
    policy: 'Metadata only. No unauthorized playback URLs are created.',
    totals: { movies: movies.items.length, series: series.items.length },
    fetchedThisRun: { movies: movies.fetched, series: series.fetched },
    movies: movies.items,
    series: series.items,
  }
  const json = JSON.stringify(payload, null, 2) + '\\n'
  for (const relative of MIRRORS) {
    const target = path.join(ROOT, relative)
    await fs.mkdir(path.dirname(target), { recursive: true })
    const temp = target + '.tmp'
    await fs.writeFile(temp, json, 'utf8')
    await fs.rename(temp, target)
  }
  console.log(`Global cinema sync complete: ${movies.items.length} movies, ${series.items.length} series; ${MIRRORS.length} mirrors.`)
}

main().catch(error => {
  console.error('[global-cinema-sync] Failed:', error.message)
  process.exitCode = 1
})
