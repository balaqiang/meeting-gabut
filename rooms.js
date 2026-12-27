import {randomInt,randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {memoryStore,firebaseStore,storageMode} from './room-store.js'
import {changeRoom} from './room-actions.js'

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newCode=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
function verifyClient({origin,req}){
  if(!['/api/room','/room'].includes(req.url.split('?')[0]))return false
  try{return !origin || new URL(origin).host===req.headers.host}catch{return false}
}
function send(ws,msg){
  if(ws.readyState===1)ws.send(JSON.stringify(msg))
}

export function attachRooms(server){
  const sockets=new WebSocketServer({server,maxPayload:16384,verifyClient})
  function deliver(code,events){
    for(const {packet,to,except} of events){
      for(const ws of sockets.clients){
        if(ws.id===except || (to && to!==ws.id))continue
        if(packet.type==='welcome')ws.active=code
        if(ws.active!==code)continue
        if(packet.type==='expired')ws.close(1012)
        else send(ws,packet)
      }
    }
  }
  function disconnect(code){
    for(const ws of sockets.clients)if(ws.active===code)ws.close(1012)
  }
  const pending=new Set(),ghostTimers=new Set()
  const config={type:'config',message:'Konfigurasi Firebase belum lengkap. Periksa variabel lingkungan server lalu jalankan ulang.'}
  let store
  function scheduleGhostSweep(db,code){
    const raw=process.env.OFFLINE_GRACE_MS
    const grace=raw===undefined?10000:Math.max(0,Number.parseInt(raw,10)||0)
    if(grace<=0)return
    const timer=setTimeout(()=>{
      ghostTimers.delete(timer)
      const work=(async()=>{
        try{
          await db.watch?.(code)
          await db.update(code,r=>changeRoom(r,code,'','expire'))
        }catch{}
        finally{db.unwatch?.(code)}
      })()
      pending.add(work)
      work.finally(()=>pending.delete(work))
    },grace+120)
    timer.unref()
    ghostTimers.add(timer)
  }
  sockets.on('connection',ws=>{
    ws.alive=true
    ws.on('pong',()=>ws.alive=true)
    ws.on('error',()=>ws.terminate())
    const mode=storageMode(process.env)
    if(mode==='missing')return send(ws,config)
    store??=mode==='firebase'?firebaseStore(deliver,disconnect).catch(error=>{
      console.error('Firebase initialization failed:',error.code||error.name)
      return null
    }):memoryStore(deliver)
    const id=ws.id=randomUUID()
    let room,budget=100,last=Date.now(),busy=false
    const queue=[]
    async function join(db,m){
      if(m.code && (typeof m.code!=='string'|| !/^[A-HJ-NP-Z2-9]{6}$/.test(m.code)))return send(ws,{type:'error',message:'Kode ruang tidak valid.'})
      const code=m.code||newCode()
      const action=m.code?'join':'create'
      const rejoining=code===room
      let joined=false
      try{
        if(!rejoining)await db.watch?.(code)
        const result=await db.update(code,r=>changeRoom(r,code,id,action,m))
        if(result==='collision')return join(db,m)
        if(result!=='ok'){
          const message=result==='full'?'Ruang sudah penuh.':result==='room-limit'?'Jumlah ruang aktif sudah mencapai batas maksimum.':'Ruang tidak ditemukan. Periksa kode ruang.'
          return send(ws,{type:'error',message})
        }
        const old=room
        room=code
        joined=true
        if(old && old!==code)await leave(db,old)
      }finally{
        if(!joined && !rejoining)db.unwatch?.(code)
      }
    }
    async function leave(db,code){
      try{
        const outcome=await db.update(code,r=>changeRoom(r,code,id,'leave'))
        if(outcome==='offline')scheduleGhostSweep(db,code)
      }
      finally{db.unwatch?.(code)}
    }
    // Keep interactions in keypress order even across network round trips.
    // Intermediate movement can be replaced while a prior frame is pending.
    async function drain(){
      busy=true
      try{
        const db=await store
        if(!db){
          queue.length=0
          return send(ws,config)
        }
        while(queue.length && ws.readyState===1){
          const m=queue.shift()
          if(m?.type==='join')await join(db,m)
          else if(room){
            if(m?.type==='state' && db.move?.(room,id,m))continue
            if(m?.type==='prop' && m.live && db.moveProp?.(room,id,m))continue
            if(m?.type==='ability' && db.effect?.(room,id,m))continue
            if(m===null && db.pulse?.(room,id))continue
            const outcome=await db.update(room,r=>changeRoom(r,room,id,m?'message':'pulse',m))
            if(outcome==='missing')ws.close(1012)
          }
        }
        if(ws.readyState!==1 && room){
          const code=room
          room=null
          await leave(db,code)
        }
      }catch(error){
        console.error('Room sync failed:',error.code||error.name)
        ws.close(1011)
      }finally{busy=false}
    }
    function run(){
      if(busy)return
      const work=drain()
      pending.add(work)
      work.finally(()=>pending.delete(work))
    }
    ws.on('close',run)
    ws.pulse=()=>{if(room&&!busy){queue.push(null);run()}}
    ws.on('message',data=>{
      const now=Date.now()
      budget=Math.min(100,budget+(now-last)*.06)-1
      last=now
      if(budget<0 || queue.length>=100)return ws.close(1008)
      let m
      try{m=JSON.parse(data)}catch{return}
      if(!m?.type)return
      if(m.type==='state' && queue.at(-1)?.type==='state')queue[queue.length-1]={...queue.at(-1),...m}
      else if(m.type==='prop' && queue.at(-1)?.type==='prop' && queue.at(-1).index===m.index && (queue.at(-1).live||m.live))queue[queue.length-1]=m
      else queue.push(m)
      run()
    })
  })
  const timer=setInterval(()=>{
    for(const ws of sockets.clients){
      if(!ws.alive)ws.terminate()
      else {ws.alive=false;ws.ping();ws.pulse?.()}
    }
  },20000)
  timer.unref()
  sockets.on('close',async()=>{
    clearInterval(timer)
    for(const t of ghostTimers)clearTimeout(t)
    ghostTimers.clear()
    await Promise.allSettled([...pending])
    const db=await store
    await db?.close()
  })
  return sockets
}
