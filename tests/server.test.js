import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {on,once} from 'node:events'
import {WebSocket} from 'ws'
import {LIMIT,furniture,placement,seatPose,tables} from '../src/shared.js'

let server,url
before(async()=>{
  server=spawn(process.execPath,['server.js'],{
    cwd:new URL('../',import.meta.url),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',OFFLINE_GRACE_MS:'0'},
    stdio:['ignore','pipe','inherit'],windowsHide:true
  })
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(5000)})
  const port=String(line).match(/localhost:(\d+)/)?.[1]
  assert.ok(port,'Test server should report its listening port')
  url='ws://127.0.0.1:'+port+'/room'
})
after(async()=>{
  if(server?.exitCode===null && !server.killed){
    const exited=once(server,'exit')
    server.kill()
    await exited
  }
})

// Keep the complete ordered inbox. Unexpected broadcasts must fail the next
// assertion rather than disappear between asynchronous reads.
async function client(t){
  const ws=new WebSocket(url)
  const inbox=on(ws,'message',{signal:t.signal})
  t.after(()=>ws.terminate())
  await once(ws,'open')
  function send(msg){ws.send(JSON.stringify(msg))}
  async function read(type){
    const {value:[data]}=await inbox.next()
    const packet=JSON.parse(data)
    assert.equal(packet.type,type)
    return packet
  }
  function join(code){
    send({type:'join',code})
    return read('welcome')
  }
  return {ws,send,read,join}
}

test('Guests see movement, facing, gestures, costume and names',{timeout:5000},async t=>{
  const a=await client(t),b=await client(t),c=await client(t)
  const first=await a.join()
  assert.match(first.code,/^[A-HJ-NP-Z2-9]{6}$/)
  assert.deepEqual(first.users,[])
  assert.equal(first.user.spectator,false)
  const second=await b.join(first.code)
  assert.deepEqual(second.users,[first.user])
  assert.notEqual(second.user.id,first.user.id)
  assert.notEqual(second.user.slot,first.user.slot)
  assert.deepEqual((await a.read('entered')).user,second.user)

  const pose={x:1.2,z:-1,a:1.57,pose:4,color:3,hair:2,name:'Ayu'}
  a.send({type:'state',...pose})
  const updated={...first.user,...pose}
  assert.deepEqual((await b.read('state')).user,updated)
  a.send({type:'state',x:1.5,z:-1,a:1.57})
  updated.x=1.5
  assert.deepEqual((await b.read('state')).user,updated)
  assert.deepEqual((await c.join(first.code)).users,[updated,second.user])
})

test('An empty stage retains its props when guests return by code',{timeout:5000},async t=>{
  const a=await client(t)
  const first=await a.join()
  const prop={...furniture[2],x:-2,z:-2,a:.5}
  a.send({type:'prop',index:2,...prop})
  await a.read('prop')
  const next=await a.join()
  assert.notEqual(next.code,first.code)
  assert.deepEqual(next.props,furniture)
  const back=await a.join(first.code)
  assert.deepEqual(back.users,[])
  assert.deepEqual(back.props[2],prop)
})

test('Players and props stay isolated across rooms',{timeout:5000},async t=>{
  const a=await client(t),b=await client(t),c=await client(t),d=await client(t)
  const first=await a.join()
  await b.join(first.code)
  await a.read('entered')
  const other=await c.join()
  assert.notEqual(other.code,first.code)
  await d.join(first.code)
  await a.read('entered')
  await b.read('entered')
  a.send({type:'state',x:0,z:1,a:2})
  await d.read('state')
  const moved={...furniture[1],x:2,z:0,a:-1}
  a.send({type:'prop',index:1,...moved})
  for(const user of [a,d]){
    assert.deepEqual(await user.read('prop'),{type:'prop',index:1,prop:moved})
  }
  const switched=await d.join(other.code)
  assert.deepEqual(switched.props,furniture)
  assert.deepEqual((await c.read('entered')).user,switched.user)
  assert.equal((await a.read('left')).id,switched.user.id)
  const back=await d.join(first.code)
  assert.deepEqual(back.props[1],moved)
})

