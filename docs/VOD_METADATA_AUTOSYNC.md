# VYORA VOD metadata auto-sync

VYORA keeps discovery metadata separate from playback providers. A title appearing in these catalogues does not mean VYORA has a playable stream for it.

## Sources

### Anime — AniList
- Public GraphQL endpoint: https://graphql.anilist.co
- Documentation: https://docs.anilist.co/guide/graphql/
- Categories: `anime-movie`, `anime-series`
- Includes titles, descriptions, genres, format/status, release dates, cover/banner artwork, studios, popularity and known upcoming episode data.
- The sync queries public, non-adult anime metadata only.
- It merges records by AniList ID rather than replacing the catalogue, refreshing release-date, updated-time and popularity feeds so the catalogue can grow over successive runs.

### International live-action TV — TVmaze
- Uses the public TVmaze show index, incremental updates, and curated title searches.
- Categories include Korean, Turkish, Pakistani, South Asian, Chinese, Japanese, Thai, Spanish-language and Arabic-language series, documentaries, and other international TV.
- TVmaze metadata is licensed CC BY-SA; show cards link back to TVmaze for attribution.
- The catalogue is mirrored as `international-tv.json` for server, web public assets, web dist assets, and Android assets.

### Animated feature films — Wikidata
- Public Wikidata Query Service endpoint: https://query.wikidata.org and its current QLever endpoint: https://query-next.wikidata.org/sparql
- Uses Wikidata animated-film and animated-feature-film classes, excluding records explicitly classified as anime or Japanese-origin.
- Structured Wikidata data is CC0. Wikimedia Commons artwork is linked separately and may carry its own file license.

### International live-action TV — TVmaze
- Uses the same global, ID-paginated TVmaze show index as the cartoon catalogue; no second index crawl is needed.
- Separates non-animation shows into Korean dramas, Turkish dramas, Pakistani dramas, Indian/South Asian series, Chinese dramas, documentaries, and a general international-TV collection using country, language and genre metadata.
- Curated title searches seed widely known K-dramas, Turkish dramas, Pakistani/Indian series, Chinese dramas and documentary series while the full index scan catches additional titles.
- Daily updates refresh both the animation and international-TV collections from the same TVmaze show-updates feed.
- TVmaze data is CC BY-SA; each title links back to TVmaze and the derivative dataset retains source attribution.

### Animated TV series — TVmaze
- Public REST endpoint: https://api.tvmaze.com
- Documentation and licensing: https://www.tvmaze.com/api
- Categories: `cartoon-series`
- Uses the paginated show index (up to 250 shows/page) and keeps shows whose TVmaze type is Animation or whose genres include Animation.
- Scans 40 pages per run and stores its next page in `server/data/vod/tvmaze-state.json`; after the full index is scanned, daily runs process the TVmaze show-updates feed in resumable batches.
- Japanese-language/Japan-origin animation is left to AniList to reduce duplicate anime entries.
- TVmaze public API data is CC BY-SA: VYORA must retain attribution and comply with the ShareAlike terms. Each title links back to its TVmaze page.

## Generated files

Each sync writes the same catalogue to:
- `server/data/vod/anime.json`
- `web/public/data/vod/anime.json`
- `web/dist/data/vod/anime.json`
- `android/app/assets/data/vod/anime.json`
- `server/data/vod/international-tv.json`
- `web/public/data/vod/international-tv.json`
- `web/dist/data/vod/international-tv.json`
- `android/app/assets/data/vod/international-tv.json`
- `server/data/vod/cartoons.json`
- `web/public/data/vod/cartoons.json`
- `web/dist/data/vod/cartoons.json`
- `android/app/assets/data/vod/cartoons.json`
- `server/data/vod/cartoon-movies.json`
- `web/public/data/vod/cartoon-movies.json`
- `web/dist/data/vod/cartoon-movies.json`
- `android/app/assets/data/vod/cartoon-movies.json`
- `server/data/vod/tvmaze-state.json` (resumable scan/update cursor)\n- `server/data/vod/global-cinema.json` (2025+ worldwide film and series metadata)

## API routes

- `GET /api/vod/anime`
- `GET /api/vod/anime?type=anime-movie`
- `GET /api/vod/anime?type=anime-series`
- `GET /api/vod/anime/upcoming`
- `GET /api/vod/international-tv` (supports `type`, `genre`, `q`, and `limit`)
- `GET /api/vod/cartoons`
- `GET /api/vod/global-cinema?type=movie|series&industry=Korean%20Cinema&q=...`\n- `GET /api/vod/cartoon-movies`
- Both catalogues support `genre`, `q` and `limit` query parameters where applicable.

Both the Go and Node servers expose these routes. The web client also falls back to the static JSON files when the API is unavailable.

## Scheduling and limits

GitHub Actions runs the metadata sync daily and can also run it manually. AniList requests are deliberately spaced to respect API rate limits; TVmaze requests are spaced and retry HTTP 429/5xx responses. The sync fails without overwriting a catalogue if the source returns no usable records.

## Playback and licensing

The metadata sync never scrapes, invents, or imports unauthorized stream URLs. Playback becomes available only after a separately verified and licensed provider is connected. Metadata sources and their licensing requirements must remain visible in VYORA.

### Global films and live-action series — Wikidata
- Uses the public Wikidata Query Service through the QLever-backed endpoint.
- Fetches worldwide film and television-series metadata with recorded release/start dates from 2025 onward, ordered newest first.
- Industry tags include Hollywood, Bollywood, Tollywood, Kollywood, Mollywood, Sandalwood, Korean, Chinese, Japanese, Pakistani, Dhallywood, Turkish, Nollywood, British, French, Latin/Spanish-language and general world cinema/series. Multiple tags are retained when a production spans industries.
- Metadata includes original title label, description, release date/year, countries, original languages, genres, IMDb ID where available, Wikidata entity link and Wikimedia Commons artwork where available.
- Data is metadata-only; the sync does not create or imply a playable stream.
- The catalogue is mirrored as `global-cinema.json` for server, web public assets, web dist assets, and Android assets.
- Wikidata structured data is CC0; linked Commons images retain their individual file licenses.
