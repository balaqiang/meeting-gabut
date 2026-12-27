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
  const app=initializeApp(options,'lakon-'+crypto.randomUUID())
  const rooms=getDatabase(app).ref('lakon/rooms')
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
      tasks.push(item.ref.transaction(row=>!row || row.until<=Date.now()?null:undefined,undefined,false))
    })
    await Promise.all(tasks)
  }
  function listen(code){
    const ref=rooms.child(code)
    let resolve,reject,seen
    const ready=new Promise((yes,no)=>{resolve=yes;reject=no})
    const timeout=setTimeout(()=>reject(new Error('Firebase timeout')),15000)
    function receive(snapshot){
      const row=snapshot.val()
      const latest=row?.serial||0
      if(seen===undefined){
        seen=latest
        clearTimeout(timeout)
        resolve()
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
    ref.on('value',receive,error=>{
      clearTimeout(timeout)
      reject(error)
      disconnect(code)
    })
    return {ready,count:0,stop(){
      clearTimeout(timeout)
      ref.off('value',receive)
    }}
  }
  const history=12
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
    async update(code,mutate){
      let result
      // Store exact JSON so Firebase never drops empty arrays from snapshots.
      // Use applyLocally=false to hide speculative changes during retries.
      await rooms.child(code).transaction(row=>{
        const room=row?.until>Date.now()?JSON.parse(row.payload):null
        const change=mutate(room)
        result=change.result
        if(!change.room)return
        let serial=row?.serial||0
        const log={...row?.log}
        if(change.events.length){
          log['e'+(++serial)]=JSON.stringify(change.events)
          delete log['e'+(serial-history)]
        }
        return {until:Date.now()+ttl,serial,payload:JSON.stringify(change.room),log}
      },undefined,false)
      sweep().catch(error=>console.error('Firebase cleanup:',error.code||error.name))
      return result
    },
    async close(){
      for(const channel of channels.values())channel.stop()
      await deleteApp(app)
    }
  }
}
