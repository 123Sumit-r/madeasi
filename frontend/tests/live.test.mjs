import test from 'node:test'
import assert from 'node:assert/strict'
import { Client, ReconnectionTimeMode } from '@stomp/stompjs'
import { startLive, liveSnapshot, dashboard, watchLive, onRefresh } from '../src/services/live.js'

test('one subscription per destination, reconnect sync and logout cleanup', async t => {
  globalThis.window = { location: { origin: 'http://localhost:5173' } }
  let client, calls = 0, closed = 0, stopped = 0, sync = 0
  t.mock.method(Client.prototype, 'activate', function () { client = this })
  t.mock.method(Client.prototype, 'deactivate', () => { stopped++ })
  t.mock.method(Client.prototype, 'subscribe', () => { calls++; return { unsubscribe() { closed++ } } })
  const stop = startLive('test-token', () => {})
  const a = watchLive(dashboard, () => sync++)
  const b = watchLive(dashboard, () => sync++)
  await new Promise(r => setTimeout(r, 10))
  assert.equal(client.brokerURL, 'ws://localhost:5173/api/live')
  assert.equal(client.reconnectTimeMode, ReconnectionTimeMode.EXPONENTIAL)
  assert.equal(client.maxReconnectDelay, 15000)
  client.onConnect()
  assert.equal(calls, 1)
  assert.equal(sync, 2)
  client.onWebSocketClose()
  assert.equal(liveSnapshot(), false)
  client.onConnect()
  assert.equal(sync, 4)
  assert.equal(calls, 2)
  a()
  assert.equal(closed, 0)
  b()
  assert.equal(closed, 1)
  stop()
  assert.equal(stopped, 1)
  assert.equal(liveSnapshot(), false)
  delete globalThis.window
})

test('fallback runs only on visible pages and cleans up', t => {
  t.mock.timers.enable({ apis: ['setTimeout','setInterval'] })
  globalThis.window = new EventTarget()
  globalThis.document = { hidden: false }
  let reads = 0
  const stop = onRefresh(dashboard, () => reads++)
  t.mock.timers.tick(20000)
  t.mock.timers.tick(100)
  assert.equal(reads, 1)
  document.hidden = true
  t.mock.timers.tick(20000)
  t.mock.timers.tick(100)
  assert.equal(reads, 1)
  window.dispatchEvent(new Event('focus'))
  window.dispatchEvent(new Event('focus'))
  t.mock.timers.tick(100)
  assert.equal(reads, 2)
  stop()
  document.hidden = false
  t.mock.timers.tick(21000)
  assert.equal(reads, 2)
  delete globalThis.window
  delete globalThis.document
})
