import {applyState} from './room-actions.js'
import {position,playerPosition,isMovableDecor,isStool,easterEgg,EASTER_EGGS} from './src/shared.js'

// A room mutation returns its complete batch of events. Nothing is delivered
// until the change commits, including when another worker wins a race.
const ttl=600000
export function memoryStore(deliver){
  const rooms=new Map()
  const maxRooms=Math.max(0,Number.parseInt(process.env.MAX_ROOMS||'0',10)||0)
  const timer=setInterval(()=>{
    for(const [code,item] of rooms)if(item.until<Date.now())rooms.delete(code)
  },20000)
  timer.unref()
  return {
    update(code,mutate){
      const now=Date.now()
      const current=rooms.get(code)
      const active=current?.until>now?current.room:null
      if(!active && maxRooms>0){
        let count=0
        for(const [k,item] of rooms){
          if(item.until<=now)rooms.delete(k)
          else count++
        }
        if(count>=maxRooms)return 'room-limit'
      }
      const change=mutate(active)
      if(change.room){
        rooms.set(code,{room:change.room,until:now+ttl})
        deliver(code,change.events)
      }
      return change.result
    },
    effect(code,id,m){
      const item=rooms.get(code)
      if(!item)return false
      const entry=item.room.users.find(e=>e.user.id===id)
      if(!entry)return false
      const u=entry.user
      const kind=easterEgg(u.name)
      if(!kind||u.spectator||u.offline||u.carriedBy)return false
      const now=Date.now()
      entry.fxAt??={}
      if(now-(entry.fxAt[kind]||0)<EASTER_EGGS[kind].cooldown)return true
      entry.fxAt[kind]=now
      const pos=playerPosition({x:Number.isFinite(m.x)?m.x:u.x,z:Number.isFinite(m.z)?m.z:u.z,a:Number.isFinite(m.a)?m.a:u.a},-1)
      const tx=Number.isFinite(m.tx)?m.tx:undefined,tz=Number.isFinite(m.tz)?m.tz:undefined
      deliver(code,[{packet:{type:'ability',id,kind,x:pos.x,z:pos.z,a:pos.a,tx,tz,ts:now}}])
      return true
    },
    close(){clearInterval(timer)}
  }
}

export function storageMode(env){
  if(env.FIREBASE_DATABASE_EMULATOR_HOST)return 'firebase'
  // Local web settings alone do not provide Admin credentials.
  if(!env.VERCEL && env.FIREBASE_APP_ID && !env.FIREBASE_CLIENT_EMAIL && !env.FIREBASE_PRIVATE_KEY)return 'memory'
  const keys=['FIREBASE_DATABASE_URL','FIREBASE_PROJECT_ID','FIREBASE_CLIENT_EMAIL','FIREBASE_PRIVATE_KEY']
  if(keys.every(key=>env[key]))return 'firebase'
  return env.VERCEL||keys.some(key=>env[key])?'missing':'memory'
}

