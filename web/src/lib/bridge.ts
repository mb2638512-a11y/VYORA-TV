/**
 * Small Android shell bridge. Playback is intentionally not implemented here:
 * provider URLs are handed to Android's ACTION_VIEW handler instead.
 */
type AndroidBridge = {
  speak(text: string): void
  openExternal(url: string, referer?: string, ua?: string): void
  setBrowserDisplayMode?(mode: 'auto' | 'mobile' | 'desktop'): void
  installApk?(urlOrPath: string): void
  exitApp(): void
}
declare global {
  interface Window { VyoraBridge?: AndroidBridge }
}
export const bridge: AndroidBridge | null =
  typeof window !== 'undefined' && window.VyoraBridge ? window.VyoraBridge : null
export const isNative = Boolean(bridge)

export function openProviderUrl(url: string, referer = '', ua = '') {
  if (!url) return
  if (bridge?.openExternal) {
    bridge.openExternal(url, referer, ua)
    return
  }
  // Browser/system owns the next navigation; VYORA never mounts a video element.
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function nativeOpenExternal(url: string, referer = '', ua = '') {
  openProviderUrl(url, referer, ua)
}

export function setBrowserDisplayMode(mode: 'auto' | 'mobile' | 'desktop') {
  bridge?.setBrowserDisplayMode?.(mode)
}

export function speak(text: string) {
  if (bridge?.speak) {
    bridge.speak(text)
    return
  }
  try {
    if (typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 1
      speechSynthesis.cancel()
      speechSynthesis.speak(utterance)
    }
  } catch { /* best effort */ }
}

export function nativeInstallApk(urlOrPath: string) {
  if (bridge?.installApk) {
    bridge.installApk(urlOrPath)
    return
  }
  if (urlOrPath) window.open(urlOrPath, '_blank', 'noopener,noreferrer')
}

export function downloadStreamM3u(title: string, streamUrl: string) {
  const safeTitle = title.replace(/[\\r\\n]/g, ' ').trim() || 'Provider Stream'
  const content = `#EXTM3U\\n#EXTINF:-1,${safeTitle}\\n${streamUrl}\\n`
  const blob = new Blob([content], { type: 'audio/x-mpegurl' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  const safeName = safeTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50) || 'stream'
  anchor.download = `${safeName}.m3u`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