test('Invalid updates are ignored and position and appearance remain in bounds',{timeout:5000},async t=>{
  const a=await client(t),b=await client(t)
  const first=await a.join()
  const second=await b.join(first.code)
  await a.read('entered')
  a.ws.send('unparseable')
  a.send({type:'state',x:0,z:null,a:0})
  a.send({type:'prop',index:-1,x:1,z:1,a:1})
  a.send({type:'state',x:20,z:-10,a:Math.PI*5,pose:99,color:-1,hair:5,name:'  <Rani>  ',id:second.user.id})
  const {user}=await b.read('state')
  assert.deepEqual(user,{...first.user,x:12.3,z:-3.2,a:Math.PI,name:'Rani'})
  a.send({type:'prop',index:0,x:-100,z:100,a:0})
  assert.deepEqual((await b.read('prop')).prop,{...furniture[0],x:-6,z:3.2})
})

test('Failed joins preserve membership, full rooms reject extra guests and freed slots reopen',{timeout:5000},async t=>{
  const a=await client(t)
  const first=await a.join()
  const slots=new Set([first.user.slot])
  let last
  while(slots.size<LIMIT){
    last=await client(t)
    const joined=await last.join(first.code)
    assert.equal(joined.users.length,slots.size)
    assert.equal(slots.has(joined.user.slot),false)
    slots.add(joined.user.slot)
    await a.read('entered')
  }
  const b=await client(t),c=await client(t)
  const other=await b.join()
  await c.join(other.code)
  await b.read('entered')
  for(const code of ['000000',first.code]){
    b.send({type:'join',code})
    assert.ok((await b.read('error')).message)
    b.send({type:'state',x:2,z:1,a:1})
    assert.equal((await c.read('state')).user.id,other.user.id)
  }
  last.ws.close()
  await a.read('left')
  const joined=await b.join(first.code)
  assert.equal(joined.user.slot,LIMIT-1)
  assert.equal((await c.read('left')).id,other.user.id)
  assert.equal((await a.read('entered')).user.id,joined.user.id)
})

async function pair(t){
  const a=await client(t),b=await client(t)
  const first=await a.join()
  await b.join(first.code)
  await a.read('entered')
  async function both(type){
    const event=await a.read(type)
    assert.deepEqual(await b.read(type),event)
    return event
  }
  async function walk(x,z,aFacing=0){
    a.send({type:'state',x,z,a:aFacing})
    return (await b.read('state')).user
  }
  return {a,b,both,walk,code:first.code}
}

async function rejected(client,msg){
  client.send(msg)
  assert.ok((await client.read('notice')).message)
}

test('A table carries its laptop, with exclusive pickup and validated drop positions',{timeout:5000},async t=>{
  const {a,b,both,walk,code}=await pair(t)
  await rejected(a,{type:'take',index:4})
  await rejected(a,{type:'drop'})
  for(const index of [...tables,5])await rejected(a,{type:'prop',index,x:0,z:0,a:0})
  await walk(-4,-1)
  b.send({type:'state',x:-3,z:-1,a:0})
  await a.read('state')
  a.send({type:'take',index:4})
  assert.equal((await both('state')).user.hold,4)
  await rejected(a,{type:'sit'})
  await rejected(b,{type:'take',index:4})
  await rejected(b,{type:'take',index:5})
  await walk(0,3)
  await rejected(a,{type:'drop'})
  await walk(-3.95,-1.55)
  await rejected(a,{type:'drop'})
  const mover=await walk(1,0)
  const next=await (await client(t)).join(code)
  assert.deepEqual(next.props,furniture)
  assert.equal(next.users[0].hold,4)
  await both('entered')
  a.send({type:'drop'})
  const desk=await both('prop'),laptop=await both('prop')
  assert.equal(desk.index,4)
  assert.equal(laptop.index,5)
  const {x,z,a:angle}=placement(mover,furniture,4)
  assert.equal(x,1)
  assert.equal(z,1.2)
  for(const {prop} of [desk,laptop]){
    assert.equal(prop.x,x)
    assert.equal(prop.z,z)
    assert.equal(prop.a,angle)
  }
  assert.equal(laptop.prop.onTable,true)
  assert.equal((await both('state')).user.hold,-1)
})

