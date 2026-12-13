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
  assert.match(playerSource, /isUnknown \? 'help-circle' : 'signal'/)
})