export async function firebaseStore(deliver,disconnect){
  const {initializeApp,deleteApp,cert}=await import('firebase-admin/app')
  const {getDatabase}=await import('firebase-admin/database')
  const env=process.env
  const projectId=env.FIREBASE_PROJECT_ID||'demo-lakon'
  const databaseURL=env.FIREBASE_DATABASE_URL||'https://'+projectId+'-default-rtdb.firebaseio.com'
  const options={projectId,databaseURL}
  if(!env.FIREBASE_DATABASE_EMULATOR_HOST){
    options.credential=cert({projectId,clientEmail:env.FIREBASE_CLIENT_EMAIL,
      privateKey:env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
  }
  const workerId=crypto.randomUUID()
  const app=initializeApp(options,'lakon-'+workerId)
  const db=getDatabase(app)
  const rooms=db.ref('lakon/rooms')
  const liveRoot=db.ref('lakon/live')
  const channels=new Map()
  let sweepAfter=0
  // Inactive rooms expire on access, even if the function was asleep. Clean up
  // a bounded number of old records per sweep, rechecking expiry atomically.
  async function sweep(){
    if(Date.now()<sweepAfter)return
    sweepAfter=Date.now()+60000
    const old=await rooms.orderByChild('until').endAt(Date.now()).limitToFirst(20).once('value')
    const tasks=[]
    old.forEach(item=>{
      tasks.push(item.ref.transaction(row=>!row || row.until<=Date.now()?null:undefined,undefined,false).then(res=>{
        if(res.committed && res.snapshot.val()===null)return liveRoot.child(item.key).remove()
      }))
    })
    await Promise.all(tasks)
  }
  function livePayload(user,seen){
    return {x:user.x,z:user.z,a:user.a,pose:user.pose,color:user.color,hair:user.hair,acc:user.acc,tone:user.tone,name:user.name,seen,w:workerId}
  }
  function mergeLive(room,channel){
    if(!room?.users?.length || !channel?.live?.size)return
    for(const entry of room.users){
      const snap=channel.live.get(entry.user.id)
      if(!snap)continue
      if(snap.seen>entry.seen)entry.seen=snap.seen
      if(!entry.user.sitting && !entry.user.spectator && snap.seen>=(entry.liveSeen||0)){
        applyState(entry.user,snap)
        entry.liveSeen=snap.seen
      }
    }
  }
  const history=64
  function listen(code){
    const ref=rooms.child(code)
    const liveRef=liveRoot.child(code)
    let resolve,reject,seen
    const ready=new Promise((yes,no)=>{resolve=yes;reject=no})
    const timeout=setTimeout(()=>reject(new Error('Firebase timeout')),15000)
    const users=new Map(),live=new Map(),writers=new Map(),cooldowns=new Map()
    let propsCache=[]
    function syncUsers(payload){
      if(!payload)return
      const parsed=JSON.parse(payload)
      propsCache=parsed.props||[]
      const active=new Set()
      for(const entry of parsed.users||[]){
        const u=entry.user
        active.add(u.id)
        const snap=live.get(u.id)
        if(snap && !u.sitting && !u.spectator && !u.offline && !u.carriedBy && snap.seen>=(entry.liveSeen||0))applyState(u,snap)
        users.set(u.id,u)
      }
      for(const id of users.keys())if(!active.has(id))users.delete(id)
    }
    let liveLoaded=false,roomLoaded=false
    function checkReady(){
      if(liveLoaded && roomLoaded){
        clearTimeout(timeout)
        resolve()
      }
    }
    function receive(snapshot){
      const row=snapshot.val()
      const latest=row?.serial||0
      if(row?.payload)syncUsers(row.payload)
      if(seen===undefined){
        seen=latest
        roomLoaded=true
        checkReady()
        return
      }
      if(latest<seen || latest-seen>history){
        // A worker that missed the entire window must refresh its snapshot.
        seen=latest
        disconnect(code)
        return
      }
      while(seen<latest){
        const events=JSON.parse(row.log['e'+(++seen)])
        deliver(code,events)
      }
    }
    function receiveLive(snapshot){
      const key=snapshot.key,val=snapshot.val()
      if(!key || !val)return
      const prev=live.get(key)
      if(prev && prev.seen>val.seen)return
      live.set(key,val)
      if(val.w===workerId)return
      if(key.startsWith('p:')){
        const index=Number(key.slice(2))
        if(Number.isInteger(index) && isMovableDecor(index,propsCache)){
          deliver(code,[{packet:{type:'prop',index,prop:{x:val.x,z:val.z,a:val.a}},except:val.by}])
        }
        return
      }
      if(key.startsWith('fx:')){
        if(Math.abs(Date.now()-val.seen)<15000){
          deliver(code,[{packet:{type:'ability',id:val.by,kind:val.kind,x:val.x,z:val.z,a:val.a,tx:val.tx,tz:val.tz,ts:val.seen}}])
        }
        return
      }
      const user=users.get(key)
      if(!user || user.spectator || user.offline)return
      if(applyState(user,val))deliver(code,[{packet:{type:'state',user},except:key}])
    }
    function removeLive(snapshot){
      live.delete(snapshot.key)
    }
    liveRef.once('value').then(snap=>{
      snap.forEach(child=>{
        const v=child.val()
        if(child.key && v)live.set(child.key,v)
      })
      liveLoaded=true
      checkReady()
    }).catch(()=>{liveLoaded=true;checkReady()})
    ref.on('value',receive,error=>{
      clearTimeout(timeout)
      reject(error)
      disconnect(code)
    })
    liveRef.on('child_added',receiveLive)
    liveRef.on('child_changed',receiveLive)
    liveRef.on('child_removed',removeLive)
    function flushLive(id){
      const writer=writers.get(id)
      if(!writer || writer.busy || !writer.next)return
      const payload=writer.next
      writer.next=null
      writer.busy=true
      liveRef.child(id).set(payload).catch(error=>{
        console.error('Firebase live sync:',error.code||error.name)
      }).finally(()=>{
        writer.busy=false
        if(writer.next)flushLive(id)
      })
    }
    return {ready,count:0,users,live,cooldowns,get props(){return propsCache},set props(v){propsCache=v},
      queueLive(id,payload){
        live.set(id,payload)
        let writer=writers.get(id)
        if(!writer){writer={busy:false,next:null};writers.set(id,writer)}
        writer.next=payload
        flushLive(id)
      },
      clearLive(id){
        live.delete(id)
        const writer=writers.get(id)
        if(writer)writer.next=null
        writers.delete(id)
        liveRef.child(id).remove().catch(()=>{})
      },
      stop(){
        clearTimeout(timeout)
        ref.off('value',receive)
        liveRef.off('child_added',receiveLive)
        liveRef.off('child_changed',receiveLive)
        liveRef.off('child_removed',removeLive)
      }
    }
  }
  return {
    async watch(code){
      if(!channels.has(code))channels.set(code,listen(code))
      const channel=channels.get(code)
      channel.count++
      await channel.ready
    },
    unwatch(code){
      const channel=channels.get(code)
      if(channel && --channel.count===0){
        channel.stop()
        channels.delete(code)
      }
    },
    move(code,id,m){
      const channel=channels.get(code)
      if(!channel)return false
      const user=channel.users.get(id)
      if(!user)return false
      if(!applyState(user,m))return true
      const now=Date.now()
      deliver(code,[{packet:{type:'state',user},except:id}])
      channel.queueLive(id,livePayload(user,now))
      return true
    },
    moveProp(code,id,m){
      const channel=channels.get(code)
      if(!channel || !Number.isInteger(m.index) || !isMovableDecor(m.index,channel.props))return false
      const user=channel.users.get(id)
      if(!user || user.spectator || user.offline)return false
      if(isStool(m.index,channel.props)){
        for(const u of channel.users.values())if(u.sitting&&(u.seat??1)===m.index)return false
      }
      const p=position(m)
      const now=Date.now()
      deliver(code,[{packet:{type:'prop',index:m.index,prop:p},except:id}])
      channel.queueLive('p:'+m.index,{...p,by:id,seen:now,w:workerId})
      return true
    },
    effect(code,id,m){
      const channel=channels.get(code)
      if(!channel)return false
      const user=channel.users.get(id)
      if(!user || user.spectator || user.offline || user.carriedBy)return false
      const kind=easterEgg(user.name)
      if(!kind)return false
      const now=Date.now()
      const ck=id+':'+kind
      if(now-(channel.cooldowns.get(ck)||0)<EASTER_EGGS[kind].cooldown)return true
      channel.cooldowns.set(ck,now)
      const pos=playerPosition({x:Number.isFinite(m.x)?m.x:user.x,z:Number.isFinite(m.z)?m.z:user.z,a:Number.isFinite(m.a)?m.a:user.a},-1)
      const tx=Number.isFinite(m.tx)?m.tx:undefined,tz=Number.isFinite(m.tz)?m.tz:undefined
      deliver(code,[{packet:{type:'ability',id,kind,x:pos.x,z:pos.z,a:pos.a,tx,tz,ts:now}}])
      channel.queueLive('fx:'+id,{by:id,kind,x:pos.x,z:pos.z,a:pos.a,tx:tx??null,tz:tz??null,seen:now,nonce:Math.random(),w:workerId})
      return true
    },
    pulse(code,id){
      const channel=channels.get(code)
      if(!channel)return false
      const user=channel.users.get(id)
      if(!user)return false
      const now=Date.now()
      const prev=channel.live.get(id)
      if(!prev || now-prev.seen>15000)channel.queueLive(id,livePayload(user,now))
      return true
    },
    async update(code,mutate){
      const channel=channels.get(code)
      let result,committedRoom,committedEvents
      // Store exact JSON so Firebase never drops empty arrays from snapshots.
      // Use applyLocally=false to hide speculative changes during retries.
      await rooms.child(code).transaction(row=>{
        const room=row?.until>Date.now()?JSON.parse(row.payload):null
        mergeLive(room,channel)
        const change=mutate(room)
        result=change.result
        if(!change.room)return
        committedRoom=change.room
        committedEvents=change.events
        let serial=row?.serial||0
        const log={...row?.log}
        if(change.events.length){
          log['e'+(++serial)]=JSON.stringify(change.events)
          delete log['e'+(serial-history)]
        }
        return {until:Date.now()+ttl,serial,payload:JSON.stringify(change.room),log}
      },undefined,false)
      if(channel && committedRoom){
        channel.props=committedRoom.props
        const active=new Set()
        for(const entry of committedRoom.users){
          active.add(entry.user.id)
          channel.users.set(entry.user.id,entry.user)
        }
        for(const id of channel.users.keys())if(!active.has(id))channel.users.delete(id)
        for(const {packet} of committedEvents||[]){
          if(packet.type==='left'){channel.clearLive(packet.id);channel.clearLive('fx:'+packet.id)}
          else if(packet.type==='state' && packet.user && !packet.user.carriedBy)channel.queueLive(packet.user.id,livePayload(packet.user,Date.now()))
          else if(packet.type==='prop' && isMovableDecor(packet.index,committedRoom.props))channel.clearLive('p:'+packet.index)
        }
      }
      sweep().catch(error=>console.error('Firebase cleanup:',error.code||error.name))
      return result
    },
    async close(){
      for(const channel of channels.values())channel.stop()
      await deleteApp(app)
    }
  }
}
