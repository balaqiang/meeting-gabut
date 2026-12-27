import {randomUUID} from 'node:crypto'
import {LIMIT,costumes,gestures,furniture,position,playerPosition,guestName,distance,placement,seatPose,standPose,isTable,isDownstairs} from './src/shared.js'

const validPosition = p=>[p?.x,p?.z,p?.a].every(Number.isFinite)
const validIndex = (array,n)=>Number.isInteger(n)&&n>=0&&n<array.length
const clampLimit = (n,min=2)=>Number.isInteger(n)?Math.min(LIMIT,Math.max(min,n)):LIMIT
const starts=[0,-1.7,1.7,-3.3,3.3,-1.6,1.6,0,-3.2,3.2]

export function applyState(user,m){
  if(user.spectator||!validPosition(m))return false
  if(!user.sitting)Object.assign(user,playerPosition(m,user.hold))
  if(validIndex(gestures,m.pose))user.pose=m.pose
  if(validIndex(costumes,m.color))user.color=m.color
  if(validIndex([0,1,2],m.hair))user.hair=m.hair
  if(typeof m.name==='string')user.name=guestName(m.name)||user.name
  return true
}

function act(room,user,m,emit){
  const id=user.id
  const notice=message=>emit({type:'notice',message},{to:id})
  const publish=player=>emit({type:'state',user:player})
  function move(index,point){
    const prop=room.props[index]
    Object.assign(prop,position(point))
    if(index===5)Object.assign(prop,{onTable:point.onTable,table:point.table})
    emit({type:'prop',index,prop})
  }
  function seated(){
    for(const {user:player} of room.users)if(player.sitting)return player
  }
  function interact({type,index}){
    const props=room.props
    if(type==='sit'){
      if(user.sitting){
        Object.assign(user,standPose(props),{sitting:false})
      }else{
        if(user.hold!==-1)return notice('Letakkan benda sebelum duduk.')
        if(seated())return notice('Bangku sudah ditempati.')
        if(distance(user,props[1])>1.55)return notice('Dekati bangku untuk duduk.')
        Object.assign(user,seatPose(props),{sitting:true})
      }
    }else if(type==='take'){
      if(!isTable(index) && index!==5)return notice('Pilih meja atau laptop.')
      if(user.sitting)return notice('Berdiri dahulu untuk mengangkat benda.')
      if(user.hold!==-1)return notice('Letakkan benda yang sedang dibawa.')
      if(distance(user,props[index])>2.15)return notice('Dekati benda untuk mengangkatnya.')
      const attached=props[5].table
      for(const {user:other} of room.users){
        if(other.hold===-1)continue
        if(other.hold===index || (index===5 && other.hold===attached) || (other.hold===5 && index===attached)){
          return notice('Benda sedang dibawa pemain lain.')
        }
      }
      // Holds belong to a guest, so leaving automatically releases the item
      // at its last committed position, including any laptop on the table.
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
        if(props[5].table===user.hold)move(5,{...point,onTable:true,table:user.hold})
        const sitter=seated()
        if(sitter){
          Object.assign(sitter,seatPose(props))
          publish(sitter)
        }
      }
      user.hold=-1
    }
    publish(user)
  }

  if(m.type==='spectate' && typeof m.value==='boolean'){
    if(m.value){
      if(user.sitting)Object.assign(user,standPose(room.props))
      Object.assign(user,{hold:-1,sitting:false,pose:0})
    }
    user.spectator=m.value
    publish(user)
  }else if(user.spectator){
    if(['sit','take','drop','prop'].includes(m.type))notice('Kembali ke panggung untuk menggunakan properti.')
  }else if(m.type==='sit'||m.type==='take'||m.type==='drop'){
    if(isDownstairs(user.z))return notice('Naik ke panggung untuk menggunakan properti.')
    interact(m)
  }else if(m.type==='state' && validPosition(m)){
    if(applyState(user,m))emit({type:'state',user},{except:id})
  }else if(m.type==='limit' && Number.isInteger(m.limit)){
    const min=Math.max(2,room.users.length)
    room.limit=clampLimit(m.limit,min)
    emit({type:'limit',limit:room.limit})
  }else if(m.type==='prop' && validPosition(m) && validIndex(room.props,m.index)){
    if(m.index>=4)return notice('Angkat benda ini untuk memindahkannya.')
    if(m.index===1 && seated())return notice('Bangku sedang ditempati.')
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
  const room=current||{users:[],props:structuredClone(furniture),limit:clampLimit(m?.limit)}
  room.limit=clampLimit(room.limit)
  const emit=(packet,target={})=>events.push({packet,...target})
  // Expire abandoned guests if their instance shut down without a close event.
  room.users=room.users.filter(entry=>{
    if(now-entry.seen<70000)return true
    emit({type:'left',id:entry.user.id})
    emit({type:'expired'},{to:entry.user.id})
    return false
  })
  const entry=room.users.find(item=>item.user.id===id ||
    (joining && typeof m.token==='string' && item.token===m.token))
  if(joining){
    if(!entry && room.users.length>=room.limit)return {room,events,result:'full'}
    if(entry){
      const prior=entry.user.id
      room.users.splice(room.users.indexOf(entry),1)
      emit({type:'left',id:prior},{except:prior})
      if(prior!==id)emit({type:'expired'},{to:prior})
    }
    const users=room.users.map(item=>item.user)
    const slot=entry?.user.slot??starts.findIndex((_,i)=>!users.some(p=>p.slot===i))
    const user={id,slot,x:starts[slot],z:slot<5?0.65:2.2,a:0,pose:0,color:slot,hair:slot%3,name:'Tamu '+(slot+1),hold:-1,sitting:false,spectator:false}
    const token=randomUUID()
    room.users.push({user,token,seen:now})
    emit({type:'welcome',code,user,users,props:room.props,token,limit:room.limit},{to:id})
    emit({type:'entered',user},{except:id})
  }else if(!entry){
    return {room,events,result:'missing'}
  }else if(action==='leave'){
    room.users.splice(room.users.indexOf(entry),1)
    emit({type:'left',id},{except:id})
  }else{
    entry.seen=now
    if(action==='message')act(room,entry.user,m,emit)
  }
  return {room,events,result:'ok'}
}
