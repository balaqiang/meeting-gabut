// Run only against a local emulator.
import {once,on} from 'node:events'
import {WebSocket} from 'ws'
import assert from 'node:assert/strict'
assert.match(process.env.FIREBASE_DATABASE_EMULATOR_HOST||'',/^(localhost|127\.0\.0\.1):\d+$/)
process.env.FIREBASE_PROJECT_ID='demo-lakon'
process.env.FIREBASE_DATABASE_URL='https://demo-lakon-default-rtdb.firebaseio.com'
const dbURL='http://'+process.env.FIREBASE_DATABASE_EMULATOR_HOST+'/lakon/rooms.json?ns=demo-lakon-default-rtdb'
for(const method of ['GET','PUT']){
  const res=await fetch(dbURL,{method,body:method==='PUT'?'{}':undefined})
  assert.ok([401,403].includes(res.status),'Direct anonymous '+method+' must be denied')
}
process.env.VERCEL='1'
const servers=[],clients=[]
async function instance(number){
  const {default:server}=await import('../api/room.js?instance='+number)
  servers.push(server)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return 'ws://127.0.0.1:'+server.address().port+'/api/room'
}
async function guest(url){
  const socket=new WebSocket(url,{origin:url.replace('ws:', 'http:').split('/api')[0]})
  clients.push(socket)
  const events=on(socket,'message',{signal:AbortSignal.timeout(20000)})
  await once(socket,'open')
  return {
    send(msg){socket.send(JSON.stringify(msg))},
    async read(type){
      const {value:[data]}=await events.next()
      const msg=JSON.parse(data)
      assert.equal(msg.type,type)
      return msg
    }
  }
}
try{
  const url1=await instance(1),url2=await instance(2)
  const a=await guest(url1),b=await guest(url2)
  a.send({type:'join'})
  const {code,token,user}=await a.read('welcome')
  b.send({type:'join',code})
  const second=await b.read('welcome')
  assert.equal(second.users[0].id,user.id)
  await a.read('entered')
  a.send({type:'state',x:8.5,z:0,a:Math.PI/2,pose:2})
  assert.equal((await b.read('state')).user.pose,2)
  a.send({type:'take',index:7})
  assert.equal((await b.read('state')).user.hold,7)
  await a.read('state')
  a.send({type:'state',x:0,z:1,a:0})
  await b.read('state')
  a.send({type:'drop'})
  assert.equal((await b.read('prop')).prop.x,0)
  await b.read('state')
  const rejoined=await guest(url2)
  rejoined.send({type:'join',code,token})
  const welcome=await rejoined.read('welcome')
  assert.equal(welcome.user.slot,user.slot)
  assert.equal(welcome.props[7].x,0)
  assert.equal(welcome.users.length,1)
  await b.read('left');await b.read('entered')
  b.send({type:'spectate',value:true})
  assert.equal((await rejoined.read('state')).user.spectator,true)
  console.log('PASS — two Vercel endpoints, locked Firebase rules, table, spectator and reconnect')
}finally{
  for(const ws of clients)ws.terminate()
  for(const server of servers)server.close()
  const {getApps,deleteApp}=await import('firebase-admin/app')
  await new Promise(resolve=>setTimeout(resolve,500))
  await Promise.all(getApps().map(app=>deleteApp(app)))
}
