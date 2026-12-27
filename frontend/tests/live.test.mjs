import test from 'node:test'
import assert from 'node:assert/strict'
import { Client, ReconnectionTimeMode } from '@stomp/stompjs'
import { startLive, liveSnapshot, dashboard, watchLive, onRefresh, connectionSnapshot } from '../src/services/live.js'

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
  assert.equal(connectionSnapshot().phase,'connected')
  assert.equal(calls, 1)
  assert.equal(sync, 2)
  client.onWebSocketClose()
  assert.equal(connectionSnapshot().phase,'lost')
  assert.equal(liveSnapshot(), false)
  client.onConnect()
  assert.equal(sync, 4)
  assert.equal(calls, 2)
  a()
  assert.equal(closed, 0)
  b()
  assert.equal(closed, 1)
  stop()
  assert.equal(connectionSnapshot().phase,'offline')
  client.onConnect()
  assert.equal(calls,2)
  assert.equal(stopped, 1)
  assert.equal(liveSnapshot(), false)
  delete globalThis.window
})

test('an expired session cannot reconnect or retain a live subscription', async t=>{
  globalThis.window={location:{origin:'http://localhost:5173'}}
  let client,closed=0,signouts=0
  t.mock.method(Client.prototype,'activate',function(){client=this})
  t.mock.method(Client.prototype,'deactivate',()=>{closed++})
  const expired='test.'+btoa(JSON.stringify({exp:1}))+'.expired'
  const stop=startLive(expired,()=>signouts++)
  try {
    await new Promise(resolve=>setTimeout(resolve,10))
    client.beforeConnect()
    assert.equal(signouts,1)
    assert.equal(closed,1)
    assert.equal(liveSnapshot(),false)
  } finally {
    stop()
    delete globalThis.window
  }
  assert.equal(connectionSnapshot().phase,'offline')
})

test('fallback runs only on visible pages and cleans up', t => {
  t.mock.timers.enable({ apis: ['setTimeout','setInterval'] })
  globalThis.window = new EventTarget()
  globalThis.document = Object.assign(new EventTarget(),{hidden:false})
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
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))
  t.mock.timers.tick(100)
  assert.equal(reads,3)
  stop()
  document.dispatchEvent(new Event('visibilitychange'))
  t.mock.timers.tick(21000)
  assert.equal(reads, 3)
  delete globalThis.window
  delete globalThis.document
})