test('Laptop detaches, snaps back onto desk, and becomes available after disconnect',{timeout:5000},async t=>{
  const {a,b,both,walk}=await pair(t)
  await walk(-3,-1)
  b.send({type:'state',x:-3,z:-1,a:0})
  await a.read('state')
  a.send({type:'take',index:5})
  assert.equal((await both('state')).user.hold,5)
  await rejected(b,{type:'take',index:4})
  await walk(0,0)
  a.send({type:'drop'})
  const {prop}=await both('prop')
  assert.equal(prop.onTable,false)
  assert.equal(prop.table,-1)
  assert.equal(prop.z,.9)
  assert.equal((await both('state')).user.hold,-1)
  a.send({type:'take',index:5})
  await both('state')
  await walk(-3.95,-.55,Math.PI)
  a.send({type:'drop'})
  assert.deepEqual((await both('prop')).prop,furniture[5])
  await both('state')
  a.send({type:'take',index:5})
  await both('state')
  await walk(0,0)
  a.ws.close()
  await b.read('left')
  b.send({type:'take',index:5})
  assert.equal((await b.read('state')).user.hold,5)
})

test('Sitting locks the stool and actor position while allowing gestures',{timeout:5000},async t=>{
  const {a,b,both,walk}=await pair(t)
  await rejected(a,{type:'sit'})
  await walk(-4,0)
  b.send({type:'state',x:-3,z:0,a:0})
  await a.read('state')
  a.send({type:'sit'})
  const {user}=await both('state')
  assert.equal(user.sitting,true)
  assert.deepEqual({x:user.x,z:user.z,a:user.a},seatPose(furniture))
  await rejected(b,{type:'sit'})
  await rejected(b,{type:'prop',index:1,x:0,z:0,a:0})
  await rejected(a,{type:'take',index:5})
  a.send({type:'state',x:1,z:1,a:0,pose:1,sitting:false,hold:4})
  assert.deepEqual((await b.read('state')).user,{...user,pose:1})
  b.send({type:'take',index:4})
  await both('state')
  b.send({type:'state',x:0,z:0,a:0})
  await a.read('state')
  b.send({type:'drop'})
  const props=structuredClone(furniture)
  props[4]=(await both('prop')).prop
  await both('prop')
  assert.equal((await both('state')).user.a,seatPose(props).a)
  await both('state')
  a.send({type:'sit'})
  const standing=(await both('state')).user
  assert.equal(standing.sitting,false)
  assert.ok(Math.hypot(standing.x-user.x,standing.z-user.z)>.8)
  b.send({type:'prop',index:1,x:0,z:0,a:0})
  assert.equal((await both('prop')).index,1)
})

test('Two guests can carry different tables between the stage and wing',{timeout:5000},async t=>{
  const {a,b,both,walk,code}=await pair(t)
  assert.deepEqual(tables,[4,6,7,8])
  await walk(-4,-1)
  a.send({type:'take',index:4})
  assert.equal((await both('state')).user.hold,4)
  b.send({type:'state',x:10,z:1,a:Math.PI})
  await a.read('state')
  b.send({type:'take',index:7})
  assert.equal((await both('state')).user.hold,7)

  await walk(11,0,Math.PI/2)
  b.send({type:'state',x:2.8,z:0,a:-Math.PI/2})
  assert.equal((await a.read('state')).user.hold,7)
  b.send({type:'drop'})
  const stage=await both('prop')
  assert.equal(stage.index,7)
  assert.ok(stage.prop.x<7.5)
  assert.equal((await both('state')).user.hold,-1)
  a.send({type:'drop'})
  const wing=await both('prop'),laptop=await both('prop')
  assert.equal(wing.index,4)
  assert.ok(wing.prop.x>7.5)
  assert.equal(laptop.prop.table,4)
  assert.equal(laptop.prop.x,wing.prop.x)
  await both('state')
  const next=await (await client(t)).join(code)
  assert.deepEqual(next.props[4],wing.prop)
  assert.deepEqual(next.props[5],laptop.prop)
  assert.deepEqual(next.props[7],stage.prop)
})

test('Laptop transfers to another table only after the desk is put down',{timeout:5000},async t=>{
  const {a,b,both,walk}=await pair(t)
  await walk(-4,-1)
  a.send({type:'take',index:5})
  await both('state')
  b.send({type:'state',x:10,z:-1.3,a:Math.PI})
  await a.read('state')
  b.send({type:'take',index:6})
  await both('state')
  await walk(10,-1.6,Math.PI)
  await rejected(a,{type:'drop'})
  b.send({type:'drop'})
  assert.equal((await both('prop')).index,6)
  await both('state')
  a.send({type:'drop'})
  const {prop}=await both('prop')
  assert.equal(prop.table,6)
  assert.equal(prop.onTable,true)
  await both('state')
  b.send({type:'take',index:6})
  await both('state')
  await rejected(a,{type:'take',index:5})
  b.send({type:'state',x:0,z:0,a:0})
  await a.read('state')
  b.send({type:'drop'})
  const desk=await both('prop'),computer=await both('prop')
  assert.equal(computer.prop.table,6)
  assert.equal(computer.prop.z,desk.prop.z)
  assert.equal(computer.prop.x,desk.prop.x)
  await both('state')
})

