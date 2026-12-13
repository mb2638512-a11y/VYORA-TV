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

### Animated feature films — Wikidata
- Public Wikidata Query Service endpoint: https://query.wikidata.org and its current QLever endpoint: https://query-next.wikidata.org/sparql
- Uses Wikidata animated-film and animated-feature-film classes, excluding records explicitly classified as anime or Japanese-origin.
- Structured Wikidata data is CC0. Wikimedia Commons artwork is linked separately and may carry its own file license.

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
- `server/data/vod/cartoons.json`
- `web/public/data/vod/cartoons.json`
- `web/dist/data/vod/cartoons.json`
- `android/app/assets/data/vod/cartoons.json`
- `server/data/vod/cartoon-movies.json`
- `web/public/data/vod/cartoon-movies.json`
- `web/dist/data/vod/cartoon-movies.json`
- `android/app/assets/data/vod/cartoon-movies.json`
- `server/data/vod/tvmaze-state.json` (resumable scan/update cursor)

## API routes

- `GET /api/vod/anime`
- `GET /api/vod/anime?type=anime-movie`
- `GET /api/vod/anime?type=anime-series`
- `GET /api/vod/anime/upcoming`
- `GET /api/vod/cartoons`
- `GET /api/vod/cartoon-movies`
- Both catalogues support `genre`, `q` and `limit` query parameters where applicable.

Both the Go and Node servers expose these routes. The web client also falls back to the static JSON files when the API is unavailable.

## Scheduling and limits

GitHub Actions runs the metadata sync daily and can also run it manually. AniList requests are deliberately spaced to respect API rate limits; TVmaze requests are spaced and retry HTTP 429/5xx responses. The sync fails without overwriting a catalogue if the source returns no usable records.

## Playback and licensing

The metadata sync never scrapes, invents, or imports unauthorized stream URLs. Playback becomes available only after a separately verified and licensed provider is connected. Metadata sources and their licensing requirements must remain visible in VYORA.
