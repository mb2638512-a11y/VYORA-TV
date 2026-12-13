import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const playerSource = await readFile(new URL('../../web/src/components/PlayerOverlay.tsx', import.meta.url), 'utf8')
const bridgeSource = await readFile(new URL('../../web/src/lib/bridge.ts', import.meta.url), 'utf8')
const androidBridge = await readFile(new URL('../../android/app/java/com/vyora/tv/TvBridge.java', import.meta.url), 'utf8')
const androidActivity = await readFile(new URL('../../android/app/java/com/vyora/tv/MainActivity.java', import.meta.url), 'utf8')

test('provider embeds are rendered as provider-owned pages, not VYORA video elements', () => {
  assert.match(playerSource, /<iframe[\s\S]*?src=\{stream\.url\}[\s\S]*?className="provider-owned-frame"/)
  assert.match(playerSource, /allowFullScreen/)
  assert.doesNotMatch(playerSource, /<video\b/)
})

test('direct provider streams are handed to the operating system or browser', () => {
  assert.match(playerSource, /openProviderUrl\(stream\.url/)
  assert.match(bridgeSource, /window\.open\(url, '_blank'/)
  assert.match(androidBridge, /new Intent\(Intent\.ACTION_VIEW, Uri\.parse\(url\)\)/)
})

test('VYORA web playback engines and player-picker UI are removed', () => {
  assert.doesNotMatch(playerSource, /hls\.js|mpegts\.js|<video\b|nativePlay|nativeStop|TOP_STREAMING_PLAYERS|Choose Player/)
  assert.doesNotMatch(bridgeSource, /nativePlay|nativePlayMulti|launchPlayer|hls\.js|mpegts\.js/)
})

test('Android shell has no embedded Media3 player or playback surface', () => {
  assert.doesNotMatch(androidActivity, /TvPlayer|SurfaceView|startPlayback|stopPlayback/)
  assert.doesNotMatch(androidBridge, /playMulti|launchPlayer|setPlayerVolume|TvPlayer/)
})

test('provider request header hints are forwarded on Android handoff', () => {
  assert.match(playerSource, /stream\.referer \|\| ''/)
  assert.match(playerSource, /stream\.ua \|\| ''/)
  assert.match(androidBridge, /http-referrer/)
  assert.match(androidBridge, /http-user-agent/)
})
