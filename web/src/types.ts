export type Stream = {
  id: string
  url: string
  quality: string
  label: string
  referer?: string
  ua?: string
  /** true when this URL is a provider-owned embed page rather than a raw media URL */
  embed?: boolean
  /** Original source position before network/health sorting. */
  sourceIndex?: number
  /** true when the source is an HLS playlist */
  hls?: boolean
  /** true when the source is an MPEG-DASH manifest */
  dash?: boolean
}

export type Programme = {
  title: string
  start: string | null
  stop: string | null
  desc: string
}

export type Channel = {
  id: string
  name: string
  alt: string[]
  network: string
  owner: string
  categories: string[]
  country: string
  website: string
  logo: string
  icon: string
  launched: number | null
  closed: number | null
  lang: string
  streams: Stream[]
  epg?: Programme[]
}

export type Country = {
  code: string
  name: string
  flag: string
  flagImg: string
  flagLocal?: string
  count: number
  languages: string[]
  categories: string[]
}

export type Category = {
  id: string
  name: string
  description: string
  count: number
}

export type Bootstrap = {
  generatedAt: string
  totals: { countries: number; channels: number; categories: number; streams: number }
  featured: string[]
  countries: Country[]
  categories: Category[]
}

export type Movie = {
  id: string
  title: string
  logo: string
  backdrop?: string
  genre: string
  year?: number | string
  duration?: number | string
  rating?: number | string
  quality?: string
  description?: string
  url: string
  source?: string
  streams?: Stream[]
  tmdbId?: number
}

export type Episode = {
  id: string
  title: string
  season: number
  episode: number
  duration?: number
  url: string
  logo?: string
  quality?: string
}

export type Series = {
  id: string
  title: string
  logo: string
  backdrop?: string
  genre: string
  year?: number | string
  rating?: number | string
  description?: string
  episodes: Episode[]
  source?: string
}

// Each provider has its own real search URL. Results are never silently
// replaced by another provider.
export type BrowserEngineId = 'google' | 'bing' | 'duckduckgo' | 'yahoo' | 'brave'


export type Lang = 'en' | 'ur'

export type InstalledApp = {
  id: string
  title: string
  url: string
  icon?: string
  category?: string
  color?: string
  displayMode?: 'auto' | 'mobile' | 'desktop'
  installedAt: number
}

export type DownloadItem = {
  id: string
  name: string
  url: string
  type: 'apk' | 'movie' | 'audio' | 'file'
  sizeBytes: number
  downloaded: number
  progress: number
  status: 'downloading' | 'completed' | 'failed'
  speed: string
  fileName: string
  downloadUrl: string
  createdAt: string
  completedAt?: string
  errorMsg?: string
}

export type View =
  | { name: 'home' }
  | { name: 'country'; code: string }
  | { name: 'category'; id: string }
  | { name: 'search' }
  | { name: 'favorites' }
  | { name: 'settings' }
  | { name: 'moviebox'; genre?: string }
  | { name: 'movies'; genre?: string }
  | { name: 'series'; genre?: string }
  | { name: 'songs'; genre?: string }
  | { name: 'global' }
  | { name: 'browser'; initialUrl?: string; initialEngine?: BrowserEngineId; standalone?: boolean; initialDisplayMode?: 'auto' | 'mobile' | 'desktop' }
  | { name: 'apps' }
  | { name: 'allsitehub' }
  | { name: 'downloads' }

export type Accessibility = {
  largeText: boolean
  highContrast: boolean
  audioDescription: boolean
  announceFocus: boolean
}

export type XtreamAccount = {
  id: string
  name: string
  server: string
  username: string
  password: string
  status?: string
  expDate?: string
  activeChannels?: number
  lastConnected?: number
}

export type CustomPlaylist = {
  id: string
  name: string
  type: 'xtream' | 'm3u'
  url?: string
  account?: XtreamAccount
  channelsCount?: number
  addedAt: number
}

export type ChannelPanelLayout = 'cards' | 'cable' | 'rails'
export type VodPanelLayout = 'poster' | 'banner'
export type StartupScreen = 'home' | 'global' | 'moviebox' | 'movies' | 'series' | 'favorites' | 'browser'
export type BufferDepth = 'fast' | 'balanced' | 'deep'
export type TunnelMode = 'auto' | 'direct' | 'tunnel'
export type VideoScaling = 'fit' | 'fill' | 'zoom' | '4:3'
export type AudioMode = 'standard' | 'night' | 'dialog'

