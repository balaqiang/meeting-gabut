import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {stage} from './stage.js'
import {performer,angleDelta} from './actor.js'
import {mesh,flat,box,group} from './shapes.js'
import {clamp,position,playerPosition,stepMove,floorY,LOWER_Y,isDownstairs,furniture,placement,costumes} from './shared.js'

export function world({change,moveProp,dragState,select,close}){
  const canvas=document.querySelector('#stage')
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.1,80)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const {models,dust,top,right,wing,hall}=stage(scene)
  const orbit=new OrbitControls(camera,canvas)
  orbit.enabled=false
  orbit.enableDamping=true
  orbit.dampingFactor=.15
  orbit.minDistance=1.6;orbit.maxDistance=26
  orbit.maxPolarAngle=Math.PI*.56
  orbit.screenSpacePanning=false
  orbit.maxTargetRadius=14
  const actors=new Map(),keys=new Set()
  const hint=document.querySelector('#footprint')
  const guide=group(scene),border=flat('#62ffb5',{depthTest:false,transparent:true})
  for(const s of [-1,1]){
    box(guide,border,0,0,.5*s,1,.014,.04).renderOrder=10
    box(guide,border,.5*s,0,0,.023,.014,1).renderOrder=10
  }
  const fill=flat('#62ffb5',{depthTest:false,transparent:true,opacity:.14})
  box(guide,fill,0,0,0,1,.01,1).renderOrder=9
  function furnitureFrame(dt){
    const propMix=1-Math.exp(-dt*16)
    models.forEach((model,i)=>{
      const prop=props[i]
      const ty=i===5&&prop.onTable?1.124:0
      if((drag&&chosen===i)||!propInit){
        model.position.set(prop.x,ty,prop.z)
        model.rotation.y=prop.a
      }else{
        model.position.x+=(prop.x-model.position.x)*propMix
        model.position.y=ty
        model.position.z+=(prop.z-model.position.z)*propMix
        model.rotation.y+=angleDelta(model.rotation.y,prop.a)*propMix
      }
    })
    propInit=true
    guide.visible=false
    for(const {user,actor,local} of actors.values()){
      const i=user.hold
      if(i<4||user.spectator)continue
      const {x,z}=actor.root.position,a=actor.root.rotation.y
      const point=placement({x,z,a},props,i)
      const model=models[i],reach=i!==5?1.2:.9
      model.position.set(x+Math.sin(a)*reach,i!==5?.11:1.14,z+Math.cos(a)*reach)
      model.rotation.y=a+Math.PI
      if(props[5].table===i){
        models[5].position.copy(model.position)
        models[5].position.y+=1.124
        models[5].rotation.y=model.rotation.y
      }
      if(!local)continue
      guide.visible=true
      guide.position.set(point.x,point.onTable?1.15:.025,point.z)
      guide.rotation.y=point.a
      guide.scale.set(i!==5?2.08:.97,1,i!==5?1.18:.62)
      border.color.set(point.valid?'#62ffb5':'#ff4b46')
      fill.color.copy(border.color)
      hint.dataset.valid=point.valid
      const message=point.valid?(point.onTable?'✓ Di atas meja':'✓ Posisi tersedia'):'Geser ke tempat kosong'
      if(hint.textContent!==message)hint.textContent=message
    }
    for(const model of models)model.visible=wing.visible||model.position.x<=7.5
    hint.hidden=!guide.visible
  }
  const marker=mesh(scene,new T.RingGeometry(.96,1,56),flat('#ffda78'),0,.026,0)
  marker.rotation.x=-Math.PI/2
  const cursor=mesh(scene,new T.RingGeometry(.132,.165,32),flat('#ffe9ab'),0,.03,0)
  cursor.rotation.x=-Math.PI/2
  let me,target,route=[],chosen=-1,view=0,drag,joyX=0,joyZ=0,props=structuredClone(furniture),propInit=false
  let last=performance.now(),fps=60,frames=0,elapsed=0,pixelRatio=Math.min(devicePixelRatio,1.5),viewW=innerWidth,viewH=innerHeight
  const isSpectatorView=v=>v===3||v===4
  function planRoute(dest){
    if(!me)return
    const clean=playerPosition({x:dest.x,z:dest.z,a:0},me.hold)
    const fromLower=isDownstairs(me.z),toLower=isDownstairs(clean.z)
    if(fromLower!==toLower){
      const sx=me.x<0?-5.3:5.3
      route=toLower
        ?[{x:sx,z:3.1},{x:sx,z:6.3},clean]
        :[{x:sx,z:6.3},{x:sx,z:3.1},clean]
    }else route=[clean]
    target=route.shift()
  }
  function add(user,local=false){
    if(local)me=user
    const actor=performer(scene,user,local)
    const tag=document.createElement('div')
    tag.className='tag'+(local?' self':'')
    document.querySelector('#labels').append(tag)
    actors.set(user.id,{actor,tag,user,local,last:{},sx:NaN,sy:NaN,hidden:null})
  }
  function remove(id){
    const entry=actors.get(id)
    if(!entry)return
    entry.actor.dispose()
    entry.tag.remove()
    actors.delete(id)
  }
  function reset(user,others,items){
    for(const id of actors.keys())remove(id)
    target=drag=null;route=[];chosen=-1;props=items;propInit=false
    add(user,true)
    others.forEach(u=>add(u))
  }
  function resize(){
    viewW=innerWidth;viewH=innerHeight
    camera.aspect=viewW/viewH
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(viewW,viewH,false)
  }
  resize()
  window.addEventListener('resize',resize)
  let fppPitch=-.12,tppPitch=-.26,look=null,tppDist=4.5,tppActualDist=4.5
  function tppCameraPos(tx,ty,tz,yaw,tp,dist,downstairs){
    const dx=-Math.sin(yaw)*Math.cos(tp)
    const dy=-Math.sin(tp)
    const dz=-Math.cos(yaw)*Math.cos(tp)
    let d=dist
    const minZ=downstairs?4.6:-4.15,maxZ=15.5
    const minX=downstairs?-11.2:-6.7,maxX=13.2
    if(dz< -1e-4)d=Math.min(d,Math.max(.5,(minZ-tz)/dz))
    if(dz>1e-4)d=Math.min(d,Math.max(.5,(maxZ-tz)/dz))
    if(dx< -1e-4)d=Math.min(d,Math.max(.5,(minX-tx)/dx))
    if(dx>1e-4)d=Math.min(d,Math.max(.5,(maxX-tx)/dx))
    d=clamp(d,.55,dist)
    let cx=tx+dx*d,cy=ty+dy*d,cz=tz+dz*d
    const minCamY=floorY(clamp(cx,-7.5,12.3),clamp(cz,-3.2,11.5))+.42
    if(cy<minCamY)cy=minCamY
    return {cx,cy,cz,d}
  }
  function placeCamera(){
    const aspect=camera.aspect,portrait=aspect<.9
    const focus=props[chosen]||me||{x:0,z:0}
    const first=view===1,overhead=view===2,audience=view===3,free=view===4,tpp=view===5
    let camHintX=focus.x
    if(tpp&&me){
      const baseY=floorY(me.x,me.z)
      const tp=clamp(tppPitch,-.72,.18)
      const ty=baseY+(me.sitting?1.95:1.82)
      const pos=tppCameraPos(me.x,ty,me.z,me.a,tp,tppDist,isDownstairs(me.z))
      camHintX=pos.cx
    }
    const showWing=free||(!audience&&focus.z<=4.3&&(focus.x>4.8||(tpp&&camHintX>5.8)))
    right.visible=!showWing
    top.visible=!free&&!overhead&&!first&&!tpp
    wing.visible=showWing
    hall.visible=first||tpp||free
    camera.up.set(0,1,0)
    if(free){
      camera.rotation.order='XYZ'
      orbit.update()
      camera.updateMatrixWorld()
      return
    }
    if((first||tpp)&&me){
      const baseY=floorY(me.x,me.z)
      if(first){
        tppActualDist=tppDist
        const y=baseY+(me.sitting?2.05:1.93)
        camera.position.set(me.x,y,me.z)
        camera.rotation.order='YXZ'
        camera.rotation.set(me.sitting?-.35:fppPitch,me.a+Math.PI,0)
        camera.fov=portrait?90:74
      }else{
        const tp=clamp(tppPitch,-.72,.18)
        const ty=baseY+(me.sitting?1.95:1.82)
        const {cx,cy,cz,d}=tppCameraPos(me.x,ty,me.z,me.a,tp,tppDist,isDownstairs(me.z))
        tppActualDist=d
        camera.rotation.order='XYZ'
        camera.position.set(cx,cy,cz)
        camera.lookAt(me.x+Math.sin(me.a)*.75,ty,me.z+Math.cos(me.a)*.75)
        camera.fov=portrait?72:60
      }
    }else{
      tppActualDist=tppDist
      camera.rotation.order='XYZ'
      const downMix=audience?0:clamp((focus.z-4.3)/1.7,0,1)
      const pan=audience?0:portrait?focus.x:Math.max(focus.x*clamp(1.24-aspect,0,.48),(focus.x-3.2)*1.19)
      const y=overhead?14:audience?3.4:T.MathUtils.lerp(5.15,3.95,downMix)
      const z=overhead?7+downMix*4.8:audience?13.4:T.MathUtils.lerp(15.4,17.4,downMix)
      const center=overhead?.1-downMix*1.4:audience?1.86:T.MathUtils.lerp(portrait?1.37:1.93,.15,downMix)
      const centerZ=overhead?downMix*4.2:audience?0:downMix*4.3
      camera.position.set(pan,y,z)
      camera.lookAt(pan,center,centerZ)
      const height=overhead?Math.max(11,Math.min(19,15/aspect)):audience?Math.max(9.7,16.5/aspect):Math.max(9.6,Math.min(13.4,16.55/aspect))
      camera.fov=2*Math.atan(height*.5/Math.hypot(y-center,z-centerZ))*180/Math.PI
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function walk(dt){
    if(!me||me.sitting||me.spectator||isSpectatorView(view))return
    const held=(a,b)=>+(keys.has(a)||keys.has(b))
    const turn=held('r')-held('q')
    let x=held('d','arrowright')-held('a','arrowleft')+joyX
    let z=held('s','arrowdown')-held('w','arrowup')+joyZ
    let l=Math.hypot(x,z)
    if(l>.06||turn){target=null;route=[]}
    let step=dt*3.15
    if(target){
      x=target.x-me.x;z=target.z-me.z
      l=Math.hypot(x,z)
      step=Math.min(step,l)
      if(l<=step)target=route.shift()||null
    }
    const prev={x:me.x,z:me.z}
    let nx=me.x,nz=me.z,na=me.a
    if((view===1||view===5)&&!target){
      if(!turn&&l<.05)return
      na-=turn*dt*2.45
      const c=Math.cos(na),s=Math.sin(na)
      nx+=(-x*c-z*s)*step/Math.max(1,l)
      nz+=(x*s-z*c)*step/Math.max(1,l)
    }else if(l>.001){
      nx+=x/l*step;nz+=z/l*step
      na+=angleDelta(na,Math.atan2(x,z))*(1-Math.exp(-dt*21))
    }else if(turn)na-=turn*dt*3.3
    else return
    Object.assign(me,stepMove(prev,{x:nx,z:nz,a:na},me.hold))
    change()
  }
  const vec=new T.Vector3()
  function draw(now){
    requestAnimationFrame(draw)
    const delta=(now-last)/1000
    if(delta<1/fps-.001)return
    const dt=Math.min(.085,delta)
    last=now
    if(delta<.5){
      elapsed+=delta;frames++
      if(elapsed>1.8){
        if(frames/elapsed<38 && pixelRatio>.82){pixelRatio=Math.max(.8,pixelRatio*.82);resize()}
        elapsed=frames=0
      }
    }
    const t=now*.001
    walk(dt);placeCamera()
    marker.visible=chosen>=0
    if(marker.visible){
      const {x,z}=props[chosen]
      marker.position.set(x,.023,z)
      marker.scale.setScalar([.67,.64,1.16,.6][chosen])
    }
    const finalTarget=route.at(-1)||target
    cursor.visible=!!finalTarget
    if(finalTarget)cursor.position.set(finalTarget.x,floorY(finalTarget.x,finalTarget.z)+.03,finalTarget.z)
    dust.position.y=.16*Math.sin(t*.56)
    dust.position.x=.29*Math.sin(t*.37)
    for(const entry of actors.values()){
      const {user,actor,tag,local}=entry
      actor.update(t,dt)
      const name=local?'Kamu':user.name
      if(entry.name!==name||entry.color!==user.color){
        entry.name=name;entry.color=user.color
        tag.replaceChildren()
        const dot=document.createElement('span')
        dot.className='dot';dot.style.background=costumes[user.color]
        tag.append(dot,name)
      }
      const hideSelf=local&&(view===1||(view===5&&tppActualDist<1.1))
      actor.root.visible=!user.spectator&&!hideSelf&&(wing.visible||user.x<=7.5)
      if(entry.last.name!==user.name){entry.last.name=user.name;tag.dataset.name=user.name}
      for(const k of ['x','z','a','pose','hold','sitting']){
        if(entry.last[k]!==user[k]){entry.last[k]=user[k];tag.dataset[k]=user[k]}
      }

      vec.copy(actor.root.position)
      vec.y=actor.root.position.y+(user.sitting?2.89:2.66)+(user.hair===1?.22:0)
      if(view===2)vec.z-=.55
      vec.project(camera)
      const hidden=!actor.root.visible||vec.z>1||vec.z< -1
      if(entry.hidden!==hidden){entry.hidden=hidden;tag.hidden=hidden}
      if(!hidden){
        const rx=Math.round((vec.x+1)*viewW/2),ry=Math.round((1-vec.y)*viewH/2)
        if(entry.sx!==rx||entry.sy!==ry){
          entry.sx=rx;entry.sy=ry
          tag.style.transform='translate(-50%,-100%) translate('+rx+'px,'+ry+'px)'
        }
      }
    }
    furnitureFrame(dt)
    renderer.render(scene,camera)
  }
  requestAnimationFrame(draw)
  const ray=new T.Raycaster(),upperPlane=new T.Plane(new T.Vector3(0,1,0),0),lowerPlane=new T.Plane(new T.Vector3(0,1,0),-LOWER_Y)
  const ndc=new T.Vector2(),hitUp=new T.Vector3(),hitLow=new T.Vector3()
  function point(e,allowLower=false){
    ndc.set(e.clientX/viewW*2-1,1-e.clientY/viewH*2)
    ray.setFromCamera(ndc,camera)
    const up=ray.ray.intersectPlane(upperPlane,hitUp)
    if(!allowLower)return up
    const low=ray.ray.intersectPlane(lowerPlane,hitLow)
    const upValid=up&&Math.abs(up.x)<13.6&&up.z>=-4.5&&up.z<=4.35
    const lowValid=low&&Math.abs(low.x)<=8.6&&low.z>=4.4&&low.z<=11.8
    if(upValid&&lowValid)return up.distanceTo(camera.position)<low.distanceTo(camera.position)?up:low
    return lowValid?low:upValid?up:null
  }
  canvas.onpointerdown=e=>{
    if(!me||e.button!==0||drag)return
    if(close()||isSpectatorView(view)||me.spectator)return
    if(view===1||view===5){
      canvas.setPointerCapture(e.pointerId)
      look={id:e.pointerId,x:e.clientX,y:e.clientY}
      return
    }
    const p=point(e,chosen===-1)
    if(!p)return
    canvas.setPointerCapture(e.pointerId)
    if(chosen!==-1){
      const hits=ray.intersectObjects(models.slice(0,4),true).filter(h=>!h.object.material.transparent)
      const i=hits.length?models.slice(0,4).findIndex(m=>m.getObjectById(hits[0].object.id)!==undefined):-1
      if(i>=0&&i!==chosen)select(i)
      const prop=props[chosen]
      drag={id:e.pointerId,x:i>=0?prop.x-p.x:0,z:i>=0?prop.z-p.z:0}
      canvas.style.cursor='grabbing'
      dragState?.(chosen,true)
      relocate(e)
    }else if(!me.sitting){
      planRoute(p)
    }
  }
  canvas.addEventListener('wheel',e=>{
    if(view===5){
      e.preventDefault()
      tppDist=clamp(tppDist+Math.sign(e.deltaY)*.35,2.6,6.5)
    }
  },{passive:false})
  function relocate(e){
    if(!drag||drag.id!==e.pointerId||chosen===-1)return
    const p=point(e)
    if(p){
      const next=position({x:p.x+drag.x,z:p.z+drag.z,a:props[chosen].a})
      models[chosen].position.set(next.x,0,next.z)
      moveProp(chosen,next,true)
    }
  }
  canvas.onpointermove=e=>{
    if(look&&look.id===e.pointerId&&!me.sitting){
      me.a-=(e.clientX-look.x)*.006
      if(view===5)tppPitch=clamp(tppPitch-(e.clientY-look.y)*.005,-.72,.18)
      else fppPitch=clamp(fppPitch-(e.clientY-look.y)*.005,-1.2,.9)
      look.x=e.clientX;look.y=e.clientY
      change()
    }else relocate(e)
  }
  function endPointer(){
    if(drag){
      drag=null
      canvas.style.cursor=chosen<0?'crosshair':'grab'
      dragState?.(chosen,false)
    }
    look=null
  }
  canvas.onpointerup=endPointer
  canvas.onlostpointercapture=endPointer
  const stick=document.querySelector('#stick')
  function joystick(e){
    if(!stick.hasPointerCapture(e.pointerId))return
    const rect=stick.getBoundingClientRect()
    const x=e.clientX-rect.left-rect.width/2,z=e.clientY-rect.top-rect.height/2
    const r=Math.max(30,Math.hypot(x,z))
    joyX=x/r;joyZ=z/r
    stick.firstChild.style.transform='translate('+joyX*30+'px,'+joyZ*30+'px)'
  }
  stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);joystick(e)}
  stick.onpointermove=joystick
  stick.onlostpointercapture=()=>{joyX=joyZ=0;stick.firstChild.style.transform=''}
  for(const button of document.querySelectorAll('[data-dir]')){
    button.onpointerdown=e=>{keys.add(button.dataset.dir);button.setPointerCapture(e.pointerId)}
    button.onlostpointercapture=()=>keys.delete(button.dataset.dir)
  }
  window.addEventListener('blur',()=>{keys.clear();joyX=joyZ=0;target=null})
  return {keys,add,remove,reset,actors,
    stop(){keys.clear();target=null;route=[]},
    choose(i){chosen=i;drag=null;target=null;route=[];canvas.style.cursor=i<0?'crosshair':'grab'},
    go(x,z){planRoute({x,z})},
    camera(v){
      const prev=view
      const switchingPerspective=(prev===1&&v===5)||(prev===5&&v===1)
      if(look){try{canvas.releasePointerCapture(look.id)}catch{}}
      view=v;look=drag=null
      if(!switchingPerspective){
        target=null;route=[];keys.clear()
        fppPitch=-.12;tppPitch=-.26
      }else if(v===5){
        tppPitch=-.26
      }else{
        fppPitch=-.12
      }
      orbit.enabled=v===4
      canvas.style.cursor=v===4?'grab':(v===1||v===5)?'move':v===3?'default':'crosshair'
      if(v===4){
        camera.fov=45
        camera.position.set(4,6,14)
        orbit.target.set(0,.4,2)
        orbit.update()
      }
      placeCamera()
      camera.updateProjectionMatrix()
    },
    get props(){return props}
  }
}
