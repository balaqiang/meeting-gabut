import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {stage} from './stage.js'
import {performer,angleDelta} from './actor.js'
import {mesh,flat,box,group,ball,tube,glow} from './shapes.js'
import {clamp,position,playerPosition,stepMove,floorY,LOWER_Y,VENUES,validVenue,isDownstairs,furniture,placement,costumes,isTable,isStool,isLaptop,isMovableDecor,laptopIndices,easterEgg} from './shared.js'
import {playSfx} from './audio.js'

export function world({change,moveProp,dragState,select,close,onScore}){
  const canvas=document.querySelector('#stage')
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.1,80)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const stg=stage(scene)
  const models=stg.models
  let currentVenue='theater',velY=0,coyote=0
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
  const baseModels=models.length
  function syncProps(){
    while(models.length>props.length&&models.length>baseModels){
      const extra=models.pop()
      extra.removeFromParent()
    }
    while(models.length<props.length){
      const p=props[models.length]
      const template=p?.kind==='laptop'?models[5]:models[1]
      const clone=template.clone()
      clone.position.set(p.x,p.onTable?1.124:0,p.z)
      clone.rotation.y=p.a||0
      scene.add(clone)
      models.push(clone)
    }
  }
  function furnitureFrame(dt){
    syncProps()
    const propMix=1-Math.exp(-dt*16)
    models.forEach((model,i)=>{
      const prop=props[i]
      if(!prop)return
      const ty=isLaptop(i,props)&&prop.onTable?1.124:0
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
      if(i<4||user.spectator||user.offline)continue
      const {x,z}=actor.root.position,a=actor.root.rotation.y
      const point=placement({x,z,a},props,i)
      const model=models[i],laptop=isLaptop(i,props),reach=laptop?.9:1.2
      if(!model)continue
      model.position.set(x+Math.sin(a)*reach,laptop?1.14:.11,z+Math.cos(a)*reach)
      model.rotation.y=a+Math.PI
      if(isTable(i)){
        for(const li of laptopIndices(props)){
          if(props[li].table===i&&models[li]){
            models[li].position.copy(model.position)
            models[li].position.y+=1.124
            models[li].rotation.y=model.rotation.y
          }
        }
      }
      if(!local)continue
      guide.visible=true
      guide.position.set(point.x,point.onTable?1.15:.025,point.z)
      guide.rotation.y=point.a
      guide.scale.set(laptop?.97:2.08,1,laptop?.62:1.18)
      border.color.set(point.valid?'#62ffb5':'#ff4b46')
      fill.color.copy(border.color)
      hint.dataset.valid=point.valid
      const message=point.valid?(point.onTable?'✓ Di atas meja':'✓ Posisi tersedia'):'Geser ke tempat kosong'
      if(hint.textContent!==message)hint.textContent=message
    }
    for(const model of models)model.visible=stg.wing.visible||model.position.x<=7.5
    hint.hidden=!guide.visible
  }
  const marker=mesh(scene,new T.RingGeometry(.96,1,56),flat('#ffda78'),0,.026,0)
  marker.rotation.x=-Math.PI/2
  const cursor=mesh(scene,new T.RingGeometry(.132,.165,32),flat('#ffe9ab'),0,.03,0)
  cursor.rotation.x=-Math.PI/2
  let me,target,route=[],chosen=-1,view=0,drag,joyX=0,joyZ=0,props=structuredClone(furniture),propInit=false
  let last=performance.now(),fps=60,frames=0,elapsed=0,pixelRatio=Math.min(devicePixelRatio,1.5),viewW=innerWidth,viewH=innerHeight
  const vel={vx:0,vz:0},effects=[]
  const spawnX=[0,-1.7,1.7,-3.3,3.3,-1.6,1.6,0,-3.2,3.2]
  let aimPoint=null,respawnTimer=0
  const fxRingGeo=new T.RingGeometry(.75,1,28)
  const reticle=mesh(scene,new T.RingGeometry(.38,.52,32),flat('#c48aff',{transparent:true,opacity:.7,side:T.DoubleSide,depthWrite:false}),0,.04,0)
  reticle.rotation.x=-Math.PI/2
  reticle.visible=false
  function spawnRing(x,y,z,color,maxR,dur=.45){
    const m=mesh(scene,fxRingGeo,flat(color,{transparent:true,opacity:.88,side:T.DoubleSide,depthWrite:false}),x,y+.08,z)
    m.rotation.x=-Math.PI/2
    effects.push({type:'ring',obj:m,age:0,dur,maxR})
  }
  function scheduleRespawn(delay=2.5){
    respawnTimer=Math.max(respawnTimer,delay)
    target=null;route=[]
  }
  function pushMe(vx,vz,lift=.5,tilt=-.6,sfx=true){
    if(!me||me.spectator||me.sitting||me.carriedBy)return
    vel.vx=clamp(vel.vx+vx,-16,16)
    vel.vz=clamp(vel.vz+vz,-16,16)
    target=null;route=[]
    actors.get(me.id)?.actor.kick(lift,tilt)
    if(sfx)playSfx('hit')
  }
  function segDist(ax,az,bx,bz,px,pz){
    const dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz
    const t=l2>1e-6?clamp(((px-ax)*dx+(pz-az)*dz)/l2,0,1):0
    return Math.hypot(px-(ax+dx*t),pz-(az+dz*t))
  }
  function castAbility({id,kind,x,z,a,tx,tz}){
    const y=floorY(x,z)+1.25
    const sx=Math.sin(a),sz=Math.cos(a)
    playSfx(kind)
    if(kind==='gun'){
      const ox=x+sx*.35,oz=z+sz*.35
      const g=group(scene,ox,y,oz)
      ball(g,flat('#ffe680'),0,0,0,.12,.12,.3)
      glow(g,0,0,0,.95,.95,'#ffae38',.85)
      g.rotation.y=a
      spawnRing(ox,y-.3,oz,'#ffdf78',.8,.22)
      effects.push({type:'gun',id,obj:g,x:ox,z:oz,vx:sx*16.5,vz:sz*16.5,age:0,dur:1.0})
    }else if(kind==='fireball'){
      const ox=x+sx*.45,oz=z+sz*.45
      const g=group(scene,ox,y,oz)
      ball(g,flat('#ff5a1f'),0,0,0,.28)
      ball(g,flat('#ffe36e',{transparent:true,opacity:.72}),0,0,0,.38)
      glow(g,0,0,0,1.9,1.9,'#ff7024',.85)
      effects.push({type:'fireball',id,obj:g,x:ox,z:oz,vx:sx*10,vz:sz*10,age:0,dur:.95})
    }else if(kind==='blackhole'){
      const bx=clamp(Number.isFinite(tx)?tx:x+sx*3.4,-6.5,11.5)
      const bz=clamp(Number.isFinite(tz)?tz:z+sz*3.4,-2.8,9.2)
      const by=floorY(bx,bz)+1.2
      const g=group(scene,bx,by,bz)
      ball(g,flat('#0a0414'),0,0,0,.55)
      const r1=mesh(g,fxRingGeo,flat('#b86bff',{transparent:true,opacity:.85,side:T.DoubleSide}),0,0,0)
      r1.scale.setScalar(1.3);r1.rotation.x=Math.PI/2.4
      const r2=mesh(g,fxRingGeo,flat('#ffca6e',{transparent:true,opacity:.68,side:T.DoubleSide}),0,0,0)
      r2.scale.setScalar(1.75);r2.rotation.x=-Math.PI/2.8
      glow(g,0,0,0,4.2,4.2,'#8f42ff',.7)
      effects.push({type:'blackhole',id,obj:g,x:bx,z:bz,age:0,dur:3.5})
    }else if(kind==='thunder'){
      const ex=clamp(Number.isFinite(tx)?tx:x+sx*3.4,-6.5,11.5)
      const ez=clamp(Number.isFinite(tz)?tz:z+sz*3.4,-2.8,9.2)
      const ey=floorY(ex,ez)
      const g=group(scene,ex,ey,ez)
      tube(g,flat('#b5f7ff'),0,4.5,0,.18,.08,9,6)
      tube(g,flat('#ffe880',{transparent:true,opacity:.8}),.18,3.2,.1,.1,.04,6.4,6).rotation.z=.12
      glow(g,0,1.2,0,4.2,4.2,'#70e8ff',.9)
      spawnRing(ex,ey,ez,'#7df0ff',3.0,.55)
      effects.push({type:'thunder',id,obj:g,x:ex,z:ez,age:0,dur:.45})
      for(const {user,actor,local} of actors.values()){
        if(user.id===id||user.spectator||user.offline)continue
        const d=Math.hypot(user.x-ex,user.z-ez)
        if(d<3.0){
          actor.burn('thunder',2.5)
          if(id===me?.id)onScore?.('hit',10)
          if(local){
            const nx=d>.05?(user.x-ex)/d:sx,nz=d>.05?(user.z-ez)/d:sz
            const str=8.5*(1-d/3.4)
            pushMe(nx*str,nz*str,.85,.35)
            scheduleRespawn(2.5)
          }
        }
      }
    }else if(kind==='tornado'){
      const g=group(scene,x+sx*.9,floorY(x,z),z+sz*.9)
      for(let k=0;k<4;k++){
        const r=mesh(g,fxRingGeo,flat('#c4f7ff',{transparent:true,opacity:.68-k*.08,side:T.DoubleSide,depthWrite:false}),0,.35+k*.58,0)
        r.scale.setScalar(.55+k*.35)
        r.rotation.x=Math.PI/2
      }
      effects.push({type:'tornado',id,obj:g,x:x+sx*.9,z:z+sz*.9,vx:sx*7.5,vz:sz*7.5,age:0,dur:1.6,hit:new Set()})
    }
  }
  function explodeFireball(fx){
    const fy=floorY(fx.x,fx.z)
    playSfx('boom')
    spawnRing(fx.x,fy,fx.z,'#ff6a22',3.5,.5)
    spawnRing(fx.x,fy+.15,fx.z,'#ffe26a',2.3,.38)
    for(const {user,actor,local} of actors.values()){
      if(user.id===fx.id||user.spectator||user.offline)continue
      const d=Math.hypot(user.x-fx.x,user.z-fx.z)
      if(d<3.5){
        actor.burn('fireball',2.5)
        if(fx.id===me?.id)onScore?.('hit',10)
        if(local){
          const nx=d>.05?(user.x-fx.x)/d:Math.sin(me.a),nz=d>.05?(user.z-fx.z)/d:Math.cos(me.a)
          const str=11.5*(1-d/3.8)
          pushMe(nx*str,nz*str,.82,-.68)
          scheduleRespawn(2.5)
        }
      }
    }
  }
  function updateEffects(dt){
    for(let i=effects.length-1;i>=0;i--){
      const fx=effects[i]
      fx.age+=dt
      let done=fx.age>=fx.dur
      if(fx.type==='ring'){
        const u=fx.age/fx.dur
        fx.obj.scale.setScalar(.3+fx.maxR*u)
        fx.obj.material.opacity=(1-u)*.85
      }else if(fx.type==='gun'){
        const px=fx.x,pz=fx.z
        fx.x+=fx.vx*dt;fx.z+=fx.vz*dt
        fx.obj.position.set(fx.x,floorY(fx.x,fx.z)+1.25,fx.z)
        for(const {user,actor,local} of actors.values()){
          if(user.id===fx.id||user.spectator||user.offline)continue
          if(segDist(px,pz,fx.x,fx.z,user.x,user.z)<.9){
            actor.kick(.6,-.68)
            if(fx.id===me?.id)onScore?.('hit',10)
            spawnRing(user.x,floorY(user.x,user.z)+.9,user.z,'#ffe278',1.25,.28)
            if(local){
              const l=Math.hypot(fx.vx,fx.vz)||1
              pushMe(fx.vx/l*12.5,fx.vz/l*12.5,.62,-.68)
            }else playSfx('hit')
            done=true;break
          }
        }
      }else if(fx.type==='fireball'){
        const px=fx.x,pz=fx.z
        fx.x+=fx.vx*dt;fx.z+=fx.vz*dt
        fx.obj.position.set(fx.x,floorY(fx.x,fx.z)+1.25,fx.z)
        fx.obj.rotation.y+=dt*8
        for(const {user} of actors.values()){
          if(user.id===fx.id||user.spectator||user.offline)continue
          if(segDist(px,pz,fx.x,fx.z,user.x,user.z)<1.05){done=true;break}
        }
        if(done)explodeFireball(fx)
      }else if(fx.type==='blackhole'){
        const u=fx.age/fx.dur
        const pulse=u<.12?u/.12:u>.88?(1-u)/.12:1
        fx.obj.scale.setScalar(Math.max(.05,pulse))
        fx.obj.rotation.y+=dt*6
        for(const {user,actor,local} of actors.values()){
          if(user.id===fx.id||user.spectator||user.offline||user.sitting||user.carriedBy)continue
          const dx=fx.x-user.x,dz=fx.z-user.z,d=Math.hypot(dx,dz)
          if(d<6.0){
            if(d<.9)actor.kick(.35,.22)
            if(local && d>.28){
              const pullSpeed=Math.min(d/Math.max(dt,.016),6.2*(1-d/6.8)+1.6)
              const prev={x:me.x,z:me.z}
              const stepX=dx/d*pullSpeed*dt,stepZ=dz/d*pullSpeed*dt
              Object.assign(me,stepMove(prev,{x:me.x+stepX,z:me.z+stepZ,a:me.a+dt*3.5},me.hold))
              target=null;route=[]
              change()
            }
          }
        }
        if(done)spawnRing(fx.x,floorY(fx.x,fx.z),fx.z,'#b86bff',2.8,.42)
      }else if(fx.type==='thunder'){
        fx.obj.scale.x=fx.obj.scale.z=Math.max(.05,1-fx.age/fx.dur)
      }else if(fx.type==='tornado'){
        fx.x+=fx.vx*dt;fx.z+=fx.vz*dt
        fx.obj.position.set(fx.x,floorY(fx.x,fx.z),fx.z)
        fx.obj.rotation.y+=dt*14
        for(const {user,actor,local} of actors.values()){
          if(user.id===fx.id||user.spectator||user.offline)continue
          const dx=user.x-fx.x,dz=user.z-fx.z,d=Math.hypot(dx,dz)
          if(d<2.6){
            actor.spin(1.2)
            if(!fx.hit.has(user.id)){
              fx.hit.add(user.id)
              if(fx.id===me?.id)onScore?.('hit',10)
              playSfx('hit')
            }
            if(local&&!me.sitting&&!me.carriedBy){
              const l=Math.hypot(fx.vx,fx.vz)||1
              const swirlX=-dz*.9+fx.vx/l*2.6,swirlZ=dx*.9+fx.vz/l*2.6
              const prev={x:me.x,z:me.z}
              Object.assign(me,stepMove(prev,{x:me.x+swirlX*dt,z:me.z+swirlZ*dt,a:me.a+dt*18},me.hold))
              target=null;route=[]
              change()
            }
          }
        }
      }
      if(done){
        fx.obj.removeFromParent()
        effects.splice(i,1)
      }
    }
  }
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
    actor.setAccent(VENUES[currentVenue].accent)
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
  function reset(user,others,items,venue){
    if(venue)setVenue(venue)
    for(const id of actors.keys())remove(id)
    target=drag=null;route=[];chosen=-1;props=items;propInit=false;vel.vx=vel.vz=0;velY=0;coyote=0
    syncProps()
    add(user,true)
    others.forEach(u=>add(u))
  }
  function setVenue(venue){
    const next=validVenue(venue)
    currentVenue=next
    stg.setVenue(next)
    const accent=VENUES[next].accent
    for(const {actor} of actors.values())actor.setAccent(accent)
    marker.material.color.set(accent)
    cursor.material.color.set(accent)
    velY=0;coyote=0
    if(me){
      me.y=floorY(me.x,me.z)
      change()
    }
  }
  function jump(){
    if(!me||me.spectator||me.sitting||me.carriedBy||isSpectatorView(view)||respawnTimer>0)return false
    const info=VENUES[currentVenue]||VENUES.theater
    if(!info.canJump)return false
    const base=floorY(me.x,me.z)
    const curY=Number.isFinite(me.y)?Math.max(base,me.y):base
    if(curY-base>.12&&coyote<=0)return false
    velY=info.jumpVel
    coyote=0
    me.y=Math.max(curY,base+.02)
    playSfx('jump')
    spawnRing(me.x,base,me.z,currentVenue==='moon'?'#a8e2ff':'#f59a62',1.35,.42)
    change()
    return true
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
    stg.right.visible=!showWing
    stg.top.visible=!free&&!overhead&&!first&&!tpp
    stg.wing.visible=showWing
    stg.hall.visible=first||tpp||free
    camera.up.set(0,1,0)
    // Frame the actual performer in the area left clear by the wardrobe.
    if(me&&document.body.dataset.panel==='avatar'){
      const stacked=viewW<=680&&viewH>550
      const y=(me.y||0)+(me.sitting?1.68:1.43)
      const distance=4.6
      camera.position.set(me.x+Math.sin(me.a)*distance,y+.56,me.z+Math.cos(me.a)*distance)
      camera.lookAt(me.x,y,me.z)
      camera.fov=stacked?100:53
      camera.setViewOffset(viewW,viewH,stacked?0:Math.min(195,viewW*.23),stacked?viewH*.25:0,viewW,viewH)
      camera.updateMatrixWorld()
      return
    }
    if(camera.view?.enabled)camera.clearViewOffset()
    if(free){
      camera.rotation.order='XYZ'
      orbit.update()
      camera.updateMatrixWorld()
      return
    }
    if((first||tpp)&&me){
      const riderPos=me.carriedBy&&actors.get(me.carriedBy)?.actor.root.position
      const mx=riderPos?riderPos.x:me.x,mz=riderPos?riderPos.z:me.z
      const groundY=floorY(me.x,me.z)
      const meY=Number.isFinite(me.y)?Math.max(groundY,me.y):groundY
      const baseY=riderPos?riderPos.y+1.55:meY
      if(first){
        tppActualDist=tppDist
        const y=baseY+(me.sitting?2.05:1.93)
        camera.position.set(mx,y,mz)
        camera.rotation.order='YXZ'
        camera.rotation.set(me.sitting?-.35:fppPitch,me.a+Math.PI,0)
        camera.fov=portrait?90:74
      }else{
        const tp=clamp(tppPitch,-.72,.18)
        const ty=baseY+(me.sitting?1.95:1.82)
        const {cx,cy,cz,d}=tppCameraPos(mx,ty,mz,me.a,tp,tppDist,isDownstairs(mz))
        tppActualDist=d
        camera.rotation.order='XYZ'
        camera.position.set(cx,cy,cz)
        camera.lookAt(mx+Math.sin(me.a)*.75,ty,mz+Math.cos(me.a)*.75)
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
    if(respawnTimer>0){
      respawnTimer=Math.max(0,respawnTimer-dt)
      if(respawnTimer===0&&me&&!me.spectator&&!me.carriedBy){
        const sx=spawnX[me.slot%spawnX.length]??0
        const sz=me.slot<5?0.65:2.2
        Object.assign(me,{x:sx,z:sz,a:0})
        vel.vx=vel.vz=0;target=null;route=[]
        spawnRing(sx,0,sz,'#ffda78',2.0,.48)
        playSfx('spawn')
        change()
      }
    }
    if(!me||!actors.has(me.id)||me.sitting||me.spectator||me.carriedBy||isSpectatorView(view)){
      vel.vx=vel.vz=0;velY=0;coyote=0
      return
    }
    let moved=false,walked=false
    const venueInfo=VENUES[currentVenue]||VENUES.theater
    if(Math.hypot(vel.vx,vel.vz)>.01){
      const prev={x:me.x,z:me.z}
      Object.assign(me,stepMove(prev,{x:me.x+vel.vx*dt,z:me.z+vel.vz*dt,a:me.a},me.hold))
      const damp=Math.exp(-dt*4.2)
      vel.vx*=damp;vel.vz*=damp
      moved=true
    }else vel.vx=vel.vz=0
    if(respawnTimer>0){if(moved)change();return}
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
      if(turn||l>=.05){
        na-=turn*dt*2.45
        const c=Math.cos(na),s=Math.sin(na)
        nx+=(-x*c-z*s)*step/Math.max(1,l)
        nz+=(x*s-z*c)*step/Math.max(1,l)
        Object.assign(me,stepMove(prev,{x:nx,z:nz,a:na},me.hold))
        moved=true;if(l>=.05)walked=true
      }
    }else if(l>.001){
      nx+=x/l*step;nz+=z/l*step
      na+=angleDelta(na,Math.atan2(x,z))*(1-Math.exp(-dt*21))
      Object.assign(me,stepMove(prev,{x:nx,z:nz,a:na},me.hold))
      moved=true;walked=true
    }else if(turn){
      na-=turn*dt*3.3
      Object.assign(me,stepMove(prev,{x:nx,z:nz,a:na},me.hold))
      moved=true
    }
    // Vertical jump & low-gravity floating physics (Moon & Mars)
    const baseY=floorY(me.x,me.z)
    let curY=Number.isFinite(me.y)?Math.max(baseY,me.y):baseY
    const airborne=curY>baseY+.01||velY>0
    if(venueInfo.canJump && airborne){
      velY-=venueInfo.gravity*dt
      curY+=velY*dt
      if(curY<=baseY){
        if(velY<-1.15){
          playSfx('land')
          spawnRing(me.x,baseY,me.z,currentVenue==='moon'?'#a8e2ff':'#f59a62',1.05,.32)
        }
        curY=baseY;velY=0;coyote=.14
      }else{
        coyote=Math.max(0,coyote-dt)
      }
      me.y=curY
      moved=true
    }else{
      me.y=baseY
      velY=0
      coyote=.14
    }
    if(walked&&curY<=baseY+.05)playSfx('step')
    if(moved)change()
  }
  const vec=new T.Vector3()
  let rafId=0
  function draw(now){
    rafId=requestAnimationFrame(draw)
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
    walk(dt);updateEffects(dt);placeCamera()
    marker.visible=chosen>=0&&!!props[chosen]
    if(marker.visible){
      const {x,z}=props[chosen]
      marker.position.set(x,.023,z)
      marker.scale.setScalar(isStool(chosen,props)?.64:[.67,.64,1.16,.6][chosen]??.64)
    }
    const finalTarget=route.at(-1)||target
    cursor.visible=!!finalTarget
    if(finalTarget)cursor.position.set(finalTarget.x,floorY(finalTarget.x,finalTarget.z)+.03,finalTarget.z)
    const eggKind=me&&!me.spectator&&!me.carriedBy&&chosen===-1?(easterEgg(me.name)):''
    const showReticle=!!aimPoint&&(view===0||view===2)&&(eggKind==='blackhole'||eggKind==='thunder')
    reticle.visible=showReticle
    if(showReticle){
      reticle.position.set(aimPoint.x,floorY(aimPoint.x,aimPoint.z)+.04,aimPoint.z)
      reticle.material.color.set(eggKind==='thunder'?'#7df0ff':'#c48aff')
      reticle.rotation.z=t*2.5
    }
    stg.update(t,dt)
    const entries=Array.from(actors.values())
    // Update carriers before carried players so rider coordinates stay synced.
    entries.sort((a,b)=>(a.user.carriedBy?1:0)-(b.user.carriedBy?1:0))
    for(const entry of entries){
      const {user,actor,tag,local}=entry
      let overridePos=null
      if(user.carriedBy){
        const host=actors.get(user.carriedBy)
        if(host){
          const hp=host.actor.root.position,ha=host.actor.root.rotation.y
          overridePos={x:hp.x-Math.sin(ha)*.14,y:hp.y+1.82,z:hp.z-Math.cos(ha)*.14,a:ha}
        }
      }
      actor.update(t,dt,overridePos)
      const label=(local?'Kamu':user.name)+(user.offline?' (terputus)':'')
      const pingVal=!user.offline&&Number.isFinite(user.ping)&&user.ping>0?Math.round(user.ping):0
      if(entry.name!==label||entry.color!==user.color||entry.offline!==!!user.offline||entry.ping!==pingVal){
        entry.name=label;entry.color=user.color;entry.offline=!!user.offline;entry.ping=pingVal
        tag.classList.toggle('offline',!!user.offline)
        tag.replaceChildren()
        const dot=document.createElement('span')
        dot.className='dot';dot.style.background=user.offline?'#90909e':costumes[user.color%costumes.length]
        tag.append(dot,label)
        if(pingVal>0){
          const pEl=document.createElement('span')
          pEl.className='ping '+(pingVal<85?'good':pingVal<170?'mid':'bad')
          pEl.textContent=pingVal+'ms'
          tag.append(pEl)
        }
      }
      const hideSelf=local&&document.body.dataset.panel!=='avatar'&&(view===1||(view===5&&tppActualDist<1.1))
      actor.root.visible=!user.spectator&&!hideSelf&&(stg.wing.visible||actor.root.position.x<=7.5)
      if(entry.last.name!==user.name){entry.last.name=user.name;tag.dataset.name=user.name}
      for(const k of ['x','z','a','pose','hold','sitting','offline']){
        if(entry.last[k]!==user[k]){entry.last[k]=user[k];tag.dataset[k]=user[k]}
      }

      vec.copy(actor.root.position)
      vec.y=actor.root.position.y+(user.sitting?2.89:user.carriedBy?2.4:2.66)+(user.hair===1?.22:0)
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
  const ray=new T.Raycaster(),upperPlane=new T.Plane(new T.Vector3(0,1,0),0),lowerPlane=new T.Plane(new T.Vector3(0,1,0),-LOWER_Y),aimPlane=new T.Plane(new T.Vector3(0,1,0),-1)
  const ndc=new T.Vector2(),hitUp=new T.Vector3(),hitLow=new T.Vector3(),hitAim=new T.Vector3()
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
      const movable=models.map((m,idx)=>isMovableDecor(idx,props)?m:null).filter(Boolean)
      const hits=ray.intersectObjects(movable,true).filter(h=>!h.object.material.transparent)
      const i=hits.length?models.findIndex((m,idx)=>isMovableDecor(idx,props)&&m.getObjectById(hits[0].object.id)!==undefined):-1
      if(i>=0&&i!==chosen)select(i)
      const prop=props[chosen]
      drag={id:e.pointerId,x:i>=0?prop.x-p.x:0,z:i>=0?prop.z-p.z:0}
      canvas.style.cursor='grabbing'
      dragState?.(chosen,true)
      relocate(e)
    }else if(!me.sitting&&!me.carriedBy){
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
    }else if(drag){
      relocate(e)
    }else if(view===0||view===2){
      const p=point(e,true)
      let hitActor=null,bestRay=.95
      const ro=ray.ray.origin,rd=ray.ray.direction
      for(const {user,actor,local} of actors.values()){
        if(local||user.spectator||user.offline)continue
        const ax=actor.root.position.x,az=actor.root.position.z
        for(const h of [.95,1.85]){
          const ay=actor.root.position.y+h
          const t=Math.max(0,(ax-ro.x)*rd.x+(ay-ro.y)*rd.y+(az-ro.z)*rd.z)
          const d=Math.hypot(ro.x+rd.x*t-ax,ro.y+rd.y*t-ay,ro.z+rd.z*t-az)
          if(d<bestRay){bestRay=d;hitActor={x:user.x,z:user.z}}
        }
      }
      if(hitActor)aimPoint={x:hitActor.x,z:hitActor.z,ax:hitActor.x,az:hitActor.z}
      else if(p)aimPoint={x:p.x,z:p.z,ax:p.x,az:p.z}
      else{
        const fallback=ray.ray.intersectPlane(upperPlane,hitUp)
        aimPoint=fallback?{x:clamp(fallback.x,-7,12),z:clamp(fallback.z,-3.2,9.2),ax:fallback.x,az:fallback.z}:null
      }
    }else aimPoint=null
  }
  canvas.onpointerleave=()=>{aimPoint=null}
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
  return {keys,add,remove,reset,setVenue,jump,actors,syncProps,castAbility,
    get venue(){return currentVenue},
    aim(){return (view===0||view===2)&&aimPoint?{...aimPoint}:null},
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
    get props(){return props},
    dispose(){
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize',resize)
      renderer.dispose()
    }
  }
}
