import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const shapes=new Map(),paints=new Map()
function cached(key,fn){
  if(!shapes.has(key))shapes.set(key,fn())
  return shapes.get(key)
}
export const paint=color=>{
  if(color?.isMaterial)return color
  if(!paints.has(color))paints.set(color,new T.MeshStandardMaterial({color,roughness:0.8}))
  return paints.get(color)
}
export const flat=(color,opts={})=>new T.MeshBasicMaterial({color,...opts})
export function put(parent,obj,x=0,y=0,z=0){
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
export const group=(p,...pos)=>put(p,new T.Group(),...pos)
export const mesh=(p,g,c,...pos)=>put(p,new T.Mesh(g,paint(c)),...pos)
export function ball(p,c,x,y,z,w,h=w,d=w){
  const m=mesh(p,cached('sphere',()=>new T.SphereGeometry(1,20,14)),c,x,y,z)
  m.scale.set(w,h,d)
  return m
}
export function box(p,c,x,y,z,w,h,d,r=0){
  return mesh(p,cached([w,h,d,r].join(),()=>r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)),c,x,y,z)
}
export function tube(p,c,x,y,z,top,bot,h,n=24){
  return mesh(p,cached('t'+[top,bot,h,n].join(),()=>new T.CylinderGeometry(top,bot,h,n)),c,x,y,z)
}
export function line(p,c,points,r){
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  return mesh(p,new T.TubeGeometry(path,Math.max(12,points.length*3),r,7,false),c)
}
export function plane(p,c,x,y,z,w,h){
  return mesh(p,cached('p'+w+','+h,()=>new T.PlaneGeometry(w,h)),c,x,y,z)
}
export function texture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
let softCache=null
function softTex(){
  if(!softCache){
    softCache=texture(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64)
      for(const [u,a] of [[0,1],[0.28,0.66],[0.6,0.18],[1,0]])g.addColorStop(u,'rgba(255,255,255,'+a+')')
      c.fillStyle=g;c.fillRect(0,0,128,128)
    })
  }
  return softCache
}
export function glow(p,x,y,z,w,h,color,opacity,ground=false){
  const m=plane(p,flat(color,{map:softTex(),transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}),x,y,z,w,h)
  if(ground)m.rotation.x=-Math.PI/2
  return m
}
export function shadow(p,x,z,w,d,opacity=0.8){
  const m=plane(p,flat(0x2b0e23,{map:softTex(),transparent:true,opacity,depthWrite:false}),x,0.012,z,w,d)
  m.rotation.x=-Math.PI/2
  return m
}
// Batch static opaque scenery by material to keep draw calls independent of detail count.
export function batch(parent){
  const sets=new Map()
  parent.updateWorldMatrix(true,true)
  const inverse=parent.matrixWorld.clone().invert()
  parent.traverse(o=>{
    if(!o.isMesh||o.material.transparent||o.material.vertexColors)return
    if(!sets.has(o.material))sets.set(o.material,[])
    sets.get(o.material).push(o)
  })
  for(const [mat,objects] of sets){
    if(objects.length<2)continue
    const geos=objects.map(o=>{
      const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
      return geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld))
    })
    mesh(parent,mergeGeometries(geos),mat)
    for(const obj of objects)obj.removeFromParent()
  }
}
