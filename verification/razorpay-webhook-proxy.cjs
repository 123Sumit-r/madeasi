'use strict'
// Loopback only. Never copy a caller-supplied URL, host or credentials to the origin.
const http = require('node:http')
const { readFileSync } = require('node:fs')
const route = '/api/payments/razorpay/webhook'
const max = 256 * 1024
let requests = 0
setInterval(() => { requests = 0 }, 60000).unref()

const server = http.createServer({
  requestTimeout: 12000, headersTimeout: 6000, keepAliveTimeout: 2000, maxHeaderSize: 16384
}, (req, res) => {
  const end = status => {
    if (!res.writableEnded && !res.destroyed) {
      res.writeHead(status, {
        'X-Madeasi-Webhook-Guard': 'qa-only', 'Content-Length': '0',
        'Cache-Control': 'no-store', 'Connection': 'close'
      })
      res.end()
    }
  }
  if (req.url !== route) return end(404)
  if (req.method !== 'POST') return end(405)
  if (req.headers['x-forwarded-proto'] !== 'https') return end(403)
  if (++requests > 120) return end(429)
  if (!/^application\/json(?:\s*;\s*charset="?utf-8"?)?$/i.test(req.headers['content-type'] || '') ||
      req.headers['content-encoding']) return end(415)
  if (Number(req.headers['content-length']) > max) return end(413)

  const signature = req.headers['x-razorpay-signature']
  const eventId = req.headers['x-razorpay-event-id']
  if (!/^[0-9a-f]{64}$/i.test(signature || '')) return end(403)
  if (eventId !== undefined && !/^[A-Za-z0-9_-]{1,160}$/.test(eventId)) return end(400)
  let length = 0
  const chunks = []
  req.on('error', () => end(400))
  req.on('data', chunk => {
    length += chunk.length
    if (length > max) return end(413)
    chunks.push(chunk)
  })
  req.on('end', () => {
    if (length > max || res.writableEnded) return
    if (!length || !req.complete) return end(400)
    const headers = {
      'content-type': 'application/json', 'content-length': length,
      'x-razorpay-signature': signature
    }
    if (eventId) headers['x-razorpay-event-id'] = eventId
    const upstream = http.request({
      host: '127.0.0.1', port: 18145, path: route, method: 'POST', headers, agent: false
    }, response => {
      response.resume()
      // No backend data, redirects, cookies, headers or diagnostic messages leave this process.
      end([200,400,403,429].includes(response.statusCode) ? response.statusCode : 502)
    })
    upstream.setTimeout(12000, () => upstream.destroy())
    upstream.on('error', () => end(502))
    upstream.end(Buffer.concat(chunks, length))
  })
})
server.maxConnections = 48
server.on('connect', (_,socket) => socket.destroy())
server.on('upgrade', (_,socket) => socket.destroy())
server.on('clientError', (_,socket) => socket.destroy())
server.listen(18146, '127.0.0.1')

// Exit if the dedicated fixture disappears. Do not switch to the original application.
const fixture = Number(readFileSync('qa.pid','ascii').trim())
if (!Number.isSafeInteger(fixture) || fixture <= 0) process.exit(1)
setInterval(() => {
  try { process.kill(fixture, 0) } catch { process.exit(1) }
}, 1000).unref()
