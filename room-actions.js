import {randomUUID} from 'node:crypto'
import {LIMIT,MAX_STOOLS,MAX_LAPTOPS,validVenue,costumes,hairs,accessories,tones,gestures,furniture,position,playerPosition,stepMove,guestName,distance,placement,seatPose,standPose,findSpawnPoint,isTable,isStool,isLaptop,isMovableDecor,stoolIndices,laptopIndices,isDownstairs} from './src/shared.js'

const validPosition = p=>[p?.x,p?.z,p?.a].every(Number.isFinite)
const validIndex = (array,n)=>Number.isInteger(n)&&n>=0&&n<array.length
const clampLimit = (n,min=2)=>Number.isInteger(n)?Math.min(LIMIT,Math.max(min,n)):LIMIT
const starts=[0,-1.7,1.7,-3.3,3.3,-1.6,1.6,0,-3.2,3.2]
const offlineGrace = ()=>{
  const raw=process.env.OFFLINE_GRACE_MS
  if(raw===undefined)return 10000
  const n=Number.parseInt(raw,10)
  return Number.isFinite(n)&&n>=0?n:10000
}

export function applyState(user,m){
  if(user.spectator||user.offline||!validPosition(m))return false
  if(!user.sitting&&!user.carriedBy)Object.assign(user,playerPosition(m,user.hold))
  if(validIndex(gestures,m.pose))user.pose=m.pose
  if(validIndex(costumes,m.color))user.color=m.color
  if(validIndex(hairs,m.hair))user.hair=m.hair
  if(validIndex(accessories,m.acc))user.acc=m.acc
  if(validIndex(tones,m.tone))user.tone=m.tone
  if(typeof m.name==='string')user.name=guestName(m.name)||user.name
  return true
}

function releaseCarry(room,user,emit){
  const publish=player=>emit({type:'state',user:player})
  if(user.carry){
    const rider=room.users.find(e=>e.user.id===user.carry)?.user
    user.carry=''
    if(rider){
      rider.carriedBy=''
      const drop=stepMove(user,{x:user.x+.85*Math.sin(user.a),z:user.z+.85*Math.cos(user.a),a:user.a},-1)
      Object.assign(rider,drop)
      publish(rider)
    }
    publish(user)
  }
  if(user.carriedBy){
    const carrier=room.users.find(e=>e.user.id===user.carriedBy)?.user
    user.carriedBy=''
    if(carrier){
      carrier.carry=''
      const drop=stepMove(carrier,{x:carrier.x+.85*Math.sin(carrier.a),z:carrier.z+.85*Math.cos(carrier.a),a:carrier.a},-1)
      Object.assign(user,drop)
      publish(carrier)
    }
    publish(user)
  }
}

