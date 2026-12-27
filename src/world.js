import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {stage} from './stage.js'
import {performer,angleDelta} from './actor.js'
import {mesh,flat,box,group} from './shapes.js'
import {clamp,position,furniture,placement,costumes} from './shared.js'

export function world({change,moveProp,select,close}){
  const canvas=document.querySelector('#stage')
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.1,80)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const {models,dust,top,right,wing,hall}=stage(scene)
  const orbit=new OrbitControls(camera,canvas)
  orbit.enabled=false
  orbit.enableDamping=true
  orbit.dampingFactor=.15
  orbit.minDistance=1.6;orbit.maxDistance=26
  orbit.maxPolarAngle=Math.PI*.49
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
  function furnitureFrame(){
    models.forEach((model,i)=>{
      const prop=props[i]
      model.position.set(prop.x,i===5&&prop.onTable?1.124:0,prop.z)
      model.rotation.y=prop.a
    })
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
  let me,target,chosen=-1,view=0,drag,joyX=0,joyZ=0,props=structuredClone(furniture)
  let last=performance.now(),fps=60,frames=0,elapsed=0,pixelRatio=Math.min(devicePixelRatio,1.65)
  function add(user,local=false){
    if(local)me=user
    const actor=performer(scene,user,local)
    const tag=document.createElement('div')
    tag.className='tag'+(local?' self':'')
    document.querySelector('#labels').append(tag)
    actors.set(user.id,{actor,tag,user,local})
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
    target=drag=null;chosen=-1;props=items
    add(user,true)
    others.forEach(u=>add(u))
  }
  function resize(){
    const w=innerWidth,h=innerHeight
    camera.aspect=w/h
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(w,h,false)
  }
  resize()
  window.addEventListener('resize',resize)
  let pitch=-.18,look=null
  function placeCamera(){
    const aspect=camera.aspect,portrait=aspect<.9
    const focus=props[chosen]||me||{x:0,z:0}
    const first=view===1,overhead=view===2,audience=view===3,free=view===4
    const showWing=free||(!audience&&focus.x>4.8)
    right.visible=!showWing
    top.visible=!free&&!overhead&&!first
    wing.visible=showWing
    hall.visible=first||free
    if(free){
      orbit.update()
      camera.updateMatrixWorld()
      return
    }
    if(first&&me){
      const y=me.sitting?2.05:1.93
      camera.position.set(me.x,y,me.z)
      camera.rotation.order='YXZ'
      camera.rotation.set(me.sitting?-.41:pitch,me.a+Math.PI,0)
      camera.fov=portrait?90:74
    }else{
      const pan=audience?0:portrait?focus.x:Math.max(focus.x*clamp(1.24-aspect,0,.48), (focus.x-3.2)*1.19)
      const y=overhead?14:audience?3.4:5.15,z=overhead?7:audience?13.4:15.4
      const center=overhead?.1:audience?1.86:portrait?1.37:1.93
      camera.position.set(pan,y,z)
      camera.lookAt(pan,center,0)
      const height=overhead?Math.max(11,Math.min(19,15/aspect)):audience?Math.max(9.7,16.5/aspect):Math.max(9.6,Math.min(13.4,16.55/aspect))
      camera.fov=2*Math.atan(height*.5/Math.hypot(y-center,z))*180/Math.PI
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function walk(dt){
    if(!me||me.sitting||me.spectator||view>=3)return
    const held=(a,b)=>+(keys.has(a)||keys.has(b))
    const turn=held('r')-held('q')
    let x=held('d','arrowright')-held('a','arrowleft')+joyX
    let z=held('s','arrowdown')-held('w','arrowup')+joyZ
    let l=Math.hypot(x,z)
    if(l>.06||turn)target=null
    let step=dt*3.15
    if(target){
      x=target.x-me.x;z=target.z-me.z
      l=Math.hypot(x,z)
      step=Math.min(step,l)
      if(l<=step)target=null
    }
    if(view===1&&!target){
      if(!turn&&l<.05)return
      me.a-=turn*dt*2.45
      const c=Math.cos(me.a),s=Math.sin(me.a)
      me.x+=(-x*c-z*s)*step/Math.max(1,l)
      me.z+=(x*s-z*c)*step/Math.max(1,l)
    }else if(l>.001){
      me.x+=x/l*step;me.z+=z/l*step
      me.a+=angleDelta(me.a,Math.atan2(x,z))*(1-Math.exp(-dt*21))
    }else if(turn)me.a-=turn*dt*3.3
    else return
    Object.assign(me,position(me))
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
      if(elapsed>3){
        if(frames/elapsed<29 && pixelRatio>.86){pixelRatio=Math.max(.85,pixelRatio*.78);resize()}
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
    cursor.visible=!!target
    if(target)cursor.position.set(target.x,.03,target.z)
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
      actor.root.visible=!user.spectator&&!(local&&view===1)&&(wing.visible||user.x<=7.5)
      if(tag.dataset.name!==user.name)tag.dataset.name=user.name
      for(const k of ['x','z','a','pose','hold','sitting'])if(tag.dataset[k]!==String(user[k]))tag.dataset[k]=user[k]

      vec.copy(actor.root.position)
      vec.y=(user.sitting?2.89:2.66)+(user.hair===1?.22:0)
      if(view===2)vec.z-=.55
      vec.project(camera)
      tag.hidden=!actor.root.visible||vec.z>1||vec.z< -1
      const sx=(vec.x+1)*innerWidth/2,sy=(1-vec.y)*innerHeight/2
      tag.style.transform='translate(-50%,-100%) translate('+Math.round(sx)+'px,'+Math.round(sy)+'px)'
    }
    furnitureFrame()
    renderer.render(scene,camera)
  }
  requestAnimationFrame(draw)
  const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0)
  function point(e){
    ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera)
    return ray.ray.intersectPlane(floor,new T.Vector3())
  }
  canvas.onpointerdown=e=>{
    if(!me||e.button!==0||drag)return
    if(close()||view>=3||me.spectator)return
    if(view===1){
      canvas.setPointerCapture(e.pointerId)
      look={id:e.pointerId,x:e.clientX,y:e.clientY}
      return
    }
    const p=point(e)
    if(!p)return
    canvas.setPointerCapture(e.pointerId)
    if(chosen!==-1){
      const hits=ray.intersectObjects(models,true).filter(h=>!h.object.material.transparent)
      const i=hits.length?models.findIndex(m=>m.getObjectById(hits[0].object.id)!==undefined):-1
      if(i>=0&&i<4&&i!==chosen)select(i)
      const prop=props[chosen]
      drag={id:e.pointerId,x:i>=0?prop.x-p.x:0,z:i>=0?prop.z-p.z:0}
      relocate(e)
    }else if(!me.sitting&&Math.abs(p.x)<13.6 && p.z>=-4.5&&p.z<=4.35){
      target=position({x:p.x,z:p.z,a:0})
    }
  }
  function relocate(e){
    if(!drag||drag.id!==e.pointerId||chosen===-1)return
    const p=point(e)
    if(p)moveProp(chosen,position({x:p.x+drag.x,z:p.z+drag.z,a:props[chosen].a}))
  }
  canvas.onpointermove=e=>{
    if(look&&look.id===e.pointerId&&!me.sitting){
      me.a-=(e.clientX-look.x)*.006
      pitch=clamp(pitch-(e.clientY-look.y)*.005,-1.26,.95)
      look.x=e.clientX;look.y=e.clientY
      change()
    }else relocate(e)
  }
  canvas.onlostpointercapture=()=>{drag=look=null}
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
    stop(){keys.clear();target=null},
    choose(i){chosen=i;drag=null;target=null;canvas.style.cursor=i<0?'crosshair':'grab'},
    go(x,z){target=position({x,z,a:0})},
    camera(v){
      view=v;look=target=drag=null;keys.clear();pitch=-.18
      orbit.enabled=v===4
      canvas.style.cursor=v===4?'grab':v===1?'move':v===3?'default':'crosshair'
      if(v===4){
        camera.fov=45
        camera.position.set(4,6,12)
        orbit.target.set(0,1,0)
        orbit.update()
      }
      placeCamera()
      camera.updateProjectionMatrix()
    },
    get props(){return props}
  }
}
