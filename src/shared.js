export const LIMIT = 8
export const costumes = ['#ee743b','#4da8ac','#ad88db','#f5b93d','#dc5974','#6791dc','#84a653','#e8d7bb']
export const gestures = ['Netral','Melambai','Menunjuk','Terkejut','Membungkuk','Sedih','Merentang']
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
