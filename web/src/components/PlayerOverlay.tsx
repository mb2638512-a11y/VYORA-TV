import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Channel } from '../types'
import { isNative, openProviderUrl } from '../lib/bridge'
import { Icon } from './Icon'

type Props = { channel: Channel; onExit: () => void; onNextChannel?: () => void; onPrevChannel?: () => void }
const EMBED_RE = /(\/embed\/|autoembed|vidsrc|vidlink|multiembed|player\.php)/i

/**
 * Professional provider player shell. VYORA never decodes/buffers/renders
 * direct media streams: provider embeds play as-is inside this control shell
 * (source fallback, channel up/down, fullscreen, PiP, retry, now-playing);
 * direct URLs are handed to the OS/browser/provider app.
 */
export function PlayerOverlay({ channel, onExit, onNextChannel, onPrevChannel }: Props) {
  const streams = channel.streams ?? []
  const [streamIndex, setStreamIndex] = useState(0)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [loadState, setLoadState] = useState<'loading'|'ready'|'slow'>('loading')
  const [controlsVisible, setControlsVisible] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const firstControlRef = useRef<HTMLButtonElement>(null)
  const stream = streams[Math.min(streamIndex, Math.max(streams.length - 1, 0))]
  const providerEmbed = useMemo(() => Boolean(stream?.url && (stream.embed || EMBED_RE.test(stream.url))), [stream])
  const nowProgramme = useMemo(() => {
    if (!channel.epg?.length) return null
    const now = Date.now()
    return channel.epg.find((p) => {
      const s = p.start ? Date.parse(p.start) : NaN, e = p.stop ? Date.parse(p.stop) : NaN
      return Number.isFinite(s) && Number.isFinite(e) && s <= now && now < e
    }) ?? channel.epg[0]
  }, [channel.epg])

  const cycleStream = useCallback((delta: number) => {
    if (streams.length < 2) return
    setStreamIndex((i) => (i + delta + streams.length) % streams.length)
    setLoadState('loading')
  }, [streams.length])
  const retry = useCallback(() => { setReloadNonce((n) => n + 1); setLoadState('loading') }, [])
  const showControls = useCallback(() => {
    setControlsVisible(true)
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setControlsVisible(false), 4500)
  }, [])

  useEffect(() => {
    setStreamIndex(0); setLoadState('loading'); showControls()
    const t = window.setTimeout(() => firstControlRef.current?.focus(), 60)
    return () => window.clearTimeout(t)
  }, [channel.id, showControls])

  // App remote keys (Left/Right) dispatch this; previously nothing listened,
  // so source switching silently did nothing.
  useEffect(() => {
    const onCycle = (e: Event) => cycleStream(Number((e as CustomEvent).detail) || 0)
    window.addEventListener('vyora:cycle-stream', onCycle)
    return () => window.removeEventListener('vyora:cycle-stream', onCycle)
  }, [cycleStream])

  useEffect(() => {
    if (!providerEmbed || loadState !== 'loading') return
    const t = window.setTimeout(() => setLoadState('slow'), 15000)
    return () => window.clearTimeout(t)
  }, [providerEmbed, loadState, streamIndex, reloadNonce, channel.id])

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await rootRef.current?.requestFullscreen()
    } catch { /* unsupported on some TV WebViews; shell stays usable */ }
  }, [])

  const openPiP = useCallback(async () => {
    const dpip = (window as unknown as { documentPictureInPicture?: { requestWindow: (o: object) => Promise<Window> } }).documentPictureInPicture
    const frame = rootRef.current?.querySelector('iframe')
    if (!dpip || !frame) return
    try {
      const pipWindow = await dpip.requestWindow({ width: 480, height: 270 })
      const placeholder = document.createComment('vyora-pip')
      frame.replaceWith(placeholder)
      frame.style.width = '100%'; frame.style.height = '100%'
      pipWindow.document.body.style.margin = '0'
      pipWindow.document.body.append(frame)
      pipWindow.addEventListener('pagehide', () => placeholder.replaceWith(frame), { once: true })
    } catch { /* PiP unavailable */ }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      showControls()
      if (e.key === 'Escape') onExit()
      else if (e.key.toLowerCase() === 'f') void toggleFullscreen()
      else if (e.key.toLowerCase() === 'r') retry()
      else if (e.key === 'PageUp') onNextChannel?.()
      else if (e.key === 'PageDown') onPrevChannel?.()
      else if (e.key === '[') cycleStream(-1)
      else if (e.key === ']') cycleStream(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onExit, onNextChannel, onPrevChannel, cycleStream, retry, showControls, toggleFullscreen])

  const toolbar = (
    <div className={`provider-handoff-toolbar pro-player-toolbar${controlsVisible ? '' : ' controls-hidden'}`}
      role="toolbar" aria-label={`${channel.name} player controls`} onFocus={showControls}>
      <div className="pro-player-meta">
        {channel.logo ? <img className="pro-player-logo" src={channel.logo} alt="" /> : null}
        <div className="pro-player-titles">
          <span className="pro-player-name"><span className="pro-live-badge">LIVE</span>{channel.name}</span>
          <span className="pro-player-sub">
            {[stream?.quality || stream?.label,
              streams.length > 1 ? `Source ${streamIndex + 1}/${streams.length}` : null,
              nowProgramme ? `Now: ${nowProgramme.title}` : null].filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
      <div className="pro-player-controls">
        <button ref={firstControlRef} className="btn btn-ghost pro-btn" onClick={onPrevChannel} disabled={!onPrevChannel} aria-label="Previous channel" title="Previous channel (CH-)"><Icon name="chevron-down" size={18} /></button>
        <button className="btn btn-ghost pro-btn" onClick={onNextChannel} disabled={!onNextChannel} aria-label="Next channel" title="Next channel (CH+)"><Icon name="chevron-up" size={18} /></button>
        <button className="btn btn-ghost pro-btn" onClick={() => cycleStream(-1)} disabled={streams.length < 2} aria-label="Previous source" title="Previous source (Left)"><Icon name="chevron-left" size={18} /></button>
        <button className="btn btn-ghost pro-btn" onClick={() => cycleStream(1)} disabled={streams.length < 2} aria-label="Next source" title="Next source (Right)"><Icon name="chevron-right" size={18} /></button>
        <button className="btn btn-ghost pro-btn" onClick={retry} aria-label="Retry" title="Retry (R)"><Icon name="refresh" size={17} /></button>
        {providerEmbed && 'documentPictureInPicture' in window ? (
          <button className="btn btn-ghost pro-btn" onClick={() => void openPiP()} aria-label="Picture in picture" title="Picture in picture"><Icon name="monitor-play" size={17} /></button>
        ) : null}
        <button className="btn btn-ghost pro-btn" onClick={() => void toggleFullscreen()} aria-label="Toggle fullscreen" title="Fullscreen (F)"><Icon name={isFullscreen ? 'minimize' : 'maximize'} size={17} /></button>
        {stream?.url ? (
          <button className="btn btn-primary pro-btn pro-btn-wide" onClick={() => openProviderUrl(stream.url, stream.referer || '', stream.ua || '')}>
            Open provider <Icon name="external" size={15} />
          </button>
        ) : null}
        <button className="btn btn-ghost pro-btn" onClick={onExit} aria-label="Close player" title="Close (Esc / Back)"><Icon name="close" size={18} /></button>
      </div>
    </div>
  )

  if (!stream?.url) {
    return (
      <div className="player-overlay provider-handoff" ref={rootRef}>
        <div className="provider-handoff-card">
          <Icon name="alert" size={30} />
          <h2>No provider source available</h2>
          <p>This title has metadata, but no playable provider URL is configured.</p>
          <div className="provider-handoff-actions">
            <button className="btn btn-ghost" onClick={onPrevChannel} disabled={!onPrevChannel}>Previous channel</button>
            <button ref={firstControlRef} className="btn btn-primary" onClick={onExit}>Back</button>
            <button className="btn btn-ghost" onClick={onNextChannel} disabled={!onNextChannel}>Next channel</button>
          </div>
        </div>
      </div>
    )
  }

  if (providerEmbed) {
    return (
      <div className="player-overlay provider-handoff provider-embed" ref={rootRef} onMouseMove={showControls} onTouchStart={showControls}>
        <iframe key={`${channel.id}-${streamIndex}-${reloadNonce}`} src={stream.url} className="provider-owned-frame"
          title={channel.name} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setLoadState('ready')} />
        {loadState !== 'ready' ? (
          <div className="pro-player-status" role="status" aria-live="polite">
            {loadState === 'loading' ? (
              <><span className="pro-spinner" aria-hidden="true" /> Connecting to live broadcast…</>
            ) : (
              <>This source is taking long.
                <button className="btn btn-ghost" onClick={retry}>Retry</button>
                {streams.length > 1 ? <button className="btn btn-primary" onClick={() => cycleStream(1)}>Try next source</button> : null}
              </>
            )}
          </div>
        ) : null}
        {toolbar}
      </div>
    )
  }

  return (
    <div className="player-overlay provider-handoff" ref={rootRef} onMouseMove={showControls} onTouchStart={showControls}>
      <div className="provider-handoff-card">
        <Icon name="external" size={34} />
        <h2>{channel.name}</h2>
        {nowProgramme ? <p className="pro-now">Now: {nowProgramme.title}</p> : null}
        <p>Playback is handled by the source provider or your device's supported media app. VYORA does not play or convert this stream.</p>
        {streams.length > 1 ? (
          <div className="pro-source-list" role="group" aria-label="Choose source">
            {streams.map((s, i) => (
              <button key={s.id || i} className={`btn ${i === streamIndex ? 'btn-primary' : 'btn-ghost'}`}
                aria-pressed={i === streamIndex} onClick={() => { setStreamIndex(i); setLoadState('loading') }}>
                {s.quality || s.label || `Source ${i + 1}`}
              </button>
            ))}
          </div>
        ) : null}
        <div className="provider-handoff-actions">
          <button ref={firstControlRef} className="btn btn-primary"
            onClick={() => openProviderUrl(stream.url, stream.referer || '', stream.ua || '')}>
            {isNative ? 'Open with device app' : 'Open source'} <Icon name="external" size={16} />
          </button>
          <button className="btn btn-ghost" onClick={onExit}>Back to VYORA</button>
        </div>
        <small>{stream.label || stream.quality || 'Provider source'}{streams.length > 1 ? ` · Source ${streamIndex + 1}/${streams.length} (Left/Right to switch)` : ''}</small>
      </div>
      {toolbar}
    </div>
  )
}