function act(room,user,m,emit){
  const id=user.id
  const notice=message=>emit({type:'notice',message},{to:id})
  const publish=player=>emit({type:'state',user:player})
  function move(index,point){
    const prop=room.props[index]
    Object.assign(prop,position(point))
    if(isLaptop(index,room.props))Object.assign(prop,{onTable:point.onTable,table:point.table})
    emit({type:'prop',index,prop})
  }
  function sitterOn(seatIndex){
    for(const {user:player} of room.users)if(player.sitting&&(player.seat??1)===seatIndex)return player
  }
  function interact({type,index}){
    const props=room.props
    if(type==='sit'){
      if(user.sitting){
        Object.assign(user,standPose(props,user.seat??1),{sitting:false,seat:-1})
      }else{
        if(user.hold!==-1)return notice('Letakkan benda sebelum duduk.')
        if(user.carry||user.carriedBy)return notice('Turunkan gendongan sebelum duduk.')
        const stools=stoolIndices(props)
        let nearest=-1,best=Infinity
        for(const s of stools){
          const d=distance(user,props[s])
          if(d<best){best=d;nearest=s}
        }
        if(nearest<0||best>1.55)return notice('Dekati bangku untuk duduk.')
        if(sitterOn(nearest))return notice('Bangku sudah ditempati.')
        Object.assign(user,seatPose(props,nearest),{sitting:true,seat:nearest})
      }
    }else if(type==='take'){
      if(!isTable(index) && !isLaptop(index,props))return notice('Pilih meja atau laptop.')
      if(user.sitting)return notice('Berdiri dahulu untuk mengangkat benda.')
      if(user.hold!==-1)return notice('Letakkan benda yang sedang dibawa.')
      if(user.carry||user.carriedBy)return notice('Turunkan gendongan dahulu.')
      if(distance(user,props[index])>2.15)return notice('Dekati benda untuk mengangkatnya.')
      const laptopIndex=isLaptop(index,props)?index:-1
      const attachedTable=laptopIndex>=0?props[laptopIndex].table:-1
      const ridersOnTable=isTable(index)?laptopIndices(props).filter(li=>props[li].onTable&&props[li].table===index):[]
      for(const {user:other} of room.users){
        if(other.hold===-1)continue
        if(other.hold===index || (attachedTable>=0 && other.hold===attachedTable) || ridersOnTable.includes(other.hold)){
          return notice('Benda sedang dibawa pemain lain.')
        }
      }
      user.hold=index
    }else{
      if(user.hold===-1)return notice('Tidak ada benda yang dibawa.')
      const point=placement(user,props,user.hold)
      if(!point.valid)return notice('Cari tempat kosong di panggung atau area samping.')
      if(point.onTable){
        for(const {user:other} of room.users){
          if(other.hold===point.table)return notice('Tunggu sampai meja diletakkan.')
        }
      }
      move(user.hold,point)
      if(isTable(user.hold)){
        for(const li of laptopIndices(props)){
          if(props[li].table===user.hold)move(li,{...point,onTable:true,table:user.hold})
        }
        for(const {user:sitter} of room.users){
          if(sitter.sitting){
            Object.assign(sitter,seatPose(props,sitter.seat??1))
            publish(sitter)
          }
        }
      }
      user.hold=-1
    }
    publish(user)
  }

  if(m.type==='spectate' && typeof m.value==='boolean'){
    if(m.value){
      releaseCarry(room,user,emit)
      if(user.sitting)Object.assign(user,standPose(room.props,user.seat??1))
      Object.assign(user,{hold:-1,sitting:false,seat:-1,pose:0})
    }
    user.spectator=m.value
    publish(user)
  }else if(user.spectator){
    if(['sit','take','drop','prop','spawn','carry'].includes(m.type))notice('Kembali ke panggung untuk menggunakan properti.')
  }else if(m.type==='carry'){
    if(user.carriedBy||user.carry){
      releaseCarry(room,user,emit)
      return
    }
    if(user.sitting)return notice('Berdiri dahulu untuk menggendong.')
    if(user.hold!==-1)return notice('Letakkan benda sebelum menggendong.')
    let target=null,best=Infinity
    for(const {user:other} of room.users){
      if(other.id===id||other.spectator||other.offline||other.sitting||other.hold!==-1||other.carry||other.carriedBy)continue
      if(m.targetId && other.id!==m.targetId)continue
      const d=distance(user,other)
      if(d<=2.6 && d<best){best=d;target=other}
    }
    if(!target)return notice('Dekati pemain lain untuk menggendong.')
    user.carry=target.id
    target.carriedBy=id
    target.pose=0
    publish(user)
    publish(target)
  }else if(m.type==='spawn' && (m.kind==='stool'||m.kind==='laptop')){
    const isS=m.kind==='stool'
    const currentCount=isS?stoolIndices(room.props).length:laptopIndices(room.props).length
    const max=isS?MAX_STOOLS:MAX_LAPTOPS
    if(currentCount>=max)return notice((isS?'Bangku':'Laptop')+' sudah mencapai batas maksimal ('+max+').')
    const pt=findSpawnPoint(user,room.props,m.kind)
    const prop=isS
      ?{name:'Bangku '+(currentCount+1),kind:'stool',...pt}
      :{name:'Laptop '+(currentCount+1),kind:'laptop',...pt,onTable:false,table:-1}
    const index=room.props.length
    room.props.push(prop)
    emit({type:'spawned',index,prop})
  }else if(m.type==='sit'||m.type==='take'||m.type==='drop'){
    if(isDownstairs(user.z))return notice('Naik ke panggung untuk menggunakan properti.')
    interact(m)
  }else if(m.type==='state' && validPosition(m)){
    if(applyState(user,m))emit({type:'state',user},{except:id})
  }else if(m.type==='limit' && Number.isInteger(m.limit)){
    const min=Math.max(2,room.users.length)
    room.limit=clampLimit(m.limit,min)
    emit({type:'limit',limit:room.limit})
  }else if(m.type==='venue' && typeof m.venue==='string'){
    if(room.ownerId && room.ownerId!==id)return notice('Hanya pemilik ruang yang dapat mengganti lokasi teater.')
    room.venue=validVenue(m.venue)
    emit({type:'venue',venue:room.venue})
  }else if(m.type==='prop' && validPosition(m) && validIndex(room.props,m.index)){
    if(!isMovableDecor(m.index,room.props))return notice('Angkat benda ini untuk memindahkannya.')
    if(isStool(m.index,room.props) && sitterOn(m.index))return notice('Bangku sedang ditempati.')
    move(m.index,m)
  }
}

