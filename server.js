import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {attachRooms} from './rooms.js'

const types = {html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',woff2:'font/woff2',txt:'text/plain'}
const server = createServer(async(req,res)=>{
  const path=req.url.split('?')[0]
  const file=path==='/'?'index.html':path.slice(1)
  const mime=types[file.split('.').pop()]
  if(mime && /^[\w.-]+$/.test(file)){
    try {
      const body=await readFile(new URL('./dist/'+file,import.meta.url))
      res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
      return res.end(body)
    }catch{}
  }
  res.writeHead(404).end()
})
attachRooms(server)
server.listen(Number(process.env.PORT??3000),process.env.HOST||'0.0.0.0',()=>{
  console.log('Lakon http://localhost:'+server.address().port)
})
