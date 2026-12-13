import fs from 'node:fs/promises'
import path from 'node:path'

const ROOT = process.cwd()
const BASE = 'https://api.tvmaze.com'
const MAX_PAGES = Math.min(100, Math.max(1, Number.parseInt(process.env.TVMAZE_MAX_PAGES || '40', 10)))
const MAX_UPDATES = Math.min(200, Math.max(1, Number.parseInt(process.env.TVMAZE_MAX_UPDATES || '120', 10)))
const START_OVERRIDE = process.env.TVMAZE_START_PAGE
const DELAY_MS = Math.max(600, Number.parseInt(process.env.TVMAZE_DELAY_MS || '650', 10))
const SEARCH_TERMS = [
  'The Simpsons', 'SpongeBob SquarePants', 'Adventure Time', 'Rick and Morty',
  'Avatar: The Last Airbender', 'Gravity Falls', 'Steven Universe',
  'The Amazing World of Gumball', 'Regular Show', 'Teen Titans',
  'Teen Titans Go', 'Scooby-Doo', 'Looney Tunes', 'Tom and Jerry',
  'The Powerpuff Girls', "Dexter's Laboratory", 'Ed Edd n Eddy',
  'Courage the Cowardly Dog', 'Phineas and Ferb', 'Kim Possible',
  'DuckTales', 'The Owl House', 'Amphibia', 'Bluey', 'Peppa Pig',
  'Miraculous', 'Winx Club', 'Ben 10', 'Samurai Jack', 'Futurama',
  'Family Guy', 'South Park', 'King of the Hill', 'BoJack Horseman',
  // Verified 2025–2026 animation additions; search seeds complement the full index scan.
  'Win or Lose', 'Your Friendly Neighborhood Spider-Man', 'Common Side Effects',
  'The Wonderfully Weird World of Gumball', 'Iyanu: Child of Wonder', 'Eyes of Wakanda',
  'Haunted Hotel', 'The Bad Guys: The Series', 'To Be Hero X', 'Sakamoto Days',
  'Medalist', 'Zenshu', 'StuGo', 'Mermicorno: Starfall', 'Totally Spies!',
  'The Ramparts of Ice', 'Daemons of the Shadow Realm', 'Akane-banashi',
  'Rooster Fighter', 'Sentenced to Be a Hero', 'The Darwin Incident',
]
const INTERNATIONAL_SEARCH_TERMS = [
  'Crash Landing on You', 'Squid Game', 'The Glory', 'Extraordinary Attorney Woo',
  'Queen of Tears', 'Goblin', 'Descendants of the Sun', 'Itaewon Class',
  'Boys Over Flowers', 'My Love from the Star', 'Reply 1988', 'Moving',
  'Dirilis Ertugrul', 'Kurulus Osman', 'Magnificent Century', 'Love Is in the Air',
  'The Protector', 'The Gift', 'Black Money Love', 'Fatmagul',
  'Humsafar', 'Zindagi Gulzar Hai', 'Parizaad', 'Suno Chanda',
  'Mere Paas Tum Ho', 'Tere Bin', 'Kabhi Main Kabhi Tum',
  'Anupamaa', 'Yeh Rishta Kya Kehlata Hai', 'Taarak Mehta Ka Ooltah Chashmah',
  'Sacred Games', 'Panchayat', 'Mirzapur', 'Delhi Crime',
  'The Untamed', 'Nirvana in Fire', 'Reset', 'Hidden Love',
  'Three-Body', 'Story of Yanxi Palace', 'Love Between Fairy and Devil',
  'Planet Earth', 'Blue Planet', 'Cosmos', 'Our Planet', 'The World at War',
  'Making a Murderer', 'The Last Dance', 'Wild China', 'Life',
  'Hospital Playlist', 'My Mister', 'Signal', 'Mr. Sunshine', 'Vincenzo',
  'Alchemy of Souls', 'Business Proposal', 'All of Us Are Dead', 'Lovely Runner',
  'Sen Cal Kapimi', 'Yargi', 'Kizilcik Serbeti', 'The Tailor',
  'First Love', 'Hana Yori Dango', 'Alice in Borderland', 'Midnight Diner',
  'F4 Thailand', 'Bad Buddy', '2gether', 'The Gifted',
  'Al Hayba', 'The Exchange', 'Finding Ola',
  // Recent international dramas and animation, including 2025–2026 premieres.
  'When Life Gives You Tangerines', 'The Trauma Code: Heroes on Call',
  'Weak Hero Class 2', 'Study Group', 'Dear X', 'Spirit Fingers', 'Plaza Wars',
  'S Line', 'The Remarried Empress', 'Nano List', 'Terror Man',
  'The Judge Returns', 'Spring Fever', 'Typhoon Family', 'Bon Appetit Your Majesty',
  'Good Boy', 'Our Unwritten Seoul', 'The First Frost', 'The Prisoner of Beauty',
  'Love’s Ambition', 'Eşref Rüya', 'Uzak Şehir', 'Kral Kaybederse',
  'Güller ve Günahlar', 'Aik Aur Pakeezah', 'Sher', 'Case No. 9',
  'The Blue Planet II', 'Frozen Planet', 'Planet Earth III', 'The Vietnam War',
  'The Jinx', 'Chef’s Table', 'The Keepers', 'The Staircase',
  'The Rescue', 'The Act of Killing', 'Formula 1 Drive to Survive', 'The Last Czars',
]
const DOCUMENTARY_TITLE_HINTS = [
  'planet earth', 'planet earth ii', 'planet earth iii', 'the blue planet',
  'blue planet ii', 'blue planet iii', 'our planet', 'our planet ii',
  'cosmos', 'cosmos: a spacetime odyssey', 'cosmos: possible worlds',
  'making a murderer', 'the last dance', 'the world at war', 'wild china',
  'wild china with ray mears', 'the vietnam war', 'the civil war',
  'the universe', 'frozen planet', 'human planet', 'life on earth',
  'the hunt', 'a perfect planet', 'seven worlds one planet', 'dynasties',
  'africa', 'asia', 'north america', 'explained', 'inside the world’s toughest prisons',
  'formula 1: drive to survive', 'the story of china', 'the story of india',
]
const CATALOGUE = 'server/data/vod/cartoons.json'
const INTERNATIONAL_CATALOGUE = 'server/data/vod/international-tv.json'
const STATE = 'server/data/vod/tvmaze-state.json'
const MIRRORS = [
  CATALOGUE,
  'web/public/data/vod/cartoons.json',
  'web/dist/data/vod/cartoons.json',
  'android/app/assets/data/vod/cartoons.json',
]
const INTERNATIONAL_MIRRORS = [
  INTERNATIONAL_CATALOGUE,
  'web/public/data/vod/international-tv.json',
  'web/dist/data/vod/international-tv.json',
  'android/app/assets/data/vod/international-tv.json',
]
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const headers = {
  accept: 'application/json',
  'user-agent': 'VYORA-TV metadata sync (https://github.com/mb2638512-a11y/VYORA-TV)',
}