test('Table overlap checks account for width and orientation',{timeout:5000},async t=>{
  const {a,both,walk}=await pair(t)
  await walk(10,2)
  a.send({type:'take',index:8})
  await both('state')
  // Parallel table 1.7 units to the left of the middle desk overlaps by .3.
  await walk(8.3,-1.2)
  await rejected(a,{type:'drop'})
  // Same center with a quarter turn clears the middle desk by .16.
  await walk(7.1,0,Math.PI/2)
  a.send({type:'drop'})
  const {prop,index}=await both('prop')
  assert.equal(index,8)
  assert.ok(Math.abs(prop.x-8.3)<1e-6)
  assert.equal((await both('state')).user.hold,-1)
})

test('Spectators release seats and objects, cannot move props, and can return to play',{timeout:5000},async t=>{
  const {a,b,both,walk}=await pair(t)
  a.send({type:'prop',index:1,x:10,z:1.2,a:0})
  await both('prop')
  await walk(10,1.2)
  a.send({type:'sit'})
  const sitting=(await both('state')).user
  assert.equal(sitting.a,Math.PI)
  a.send({type:'spectate',value:true})
  const spectator=(await both('state')).user
  assert.equal(spectator.spectator,true)
  assert.equal(spectator.sitting,false)
  assert.ok(spectator.z>sitting.z)
  a.send({type:'state',x:0,z:0,a:0,spectator:false})
  for(const action of [{type:'prop',index:1,x:0,z:0,a:0},{type:'sit'},{type:'take',index:8},{type:'drop'}]){
    await rejected(a,action)
  }
  b.send({type:'prop',index:1,x:0,z:0,a:0})
  assert.equal((await both('prop')).index,1)
  a.send({type:'spectate',value:false})
  assert.deepEqual((await both('state')).user,{...spectator,spectator:false})
  a.send({type:'take',index:8})
  assert.equal((await both('state')).user.hold,8)
  a.send({type:'spectate',value:true})
  assert.equal((await both('state')).user.hold,-1)
  b.send({type:'state',x:10,z:2,a:0})
  await a.read('state')
  b.send({type:'take',index:8})
  assert.equal((await both('state')).user.hold,8)
})

test('Guests can move onto the stairs and lower floor below the stage, and room supports 10 players',{timeout:5000},async t=>{
  assert.equal(LIMIT,10)
  const {a,walk}=await pair(t)
  const stair=await walk(5.3,5.1,0)
  assert.equal(stair.x,5.3)
  assert.equal(stair.z,5.1)
  const lower=await walk(0,6.8,Math.PI)
  assert.equal(lower.x,0)
  assert.equal(lower.z,6.8)
  const aisle=await walk(5,10.5,0)
  assert.equal(aisle.x,1.2)
  assert.equal(aisle.z,10.5)
  await rejected(a,{type:'sit'})
  await rejected(a,{type:'take',index:4})
  const back=await walk(0,1.4,0)
  assert.equal(back.z,1.4)
})

test('Room player limit can be configured between 2 and 10 and enforced live',{timeout:5000},async t=>{
  const a=await client(t),b=await client(t),c=await client(t)
  a.send({type:'join',limit:3})
  const first=await a.read('welcome')
  assert.equal(first.limit,3)
  await b.join(first.code)
  await a.read('entered')
  a.send({type:'limit',limit:2})
  assert.equal((await a.read('limit')).limit,2)
  assert.equal((await b.read('limit')).limit,2)
  c.send({type:'join',code:first.code})
  assert.ok((await c.read('error')).message)
  a.send({type:'limit',limit:10})
  assert.equal((await a.read('limit')).limit,10)
  assert.equal((await b.read('limit')).limit,10)
  const third=await c.join(first.code)
  assert.equal(third.limit,10)
})

