import { createServer } from 'node:http'
import { Server } from 'colyseus'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { LakonRoom } from './LakonRoom.js'

const port = Number(process.env.COLYSEUS_PORT ?? process.env.PORT ?? 2567)
const host = process.env.HOST || '0.0.0.0'

const httpServer = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end()
    return
  }
  if (req.url === '/health' || req.url === '/') {
    const region = process.env.CLOUD_REGION || process.env.FLY_REGION || 'local'
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, service: 'lakon-colyseus', region }))
    return
  }
  res.writeHead(404).end()
})

const gameServer = new Server({
  greet: false,
  transport: new WebSocketTransport({
    server: httpServer,
    pingInterval: 15000,
    pingMaxRetries: 6
  })
})

gameServer.define('lakon', LakonRoom)

await gameServer.listen(port, host)
console.log(`Lakon Colyseus listening on ws://${host}:${port} (region: ${process.env.CLOUD_REGION || process.env.FLY_REGION || 'local'})`)
