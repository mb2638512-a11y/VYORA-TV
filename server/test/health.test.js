import test from 'node:test'
import assert from 'node:assert/strict'
import { HealthStore } from '../src/lib/health.js'

function makeHealth() {
  const channels = [
    { id: 'online.pk', streams: [{}] },
    { id: 'offline.pk', streams: [{}] },
    { id: 'unknown.pk', streams: [{}] },
  ]
  const store = { allChannels: () => channels }
  const health = new HealthStore({ store })
  health.sweeper = channels.map((channel) => channel.id)
  health.set('online.pk', 'online', 120, 'test')
  health.set('offline.pk', 'offline', 0, 'test')
  return health
}

test('untested channels are unknown, never implicitly online', () => {
  const health = makeHealth()
  assert.equal(health.get('unknown.pk').status, 'unknown')
  assert.equal(health.get('unknown.pk').source, 'not-probed')
})

test('an offline channel remains offline when read', () => {
  const health = makeHealth()
  assert.equal(health.get('offline.pk').status, 'offline')
})

test('status snapshot includes every catalogue channel', () => {
  const health = makeHealth()
  const snapshot = health.getAll()
  assert.deepEqual(Object.keys(snapshot).sort(), ['offline.pk', 'online.pk', 'unknown.pk'])
  assert.equal(snapshot['unknown.pk'].status, 'unknown')
})

test('health stats account for all channels, including unknown', () => {
  const health = makeHealth()
  assert.deepEqual(
    (({ total, online, offline, unknown, tracked }) => ({ total, online, offline, unknown, tracked }))(health.stats()),
    { total: 3, online: 1, offline: 1, unknown: 1, tracked: 2 },
  )
})
