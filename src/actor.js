import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {ball,box,tube,group,shadow,mesh,flat,paint,texture,batch} from './shapes.js'
import {costumes,floorY} from './shared.js'

const skin=['#ffb781','#b86c49','#f3ab78']
const dark='#292033',pale='#fff2d5'
const shoes='#482936'
const circle=new T.RingGeometry(.57,.6,64)
const smile=new T.TorusGeometry(.068,.011,6,16,Math.PI*.74)
// Map the stripe by height so it wraps the sweater's rounded sides continuously.
const sweater=new RoundedBoxGeometry(.68,.72,.47,2,.202)
const {position,uv}=sweater.attributes
for(let i=0;i<position.count;i++)uv.setXY(i,.5,.5+position.getY(i)/.72)
const fabrics=costumes.map(color=>new T.MeshStandardMaterial({
  roughness:.8,
  map:texture(4,256,(ctx,w,h)=>{
    ctx.fillStyle=color
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle=pale
    ctx.fillRect(0,94,w,37)
  })
}))
export const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))

export function performer(scene,user,local){
  const root=group(scene,user.x,floorY(user.x,user.z),user.z)
  root.name='actor'+user.slot
  root.rotation.y=user.a
  const shade=shadow(root,0,0,1.85,1.18)
  let ring,pointer
  if(local){
    ring=mesh(root,circle,flat('#ffdb78'),0,.018,0)
    ring.rotation.x=-Math.PI/2
    pointer=mesh(root,new T.ConeGeometry(.085,.17,3),ring.material,0,.026,.68)
    pointer.rotation.x=Math.PI/2
  }
  const hips=group(root,0,.85,0)
  const spine=group(hips)
  const head=group(spine,0,1.05,.02)
  const shirt=paint('#ffffff').clone(), face=paint(skin[0]).clone()
  ball(hips,dark,0,.012,0,.305,.17,.206)
  const torso=mesh(spine,sweater,fabrics[user.color],0,.335,0)
  box(spine,shirt,0,.065,0,.646,.145,.454,.07)
  tube(spine,face,0,.708,0,.14,.15,.17)
  tube(spine,shirt,0,.68,0,.2,.22,.085)
  const headStatic=group(head)
  ball(headStatic,face,0,0,0,.476,.46,.432)
  const eyes=[]
  for(const s of [-1,1]){
    ball(headStatic,face,s*.451,-.034,0,.092,.114,.087)
    ball(headStatic,'#d47a63',s*.486,-.033,.054,.044,.062,.037)
    const eye=group(head,s*.171,-.03,.397)
    eye.rotation.y=s*.34
    eyes.push(eye)
    ball(eye,'#261626',0,0,0,.044,.069,.026)
    ball(eye,pale,-.011,.028,.023,.012)
    const brow=ball(eye,shoes,0,.111,-.009,.064,.017,.021)
    brow.rotation.z=-s*.1
    const cheek=ball(headStatic,'#f58569',s*.267,-.117,.336,.072,.033,.014)
    cheek.rotation.y=s*.61
  }
  ball(headStatic,face,0,-.09,.43,.037,.033,.035)
  const mouth=mesh(headStatic,smile,shoes,0,-.128,.394)
  mouth.rotation.z=Math.PI*1.13
  mouth.rotation.x=-.42
  batch(headStatic)
  const styles=[group(head),group(head),group(head)]
  for(const [i,style] of styles.entries()){
    const hair=['#42232a','#221a29','#863937'][i]
    ball(style,hair,0,.185,-.087,.508,.431,.457)
    ball(style,hair,0,.003,-.232,.47,.395,.28)
    for(const s of [-1,1])ball(style,hair,s*.426,.13,.112,.069,.18,.104)
    if(i===0){
      for(const [x,y,z,r] of [[-.36,.256,.19,.177],[-.221,.337,.284,.198],[.01,.395,.262,.227],[.23,.385,.212,.195],[.372,.275,.17,.149],[-.194,.494,.04,.158]]){
        ball(style,hair,x,y,z,r*1.16,r,r)
      }
    }else if(i===1){
      ball(style,hair,0,.6,-.126,.276,.245,.268)
      tube(style,'#e0ac56',0,.49,-.12,.208,.227,.067)
      for(const s of [-1,1])ball(style,hair,s*.22,.326,.251,.285,.144,.17).rotation.z=-s*.55
    }else{
      ball(style,hair,0,.0,-.275,.545,.611,.323)
      box(style,hair,0,.319,.297,.802,.331,.267,.132)
      for(const s of [-1,1])ball(style,hair,s*.45,-.047,-.033,.103,.417,.266)
    }
    batch(style)
  }
  const batchedGroups=[headStatic,...styles]
  const limbs=[-1,1].map(s=>{
    const thigh=group(hips,s*.177,0,0)
    const shin=group(thigh,0,-.36,0)
    const foot=group(shin,0,-.35,0)
    tube(thigh,dark,0,-.178,0,.146,.123,.37)
    const shinMesh=group(shin)
    ball(shinMesh,dark,0,0,0,.124)
    tube(shinMesh,dark,0,-.152,0,.123,.115,.305)
    tube(shinMesh,pale,0,-.305,0,.105,.103,.117)
    batch(shinMesh)
    box(foot,shoes,0,-.017,.049,.278,.189,.42,.088)
    box(foot,pale,0,-.104,.052,.288,.08,.428,.037)
    box(foot,pale,0,.056,.115,.16,.026,.075,.012)
    batch(foot)
    const arm=group(spine,s*.338,.544,0)
    const forearm=group(arm,0,-.305,0)
    arm.name='shoulder'+s
    forearm.name='elbow'+s
    thigh.name='hip'+s
    shin.name='knee'+s
    const armMesh=group(arm)
    ball(armMesh,shirt,0,0,0,.126)
    tube(armMesh,shirt,0,-.145,0,.127,.118,.309)
    batch(armMesh)
    ball(forearm,shirt,0,0,0,.119)
    tube(forearm,shirt,0,-.123,0,.119,.102,.25)
    tube(forearm,pale,0,-.247,0,.104,.098,.071)
    ball(forearm,face,0,-.33,0,.1,.125,.103)
    ball(forearm,face,-s*.063,-.303,.063,.051,.065,.057)
    batch(forearm)
    batchedGroups.push(shinMesh,foot,armMesh,forearm)
    return {s,thigh,shin,foot,arm,forearm}
  })
  let cycle=0, gait=0, lastX=user.x,lastZ=user.z, lastColor=-1, lastHair=-1
  let seated=user.sitting?1:0
  function update(time,dt){
    const mix=1-Math.exp(-dt*14)
    const posMix=1-Math.exp(-dt*9.5)
    if(lastColor!==user.color){
      lastColor=user.color
      shirt.color.set(costumes[user.color])
      torso.material=fabrics[user.color]
    }
    if(lastHair!==user.hair){
      lastHair=user.hair
      face.color.set(skin[user.hair])
      styles.forEach((o,i)=>o.visible=i===user.hair)
    }
    const k=local?1:posMix
    root.position.x+=(user.x-root.position.x)*k
    root.position.z+=(user.z-root.position.z)*k
    root.position.y+=(floorY(root.position.x,root.position.z)-root.position.y)*(local?1:mix)
    root.rotation.y+=angleDelta(root.rotation.y,user.a)*(local?1:posMix)
    const travel=Math.hypot(root.position.x-lastX,root.position.z-lastZ)
    lastX=root.position.x;lastZ=root.position.z
    seated+=((user.sitting?1:0)-seated)*mix
    const speed=user.sitting?0:Math.min(1,travel/Math.max(.001,dt*2))
    gait+=(speed-gait)*mix
    cycle+=dt*10.4*gait
    const wave=Math.sin(cycle)*gait, breathe=Math.sin(time*2.5+user.slot)
    // Keep the hips on the 0.93 high seat, with the knees clear of its rim.
    hips.position.y=T.MathUtils.lerp(.85+Math.abs(wave)*.052,1.084,seated)
    hips.position.z=.17*seated
    const table=user.hold>=4&&user.hold!==5
    const carrying=table||user.hold===5
    const pose=carrying?0:user.pose
    const lean=pose===4?.94-.44*seated:pose===5?.23:.104*seated
    spine.rotation.x+=(lean-spine.rotation.x)*mix
    spine.rotation.y=-wave*(carrying?.035:.13)
    spine.scale.y=1+.012*breathe
    const gaze=pose===5?.43:pose===3?-.22:.025*breathe+(pose===0?.39*seated:0)
    head.rotation.x+=(gaze-head.rotation.x)*mix
    head.rotation.z+=((pose===1?-.11:0)-head.rotation.z)*mix
    for(const e of eyes)e.scale.y=(time+user.slot)%4.2<.115?.08:1
    for(const {s,arm,thigh,shin,foot,forearm} of limbs){
      const bend=Math.max(0,-s*Math.cos(cycle))*.68*gait
      thigh.rotation.x=T.MathUtils.lerp(-s*wave*.57-bend*.5,-1.51,seated)
      shin.rotation.x=T.MathUtils.lerp(bend,1.40+s*.04*breathe,seated)
      foot.rotation.x=T.MathUtils.lerp(-bend*.3,.23,seated)
      let x=s*wave*.51,z=s*(.19+.021*breathe),elbow=-.16,side=0
      if(carrying){
        // Reach just under the near edge of the tabletop or laptop.
        x=table?-1.12:-.92
        z=s*(table?.15:.05)
        elbow=table?-.245:-.51
        side=table?0:-s*.26
      }else if(user.sitting){
        x=-.36;z=s*.14;elbow=-1.13;side=-s*.55
      }
      if(pose===1&&s===-1){x=-.37;z=-2.13;elbow=-.33;side=-.67+.45*Math.sin(time*7)}
      if(pose===2&&s===1){x=-1.48;z=.38;elbow=-.08}
      if(pose===3){x=-.6;z=s*.54;side=-s*.73;elbow=-2.06}
      if(pose===4){x=-.52;z=s*.26;elbow=-.55;side=-s*1.02}
      if(pose===5){x=-.61;elbow=-1.95;side=-s*.68}
      if(pose===6){x=-.1;z=s*1.61;elbow=-.12}
      arm.rotation.x+=(x-arm.rotation.x)*mix
      arm.rotation.z+=(z-arm.rotation.z)*mix
      forearm.rotation.x+=(elbow-forearm.rotation.x)*mix
      forearm.rotation.z+=(side-forearm.rotation.z)*mix
    }
  }
  return {root,update,dispose(){
    root.removeFromParent()
    for(const grp of batchedGroups)grp.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
    for(const mat of [shirt,face,shade.material])mat.dispose()
    ring?.material.dispose()
    pointer?.geometry.dispose()
  }}
}