async function readJSON(file, fallback) {
  try { return JSON.parse(await fs.readFile(path.join(ROOT, file), 'utf8')) }
  catch { return fallback }
}

async function requestJSON(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) })
    if (response.status === 404) return null
    if (response.status === 429 || response.status >= 500) {
      const retry = Number(response.headers.get('retry-after') || 3)
      await sleep(Math.max(3000, retry * 1000) * (attempt + 1))
      continue
    }
    if (!response.ok) throw new Error(`TVMaze HTTP ${response.status}: ${url}`)
    return response.json()
  }
  throw new Error(`TVMaze retries exhausted: ${url}`)
}

function normalize(show) {
  const genres = Array.isArray(show.genres) ? show.genres : []
  const animationType = String(show.type || '').toLowerCase() === 'animation'
  const animationGenre = genres.some(g => String(g).toLowerCase() === 'animation')
  if (!animationType && !animationGenre) return null
  if (String(show.language || '').toLowerCase() === 'japanese' ||
      String(show.network?.country?.code || show.webChannel?.country?.code || '').toUpperCase() === 'JP') return null
  if (!show.name) return null
  return {
    id: `tvmaze-${show.id}`,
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
    metadataUrl: show.url || `https://www.tvmaze.com/shows/${show.id}`,
    playback: { available: false, message: 'Metadata only; connect a licensed playback source.' },
    updatedAt: show.updated ? new Date(show.updated * 1000).toISOString() : null,
  }
}


