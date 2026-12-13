import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const playerSource = await readFile(new URL('../../web/src/components/PlayerOverlay.tsx', import.meta.url), 'utf8')

test('player drawer treats missing health records as unknown, never online', () => {
  assert.match(playerSource, /const st = rec\?\.status \?\? 'unknown'/)
  assert.doesNotMatch(playerSource, /const st = rec\?\.status \?\? 'online'/)
})

test('Online drawer filter includes only explicitly verified online channels', () => {
  assert.match(playerSource, /return channels\.filter\(\(c\) => statuses\[c\.id\]\?\.status === 'online'\)/)
  assert.doesNotMatch(playerSource, /return !\(rec\?\.status === 'offline'/)
})

test('unknown channel status is exposed accessibly as not checked', () => {
  assert.match(playerSource, /isUnknown \? 'NOT CHECKED' : 'ONLINE'/)
  assert.match(playerSource, /aria-label=\{isOff \? 'Offline' : isUnknown \? 'Not checked' : 'Online'\}/)
  assert.match(playerSource, /isUnknown \? 'info' : 'signal'/)
})

test('TV remote directional keys move focus instead of changing channels', () => {
  assert.match(playerSource, /function movePlayerFocus\(direction: 'ArrowUp' \| 'ArrowDown' \| 'ArrowLeft' \| 'ArrowRight'\)/)
  assert.match(playerSource, /if \(movePlayerFocus\(e\.key\)\)/)
  assert.match(playerSource, /e\.key === 'ChannelDown' \|\| e\.key === 'PageDown'/)
  assert.match(playerSource, /e\.key === 'ChannelUp' \|\| e\.key === 'PageUp'/)
  assert.doesNotMatch(playerSource, /e\.key === 'ArrowDown' \|\| e\.key === 'PageDown'/)
})

test('Tab remains standard keyboard navigation and does not open the channel drawer', () => {
  assert.doesNotMatch(playerSource, /e\.key === 'd' \|\| e\.key === 'D' \|\| e\.key === 'Tab'/)
})
