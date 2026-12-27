import {createServer} from 'node:http'
import {attachRooms} from '../rooms.js'

// Vercel handles the listener and serves the static site from dist.
const server=createServer((req,res)=>{
  res.writeHead(426,{'Content-Type':'text/plain; charset=utf-8','Upgrade':'websocket'})
  res.end('Gunakan koneksi WebSocket untuk masuk ke ruang.')
})
attachRooms(server)
export default server