function normalizeInternational(show) {
  const genres = Array.isArray(show.genres) ? show.genres : []
  if (String(show.type || '').toLowerCase() === 'animation' ||
      genres.some(g => String(g).toLowerCase() === 'animation')) return null
  if (!show.name) return null
  const language = String(show.language || '').trim()
  const languageLower = language.toLowerCase()
  const countryCode = String(show.network?.country?.code || show.webChannel?.country?.code || '').toUpperCase()
  const countryName = show.network?.country?.name || show.webChannel?.country?.name || null
  let contentType = 'international-series'
  const titleKey = String(show.name || '').toLowerCase().trim()
  const documentaryHint = DOCUMENTARY_TITLE_HINTS.some(hint => titleKey === hint || titleKey.startsWith(`${hint}:`))
  const documentaryGenre = genres.some(g => ['documentary', 'nature'].includes(String(g).toLowerCase()))
  if (String(show.type || '').toLowerCase() === 'documentary' || documentaryGenre || documentaryHint) contentType = 'documentary-series'
  else if (countryCode === 'KR' || languageLower === 'korean') contentType = 'k-drama'
  else if (countryCode === 'TR' || languageLower === 'turkish') contentType = 'turkish-drama'
  else if (countryCode === 'PK' || languageLower === 'urdu') contentType = 'pakistani-drama'
  else if (countryCode === 'IN' || ['hindi','tamil','telugu','bengali','marathi','malayalam','kannada','punjabi'].includes(languageLower)) contentType = 'south-asian-series'
  else if (['CN','TW','HK'].includes(countryCode) || ['mandarin','chinese','cantonese'].includes(languageLower)) contentType = 'chinese-drama'
  else if (countryCode === 'JP' || languageLower === 'japanese') contentType = 'japanese-drama'
  else if (countryCode === 'TH' || languageLower === 'thai') contentType = 'thai-drama'
  else if (['ES','MX','AR','CO','CL','PE'].includes(countryCode) || languageLower === 'spanish') contentType = 'spanish-series'
  else if (['SA','AE','EG','MA','QA','KW','JO','LB','IQ','SY','DZ','TN'].includes(countryCode) || languageLower === 'arabic') contentType = 'arabic-series'
  return {
    id: `tvmaze-${show.id}`,
    source: 'tvmaze',
    sourceId: show.id,
    title: show.name,
    description: String(show.summary || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
    contentType,
    format: show.type || 'TV',
    status: show.status || 'UNKNOWN',
    premiered: show.premiered || null,
    ended: show.ended || null,
    releaseYear: show.premiered ? Number(show.premiered.slice(0, 4)) : null,
    genres,
    language: language || null,
    country: countryName,
    countryCode: countryCode || null,
    runtime: show.averageRuntime || show.runtime || null,
    averageScore: show.rating?.average || null,
    poster: show.image?.original || show.image?.medium || null,
    network: show.network?.name || show.webChannel?.name || null,
    metadataUrl: show.url || `https://www.tvmaze.com/shows/${show.id}`,
    playback: { available: false, message: 'Metadata only; connect a licensed playback source.' },
    updatedAt: show.updated ? new Date(show.updated * 1000).toISOString() : null,
  }
}

async function main() {
  const existing = await readJSON(CATALOGUE, { items: [] })
  const internationalExisting = await readJSON(INTERNATIONAL_CATALOGUE, { items: [] })
  const state = await readJSON(STATE, { nextPage: 0, maxShowId: 0, scanComplete: false, pendingUpdateIds: [] })
  const byId = new Map((existing.items || []).map(item => [item.id, item]))
  const internationalById = new Map((internationalExisting.items || []).map(item => [item.id, item]))
  const startPage = START_OVERRIDE === undefined ? (state.nextPage || 0) : Math.max(0, Number.parseInt(START_OVERRIDE, 10) || 0)
  let pagesFetched = 0
  let nextPage = startPage
  let scanComplete = !!state.scanComplete
  let maxShowId = Number(state.maxShowId || 0)
  let pendingUpdateIds = Array.isArray(state.pendingUpdateIds) ? state.pendingUpdateIds.map(Number).filter(Number.isFinite) : []
  let updatesFetched = 0
  let searchesFetched = 0
  let internationalSearchesFetched = 0

  // Search a curated set of widely known western animation titles so useful
  // catalogue entries appear before the full ID-ordered index scan reaches them.
  for (const term of SEARCH_TERMS) {
    if (searchesFetched) await sleep(DELAY_MS)
    const results = await requestJSON(`${BASE}/search/shows?q=${encodeURIComponent(term)}`) || []
    searchesFetched++
    for (const result of results) {
      const item = normalize(result.show)
      if (item) byId.set(item.id, item)
      const internationalItem = normalizeInternational(result.show)
      if (internationalItem) internationalById.set(internationalItem.id, internationalItem)
    }
  }
  for (const term of INTERNATIONAL_SEARCH_TERMS) {
    await sleep(DELAY_MS)
    const results = await requestJSON(`${BASE}/search/shows?q=${encodeURIComponent(term)}`) || []
    internationalSearchesFetched++
    for (const result of results) {
      const item = normalizeInternational(result.show)
      if (item) internationalById.set(item.id, item)
    }
  }

  if (!scanComplete) {
    for (let page = startPage; page < startPage + MAX_PAGES; page++) {
      if (pagesFetched) await sleep(DELAY_MS)
      const shows = await requestJSON(`${BASE}/shows?page=${page}`)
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
        const internationalItem = normalizeInternational(show)
        if (internationalItem) internationalById.set(internationalItem.id, internationalItem)
      }
    }
  } else {
    const updates = await requestJSON(`${BASE}/updates/shows?since=day`) || {}
    const freshIds = Object.keys(updates).map(Number).filter(Number.isFinite)
    pendingUpdateIds = [...new Set([...freshIds, ...pendingUpdateIds])]
    const batch = pendingUpdateIds.slice(0, MAX_UPDATES)
    pendingUpdateIds = pendingUpdateIds.slice(batch.length)
    for (const id of batch) {
      if (updatesFetched) await sleep(DELAY_MS)
      const show = await requestJSON(`${BASE}/shows/${id}`)
      if (!show) {
        byId.delete(`tvmaze-${id}`)
        internationalById.delete(`tvmaze-${id}`)
        continue
      }
      const item = normalize(show)
      if (item) byId.set(item.id, item)
      else byId.delete(`tvmaze-${id}`)
      const internationalItem = normalizeInternational(show)
      if (internationalItem) internationalById.set(internationalItem.id, internationalItem)
      else internationalById.delete(`tvmaze-${id}`)
      updatesFetched++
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
    updatesFetchedThisRun: updatesFetched,
    searchesFetchedThisRun: searchesFetched,
    pendingUpdates: pendingUpdateIds.length,
    nextPage,
    scanComplete,
    total: items.length,
    policy: 'Metadata only. No unauthorized playback URLs are created.',
    items,
  }
  const json = JSON.stringify(payload, null, 2) + '\n'
  if (items.length > 0 || !existing.items?.length) {
    for (const relative of MIRRORS) {
      const target = path.join(ROOT, relative)
      await fs.mkdir(path.dirname(target), { recursive: true })
      const temp = target + '.tmp'
      await fs.writeFile(temp, json, 'utf8')
      await fs.rename(temp, target)
    }
  } else {
    console.log('No matching animation records in this batch; existing catalogue preserved.')
  }

  const internationalItems = [...internationalById.values()].sort((a, b) =>
    (b.premiered || '').localeCompare(a.premiered || '') ||
    (b.updatedAt || '').localeCompare(a.updatedAt || '') ||
    a.title.localeCompare(b.title)
  )
  const internationalPayload = {
    source: 'TVmaze public API',
    license: 'CC BY-SA; attribution required. Link each title to TVmaze.',
    generatedAt: new Date().toISOString(),
    pagesFetchedThisRun: pagesFetched,
    updatesFetchedThisRun: updatesFetched,
    searchesFetchedThisRun: internationalSearchesFetched,
    pendingUpdates: pendingUpdateIds.length,
    nextPage,
    scanComplete,
    total: internationalItems.length,
    policy: 'Metadata only. No unauthorized playback URLs are created.',
    categories: Object.fromEntries([...new Set(internationalItems.map(item => item.contentType))].map(category => [category, internationalItems.filter(item => item.contentType === category).length])),
    items: internationalItems,
  }
  if (internationalItems.length > 0 || !internationalExisting.items?.length) {
    const internationalJSON = JSON.stringify(internationalPayload, null, 2) + '\n'
    for (const relative of INTERNATIONAL_MIRRORS) {
      const target = path.join(ROOT, relative)
      await fs.mkdir(path.dirname(target), { recursive: true })
      const temp = target + '.tmp'
      await fs.writeFile(temp, internationalJSON, 'utf8')
      await fs.rename(temp, target)
    }
  } else {
    console.log('No international TV records in this batch; existing catalogue preserved.')
  }

  const nextState = {
    nextPage, maxShowId, scanComplete, pendingUpdateIds,
    updatedAt: new Date().toISOString(),
  }
  const statePath = path.join(ROOT, STATE)
  await fs.mkdir(path.dirname(statePath), { recursive: true })
  await fs.writeFile(statePath, JSON.stringify(nextState, null, 2) + '\n', 'utf8')
  console.log(`TVMaze sync complete: ${items.length} animated series stored; ${pagesFetched} index pages and ${updatesFetched} show updates and ${searchesFetched} animation title searches and ${internationalSearchesFetched} international title searches processed; international catalogue ${internationalItems.length}; next page ${nextPage}; full index scan ${scanComplete ? 'complete' : 'in progress'}.`)
}
main().catch(error => {
  console.error('[tvmaze-sync] Failed:', error.message)
  process.exitCode = 1
})
