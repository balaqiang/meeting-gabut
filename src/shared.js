export const LIMIT = 10
export const LOWER_Y = -1.83
export const costumes = ['#ee743b','#4da8ac','#ad88db','#f5b93d','#dc5974','#6791dc','#84a653','#e8d7bb','#38b27c','#e083b8']
export const gestures = ['Netral','Melambai','Menunjuk','Terkejut','Membungkuk','Sedih','Merentang','Tepuk tangan','Menari','Sorak','Hormat','Mikir','Hati','Senam','Lari tempat','Joget','Meditasi']
export const furniture = [
  {name:'Tanaman', x:-5.45,z:-1.85,a:0},
  {name:'Bangku', x:-3.95,z:-.35,a:0},
  {name:'Kursi', x:4.05,z:-1.4,a:-0.45},
  {name:'Lampu', x:5.45,z:-2.1,a:0},
  {name:'Meja 1', x:-3.95,z:-1.55,a:0},
  {name:'Laptop', x:-3.95,z:-1.55,a:0,onTable:true,table:4},
  {name:'Meja 2', x:10,z:-2.5,a:0},
  {name:'Meja 3', x:10,z:0,a:0},
  {name:'Meja 4', x:10,z:2.5,a:0}
]
export const tables=[4,6,7,8]
export const isTable=i=>tables.includes(i)
export const clamp = (v,min,max)=>Math.min(max, Math.max(min,v))
export const position = ({x,z,a})=>({x:clamp(x,-6,12.3),z:clamp(z,-3.2,3.2),a:a%(Math.PI*2)})
export const inStairLane = x => Math.abs(x)>=4.6 && Math.abs(x)<=6
export const isDownstairs = z => z>=4.75
export function floorY(x,z){
  if(z<=4.3)return 0
  if(z>=6)return LOWER_Y
  if(Math.abs(x)>=4.55)return LOWER_Y*clamp((z-4.3)/1.7,0,1)
  return z>=4.75?LOWER_Y:0
}
export function playerPosition({x,z,a},hold=-1){
  const angle=a%(Math.PI*2)
  if(hold>=0||z<=3.2)return {x:clamp(x,-6,12.3),z:clamp(z,-3.2,3.2),a:angle}
  if(z>9.2)return {x:clamp(x,-1.2,1.2),z:clamp(z,9.2,11.5),a:angle}
  if(z>=6)return {x:clamp(x,-7.5,7.5),z:clamp(z,6,9.2),a:angle}
  if(inStairLane(x))return {x,z:clamp(z,3.2,6),a:angle}
  if(Math.abs(x)<4.6){
    if(z>=4.75)return {x:clamp(x,-4.55,4.55),z:clamp(z,4.75,6),a:angle}
    return {x:clamp(x,-4.55,4.55),z:z<3.95?3.2:4.75,a:angle}
  }
  return {x:clamp(x,-6,12.3),z:3.2,a:angle}
}
export function stepMove(from,to,hold=-1){
  let {x,z,a}=to
  if(hold>=0)return position({x,z,a})
  const onLower=from.z>=4.75&&Math.abs(from.x)<4.6
  const onStair=from.z>4.3&&from.z<5.9&&inStairLane(from.x)
  const onStage=from.z<=3.25
  if(onStage&&z>3.2&&!inStairLane(x))z=3.2
  if(onLower&&z<4.75)z=4.75
  if(onLower&&z<5.9&&Math.abs(x)>=4.6)x=Math.sign(x)*4.55
  if(onStair){
    const side=Math.sign(from.x)||1
    x=clamp(x,side>0?4.62:-5.98,side>0?5.98:-4.62)
  }
  if(from.z>9.2&&Math.abs(x)>1.2)x=Math.sign(x)*1.2
  if(from.z<=9.2&&z>9.2&&Math.abs(x)>1.2)z=9.2
  return playerPosition({x,z,a},hold)
}
export const guestName = name => String(name||'').replace(/[^\p{L}\p{M}\p{N} ._-]/gu,'').trim().slice(0,18)

export const distance = (a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const nearestTable=(point,props)=>tables.reduce((best,i)=>
  distance(point,props[i])<distance(point,props[best])?i:best)
export function seatPose(props){
  const {x,z}=props[1],table=props[nearestTable(props[1],props)]
  return {x,z,a:Math.atan2(table.x-x,table.z-z)}
}

const radii=[.43,.45,.83,.32,null,.35]
const inBounds=({x,z})=>x>=-6 && x<=12.3 && Math.abs(z)<=3.2
// A tabletop measures 2 by 1.08. Compare both rectangles on all four
// face normals, with the same rotation about Y as the rendered desks.
const projection=(p,q,angle)=>Math.abs((p.x-q.x)*Math.cos(angle)-(p.z-q.z)*Math.sin(angle))
const halfExtent=angle=>Math.abs(Math.cos(angle))+.54*Math.abs(Math.sin(angle))
function desksClear(p,q){
  return [p.a,p.a+Math.PI/2,q.a,q.a+Math.PI/2].some(axis=>
    projection(p,q,axis)>=halfExtent(axis-p.a)+halfExtent(axis-q.a)-1e-8)
}
function clearsDesk(desk,point,radius){
  const dx=Math.max(0,projection(desk,point,desk.a)-1)
  const dz=Math.max(0,projection(desk,point,desk.a+Math.PI/2)-.54)
  return Math.hypot(dx,dz)>=radius
}
function clearCircle(point,radius,prop,i){
  return isTable(i)?clearsDesk(prop,point,radius):distance(point,prop)>=radius+radii[i]
}
export function standPose(props){
  const {x,z,a}=seatPose(props)
  const table=props[nearestTable(props[1],props)]
  // Step back or sideways without walking into scenery at the stage edge.
  let fallback
  for(const turn of [0,1,-1,2,-2,3,-3,4]){
    const angle=a+turn*Math.PI/4
    const point={x:x-.85*Math.sin(angle),z:z-.85*Math.cos(angle)}
    if(!inBounds(point))continue
    point.a=Math.atan2(table.x-point.x,table.z-point.z)
    fallback??=point
    if(props.every((p,i)=>clearCircle(point,.36,p,i)))return point
  }
  return fallback
}

// The preview and server use the same drop location and clearance rules.
export function placement(user,props,index){
  const laptop=index===5,reach=laptop?.9:1.2
  const point={x:user.x+reach*Math.sin(user.a),z:user.z+reach*Math.cos(user.a),a:Math.atan2(-Math.sin(user.a),-Math.cos(user.a))}
  if(laptop){
    const table=nearestTable(point,props)
    if(distance(point,props[table])<=.85)return {...position(props[table]),valid:true,onTable:true,table}
  }
  const valid=inBounds(point) && props.every((other,i)=>{
    if(i===index || (i===5 && other.onTable))return true
    if(laptop)return clearCircle(point,radii[5],other,i)
    return isTable(i)?desksClear(point,other):clearsDesk(point,other,radii[i])
  })
  return {...point,valid,onTable:false,table:-1}
}