test('Ten concurrent players move smoothly and live prop drag commits cleanly',{timeout:8000},async t=>{
  const guests=[]
  const first=await client(t)
  const room=await first.join()
  guests.push(first)
  for(let i=1;i<10;i++){
    const g=await client(t)
    await g.join(room.code)
    guests.push(g)
  }
  const start=performance.now()
  for(let step=0;step<5;step++){
    for(let i=0;i<guests.length;i++){
      guests[i].send({type:'state',x:-4+i*.8+step*.05,z:-1+step*.1,a:step*.2})
    }
  }
  guests[0].send({type:'prop',index:0,x:1.5,z:0.5,a:0,live:true})
  guests[0].send({type:'prop',index:0,x:2.25,z:0.75,a:0})
  const observer=await client(t)
  guests[9].ws.close()
  await new Promise(r=>setTimeout(r,80))
  const joined=await observer.join(room.code)
  assert.equal(joined.props[0].x,2.25)
  assert.equal(joined.props[0].z,0.75)
  assert.ok(performance.now()-start<3000)
})

test('Guests can spawn up to 10 stools and 10 laptops, carry each other, and cast Easter-egg abilities',{timeout:8000},async t=>{
  const {a,b,both,walk}=await pair(t)
  // Spawn 9 extra stools (total 10), then 11th must be rejected
  for(let i=2;i<=10;i++){
    a.send({type:'spawn',kind:'stool'})
    const ev=await both('spawned')
    assert.equal(ev.prop.kind,'stool')
  }
  await rejected(a,{type:'spawn',kind:'stool'})
  // Spawn 9 extra laptops (total 10), then 11th must be rejected
  for(let i=2;i<=10;i++){
    a.send({type:'spawn',kind:'laptop'})
    const ev=await both('spawned')
    assert.equal(ev.prop.kind,'laptop')
  }
  await rejected(a,{type:'spawn',kind:'laptop'})

  // Carry another player and release
  await walk(-1.4,0.65,0)
  a.send({type:'carry'})
  const carrier=await both('state'),rider=await both('state')
  assert.equal(carrier.user.carry,rider.user.id)
  assert.equal(rider.user.carriedBy,carrier.user.id)
  b.send({type:'carry'})
  const releasedHost=await both('state'),releasedRider=await both('state')
  assert.equal(releasedHost.user.carry,'')
  assert.equal(releasedRider.user.carriedBy,'')

  // Easter-egg abilities: normal name cannot fire, 'Gun' can fire
  a.send({type:'ability',kind:'gun',x:0,z:0,a:0})
  a.send({type:'state',x:0,z:0,a:0,name:'Gun'})
  await b.read('state')
  a.send({type:'ability',kind:'gun',x:0,z:0,a:0})
  const shot=await both('ability')
  assert.equal(shot.kind,'gun')
})

test('Disconnected guest stays pale/offline during grace period and vanishes if not reconnected',{timeout:8000},async t=>{
  const srv=spawn(process.execPath,['server.js'],{
    cwd:new URL('../',import.meta.url),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',OFFLINE_GRACE_MS:'350'},
    stdio:['ignore','pipe','inherit'],windowsHide:true
  })
  t.after(()=>{if(srv.exitCode===null&&!srv.killed)srv.kill()})
  const [line]=await once(srv.stdout,'data',{signal:AbortSignal.timeout(5000)})
  const port=String(line).match(/localhost:(\d+)/)?.[1]
  const wsUrl='ws://127.0.0.1:'+port+'/room'
  async function mk(){
    const ws=new WebSocket(wsUrl)
    const inbox=on(ws,'message',{signal:t.signal})
    t.after(()=>ws.terminate())
    await once(ws,'open')
    return {
      ws,
      send(m){ws.send(JSON.stringify(m))},
      async read(type){const {value:[d]}=await inbox.next();const p=JSON.parse(d);assert.equal(p.type,type);return p}
    }
  }
  const a=await mk(),b=await mk()
  a.send({type:'join'})
  const first=await a.read('welcome')
  b.send({type:'join',code:first.code})
  const second=await b.read('welcome')
  await a.read('entered')
  b.ws.close()
  const ghost=await a.read('state')
  assert.equal(ghost.user.id,second.user.id)
  assert.equal(ghost.user.offline,true)
  const left=await a.read('left')
  assert.equal(left.id,second.user.id)
})