// All room rules run here for both storage backends. The callback may be
// retried against a newer database snapshot, so it never touches a socket.
export function changeRoom(current,code,id,action,m){
  const joining=action==='join'||action==='create'
  if(action==='create' && current)return {result:'collision'}
  if(!current && action!=='create')return {result:'missing'}
  const now=Date.now(),events=[]
  const grace=offlineGrace()
  const room=current||{users:[],props:structuredClone(furniture),limit:clampLimit(m?.limit),venue:validVenue(m?.venue),ownerId:id}
  room.limit=clampLimit(room.limit)
  room.venue=validVenue(room.venue)
  const emit=(packet,target={})=>events.push({packet,...target})
  function ensureOwner(){
    const activeOwner=room.users.find(e=>e.user.id===room.ownerId&&!e.user.offline)
    if(activeOwner)return
    const next=room.users.find(e=>!e.user.offline)||room.users[0]
    const nextId=next?.user.id||''
    if(nextId&&nextId!==room.ownerId){
      room.ownerId=nextId
      emit({type:'owner',ownerId:room.ownerId})
    }
  }
  // Expire only disconnected ghosts whose reconnect grace window elapsed.
  // Never kick actively connected WebSocket clients just for standing still.
  const activeIds=m?.activeIds instanceof Set?m.activeIds:null
  const removed=[]
  room.users=room.users.filter(entry=>{
    const ghostExpired=entry.offlineAt && (now-entry.offlineAt>=grace)
    const orphaned=!entry.offlineAt && activeIds && !activeIds.has(entry.user.id)
    if(!ghostExpired && !orphaned)return true
    removed.push(entry.user)
    return false
  })
  for(const gone of removed){
    releaseCarry(room,gone,emit)
    emit({type:'left',id:gone.id},{except:gone.id})
    emit({type:'expired'},{to:gone.id})
  }
  if(removed.length)ensureOwner()
  if(action==='expire'){
    return {room,events,result:'ok'}
  }
  const entry=room.users.find(item=>item.user.id===id ||
    (joining && typeof m.token==='string' && item.token===m.token))
  if(joining){
    if(!entry && room.users.length>=room.limit)return {room,events,result:'full'}
    const priorUser=entry?.user
    if(entry){
      const prior=entry.user.id
      releaseCarry(room,entry.user,emit)
      room.users.splice(room.users.indexOf(entry),1)
      emit({type:'left',id:prior},{except:id})
      if(prior!==id)emit({type:'expired'},{to:prior})
    }
    const users=room.users.map(item=>item.user)
    const slot=priorUser?.slot??starts.findIndex((_,i)=>!users.some(p=>p.slot===i))
    const revived=!!priorUser?.offline
    const user=revived
      ?{...priorUser,id,offline:false,hold:-1,sitting:false,seat:-1,carry:'',carriedBy:'',ping:0}
      :{id,slot,x:starts[slot],z:slot<5?0.65:2.2,a:0,pose:0,color:slot,hair:slot%hairs.length,acc:slot%accessories.length,tone:slot%tones.length,name:'Tamu '+(slot+1),hold:-1,sitting:false,seat:-1,spectator:false,offline:false,carry:'',carriedBy:'',ping:0}
    const token=randomUUID()
    room.users.push({user,token,seen:now})
    if(!room.ownerId||!room.users.some(e=>e.user.id===room.ownerId&&!e.user.offline))room.ownerId=id
    emit({type:'welcome',code,user,users,props:room.props,token,limit:room.limit,venue:room.venue,ownerId:room.ownerId},{to:id})
    emit({type:'entered',user},{except:id})
  }else if(!entry){
    return {room,events,result:'missing'}
  }else if(action==='leave'){
    const u=entry.user
    releaseCarry(room,u,emit)
    if(u.sitting)Object.assign(u,standPose(room.props,u.seat??1))
    Object.assign(u,{hold:-1,sitting:false,seat:-1,pose:0})
    if(grace>0 && !u.offline){
      u.offline=true
      entry.offlineAt=now
      emit({type:'state',user:u},{except:id})
      ensureOwner()
      return {room,events,result:'offline'}
    }
    room.users.splice(room.users.indexOf(entry),1)
    emit({type:'left',id},{except:id})
    ensureOwner()
  }else{
    entry.seen=now
    if(action==='message')act(room,entry.user,m,emit)
  }
  return {room,events,result:'ok'}
}
