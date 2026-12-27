import { Client, ReconnectionTimeMode } from '@stomp/stompjs'
import { getApiBaseUrl, isJwtExpired } from './apiClient.js'

export const dashboard = '/user/queue/dashboard'
export const directory = '/topic/directory'
export const calendarTopic = hospital => '/topic/calendar/' + hospital

// One client per signed-in tab. Multiple components may share a subscription.
const groups = new Map()
const statuses = new Set()
let current
let online = false
let connection = { phase: 'offline', revision: 0 }

export function observeLive(listener) {
  statuses.add(listener)
  return () => statuses.delete(listener)
}
export const liveSnapshot = () => online
export const connectionSnapshot = () => connection

function status(phase) {
  if (phase === connection.phase) return
  online = phase === 'connected'
  connection = { phase, revision: connection.revision + 1 }
  for (const listener of statuses) listener()
}

function subscribe(destination, group) {
  if (!online || group.subscription) return
  const owner = current
  group.subscription = owner.subscribe(destination, () => {
    if (owner !== current || !online || groups.get(destination) !== group) return
    for (const refresh of group.listeners) refresh()
  })
}

export function watchLive(destination, refresh) {
  const group = groups.get(destination) || { listeners: new Set() }
  groups.set(destination, group)
  group.listeners.add(refresh)
  subscribe(destination, group)
  return () => {
    group.listeners.delete(refresh)
    if (!group.listeners.size) {
      groups.delete(destination)
      if (online) group.subscription?.unsubscribe()
    }
  }
}

export function startLive(token, logout) {
  const url = new URL(getApiBaseUrl() + '/live', window.location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const client = new Client({
    brokerURL: url.href,
    connectHeaders: { Authorization: 'Bearer ' + token },
    connectionTimeout: 8000,
    reconnectDelay: 1000,
    reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    maxReconnectDelay: 15000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    discardWebsocketOnCommFailure: true,
    debug: () => {},
    beforeConnect() {
      if (current !== client) return
      status('reconnecting')
      if (isJwtExpired(token)) {
        void client.deactivate()
        if (current === client) logout()
      }
    },
    onConnect() {
      if (current !== client) return
      status('connected')
      for (const [destination, group] of groups) {
        subscribe(destination, group)
        // Refresh after subscribing to close the gap during connection/recovery.
        for (const refresh of group.listeners) refresh()
      }
    },
    onWebSocketClose() {
      if (current !== client) return
      for (const group of groups.values()) group.subscription = null
      status('lost')
    },
  })
  current = client
  // React StrictMode may immediately clean up the first mount.
  const start = setTimeout(() => client.activate(), 0)
  return () => {
    clearTimeout(start)
    if (current === client) {
      current = null
      for (const group of groups.values()) group.subscription = null
      status('offline')
    }
    void client.deactivate({ force: true })
  }
}

// Coalesce bursts, ignore background ticks, and keep the existing 20s fallback.
export function onRefresh(destination, load) {
  let timer
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(load, 60)
  }
  const stop = watchLive(destination, schedule)
  const poll = setInterval(() => { if (!online && !document.hidden) schedule() }, 20000)
  window.addEventListener('focus', schedule)
  const resume = () => { if (!document.hidden) schedule() }
  document.addEventListener?.('visibilitychange', resume)
  return () => {
    stop()
    clearTimeout(timer)
    clearInterval(poll)
    window.removeEventListener('focus', schedule)
    document.removeEventListener?.('visibilitychange', resume)
  }
}
