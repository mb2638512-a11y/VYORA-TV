import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const ENDPOINT = 'https://graphql.anilist.co'
const PER_PAGE = 25
const MAX_PAGES = Math.min(20, Math.max(1, Number.parseInt(process.env.ANILIST_MAX_PAGES || '10', 10)))
const DELAY_MS = Math.max(2100, Number.parseInt(process.env.ANILIST_DELAY_MS || '2200', 10))
const MIRRORS = [
  'server/data/vod/anime.json',
  'web/public/data/vod/anime.json',
  'web/dist/data/vod/anime.json',
  'android/app/assets/data/vod/anime.json',
]
const QUERY = `
query ($page: Int, $perPage: Int, $sort: [MediaSort]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage }
    media(type: ANIME, sort: $sort, isAdult: false) {
      id idMal updatedAt
      title { romaji english native }
      description(asHtml: false)
      format status episodes seasonYear
      startDate { year month day }
      endDate { year month day }
      genres averageScore popularity
      coverImage { extraLarge large medium color }
      bannerImage siteUrl countryOfOrigin
      studios(isMain: true) { nodes { name } }
      nextAiringEpisode { episode airingAt timeUntilAiring }
    }
  }
}`
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const clean = value => typeof value === 'string' ? value.replace(/<[^>]*>/g, '').trim() : ''

async function fetchPage(page, sort) {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { page, perPage: PER_PAGE, sort } }),
    signal: AbortSignal.timeout(30000),
  })
  if (response.status === 429) {
    throw new Error(`AniList rate limit reached; Retry-After=${response.headers.get('retry-after') || 'unknown'}`)
  }
  if (!response.ok) throw new Error(`AniList HTTP ${response.status}`)
  const payload = await response.json()
  if (payload.errors?.length) throw new Error(payload.errors.map(e => e.message).join('; '))
  return payload.data.Page
}

function normalize(media) {
  const title = media.title?.english || media.title?.romaji || media.title?.native
  if (!title) return null
  const isMovie = media.format === 'MOVIE'
  return {
    id: `anilist-${media.id}`,
    source: 'anilist',
    sourceId: media.id,
    malId: media.idMal || null,
    title,
    titleRomaji: media.title?.romaji || null,
    titleNative: media.title?.native || null,
    description: clean(media.description).slice(0, 4000),
    contentType: isMovie ? 'anime-movie' : 'anime-series',
    format: media.format || 'UNKNOWN',
    status: media.status || 'UNKNOWN',
    episodes: media.episodes || null,
    seasonYear: media.seasonYear || media.startDate?.year || null,
    releaseDate: media.startDate?.year
      ? [media.startDate.year, media.startDate.month, media.startDate.day].filter(Boolean).map((part, index) => index === 0 ? String(part) : String(part).padStart(2, '0')).join('-')
      : null,
    endDate: media.endDate?.year
      ? [media.endDate.year, media.endDate.month, media.endDate.day].filter(Boolean).map((part, index) => index === 0 ? String(part) : String(part).padStart(2, '0')).join('-')
      : null,
    genres: Array.isArray(media.genres) ? media.genres : [],
    averageScore: media.averageScore || null,
    popularity: media.popularity || 0,
    poster: media.coverImage?.extraLarge || media.coverImage?.large || media.coverImage?.medium || null,
    posterColor: media.coverImage?.color || null,
    backdrop: media.bannerImage || null,
    country: media.countryOfOrigin || null,
    studios: media.studios?.nodes?.map(x => x.name).filter(Boolean) || [],
    nextEpisode: media.nextAiringEpisode ? {
      number: media.nextAiringEpisode.episode,
      airingAt: media.nextAiringEpisode.airingAt,
      secondsUntilAiring: media.nextAiringEpisode.timeUntilAiring,
    } : null,
    metadataUrl: media.siteUrl || `https://anilist.co/anime/${media.id}`,
    playback: { available: false, message: 'Metadata only; add a licensed playback source.' },
    updatedAt: media.updatedAt ? new Date(media.updatedAt * 1000).toISOString() : null,
  }
}

async function main() {
  const previous = await fs.readFile(path.join(ROOT, MIRRORS[0]), 'utf8').then(JSON.parse).catch(() => ({ items: [] }))
  const byId = new Map((previous.items || []).map(item => [item.id, item]))
  let pagesFetched = 0
  for (const sort of ['START_DATE_DESC', 'UPDATED_AT_DESC', 'POPULARITY_DESC']) {
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (pagesFetched) await sleep(DELAY_MS)
      const result = await fetchPage(page, sort)
      pagesFetched++
      for (const media of result.media || []) {
        const item = normalize(media)
        if (item) byId.set(item.id, item)
      }
      if (!result.pageInfo?.hasNextPage) break
    }
  }
  const dateRank = item => {
    if (!item.releaseDate && !item.seasonYear) return 0
    const [year, month = '0', day = '0'] = (item.releaseDate || String(item.seasonYear)).split('-')
    return Number(year) * 10000 + Number(month) * 100 + Number(day)
  }
  const items = [...byId.values()].sort((a, b) =>
    dateRank(b) - dateRank(a) ||
    (b.popularity || 0) - (a.popularity || 0) ||
    a.title.localeCompare(b.title)
  )
  if (!items.length) throw new Error('AniList returned no anime; refusing to overwrite catalogue.')
  const payload = {
    source: 'AniList GraphQL API',
    generatedAt: new Date().toISOString(),
    pagesFetched,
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
  console.log(`AniList sync complete: ${items.length} unique anime records, ${pagesFetched} API pages, ${MIRRORS.length} mirrors.`)
}
main().catch(error => {
  console.error('[anilist-sync] Failed:', error.message)
  process.exitCode = 1
})
