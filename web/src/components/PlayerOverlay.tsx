import { useMemo } from 'react'
import type { Channel } from '../types'
import { isNative, openProviderUrl } from '../lib/bridge'
import { Icon } from './Icon'

type Props = {
  channel: Channel
  onExit: () => void
}

/**
 * Provider-first handoff surface.
 * VYORA never decodes, buffers, transcodes or renders direct media streams.
 * An official provider embed is displayed as-is; direct URLs are handed to
 * the operating system/browser so the provider or platform owns playback.
 */
export function PlayerOverlay({ channel, onExit }: Props) {
  const stream = channel.streams?.[0]
  const providerEmbed = useMemo(() => {
    if (!stream?.url) return false
    return Boolean(
      (stream as any).embed ||
      /(\/embed\/|autoembed|vidsrc|vidlink|multiembed|player\\.php)/i.test(stream.url),
    )
  }, [stream])

  if (!stream?.url) {
    return (
      <div className="player-overlay provider-handoff">
        <div className="provider-handoff-card">
          <Icon name="alert" size={30} />
          <h2>No provider source available</h2>
          <p>This title has metadata, but no playable provider URL is configured.</p>
          <button className="btn btn-primary" onClick={onExit}>Back</button>
        </div>
      </div>
    )
  }

  if (providerEmbed) {
    return (
      <div className="player-overlay provider-handoff provider-embed">
        <iframe
          src={stream.url}
          className="provider-owned-frame"
          title={channel.name}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
        <div className="provider-handoff-toolbar">
          <span>{channel.name} · Provider player</span>
          <button className="btn btn-ghost" onClick={onExit}>Close</button>
          <button className="btn btn-primary" onClick={() => openProviderUrl(stream.url, stream.referer || '', stream.ua || '')}>
            Open provider <Icon name="external" size={15} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="player-overlay provider-handoff">
      <div className="provider-handoff-card">
        <Icon name="external" size={34} />
        <h2>{channel.name}</h2>
        <p>Playback is handled by the source provider or your device's supported media app. VYORA does not play or convert this stream.</p>
        <div className="provider-handoff-actions">
          <button className="btn btn-primary" onClick={() => openProviderUrl(stream.url)}>
            {isNative ? 'Open with device app' : 'Open source'} <Icon name="external" size={16} />
          </button>
          <button className="btn btn-ghost" onClick={onExit}>Back to VYORA</button>
        </div>
        <small>{stream.label || stream.quality || 'Provider source'} · {new URL(stream.url).hostname}</small>
      </div>
    </div>
  )
}
