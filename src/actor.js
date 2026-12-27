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
    const table=user.hold>=4&&user.hold!==5
    const carrying=table||user.hold===5
    const pose=carrying?0:user.pose
    const dance=pose===8?Math.sin(time*7.2):0
    const hop=pose===9&&!user.sitting?Math.max(0,Math.sin(time*6.6))**2*.28:0
    const senam=pose===13?Math.sin(time*5.2):0
    const senamUp=.5+.5*senam
    const jog=pose===14?Math.sin(time*10.5):0
    const discoBeat=pose===15?Math.sin(time*3.2):0
    const discoPhase=pose===15?Math.sin(time*6.4):0
    const zenFloat=pose===16&&!user.sitting?.26+.11*Math.sin(time*2.2):0
    const bounce=user.sitting?0
      :pose===8?Math.abs(dance)*.075
      :pose===9?hop
      :pose===13?(senamUp-.5)*.16
      :pose===14?Math.abs(jog)*.11
      :pose===15?Math.abs(discoPhase)*.07
      :pose===16?zenFloat:0
    // Keep the hips on the 0.93 high seat, with the knees clear of its rim.
    hips.position.y=T.MathUtils.lerp(.85+Math.abs(wave)*.052+bounce,1.084,seated)
    hips.position.z=.17*seated
    shade.scale.setScalar(1-Math.max(0,bounce)*.65)
    const lean=pose===4?.94-.44*seated:pose===5?.23:pose===10?-.05:pose===9?-.08+.06*Math.sin(time*6.6):pose===14?.15:pose===16?-.04:.104*seated
    const tilt=pose===8?.14*Math.sin(time*3.6):pose===12?.09*Math.sin(time*2.8):pose===13?.2*Math.sin(time*2.6):pose===15?.18*discoBeat:0
    const twist=pose===8?.24*Math.sin(time*3.6):pose===14?.16*jog:pose===15?.26*discoBeat:-wave*(carrying?.035:.13)
    spine.rotation.x+=(lean-spine.rotation.x)*mix
    spine.rotation.y+=(twist-spine.rotation.y)*mix
    spine.rotation.z+=(tilt-spine.rotation.z)*mix
    spine.scale.y=1+.012*breathe
    const gaze=pose===5?.43:pose===3?-.22:pose===9?-.18:pose===10?-.08:pose===11?.14:pose===7?.06*Math.sin(time*9.5):pose===8?.08*Math.sin(time*7.2):pose===13?-.08*senamUp:pose===15?-.12*Math.abs(discoPhase):pose===16?.12+.04*Math.sin(time*2.2):.025*breathe+(pose===0?.39*seated:0)
    const headTilt=pose===1?-.11:pose===8?-.14*Math.sin(time*3.6):pose===11?.18+.04*Math.sin(time*1.8):pose===12?.12*Math.sin(time*2.8):pose===13?-.16*Math.sin(time*2.6):pose===15?-.15*discoBeat:0
    head.rotation.x+=(gaze-head.rotation.x)*mix
    head.rotation.z+=(headTilt-head.rotation.z)*mix
    for(const e of eyes)e.scale.y=pose===16?.1:((time+user.slot)%4.2<.115?.08:1)
    for(const {s,arm,thigh,shin,foot,forearm} of limbs){
      const bend=Math.max(0,-s*Math.cos(cycle))*.68*gait
      const danceBend=pose===8&&!user.sitting?Math.max(0,s*dance)*.34:0
      const hopBend=hop*2.1
      const senamSquat=pose===13&&!user.sitting?(1-senamUp)*.55:0
      const jogLift=pose===14&&!user.sitting?Math.max(0,s*jog):0
      const discoLeg=pose===15&&!user.sitting?Math.max(0,s*discoPhase)*.35:0
      const zenLeg=pose===16&&!user.sitting?1:0
      thigh.rotation.x=T.MathUtils.lerp(-s*wave*.57-bend*.5-danceBend*.6-hopBend*.55-senamSquat*.9-jogLift*1.15-discoLeg*.5-zenLeg*1.22,-1.51,seated)
      thigh.rotation.z=T.MathUtils.lerp((pose===13&&!user.sitting?s*senamUp*.32:0)+zenLeg*s*.42,0,seated)
      shin.rotation.x=T.MathUtils.lerp(bend+danceBend*1.1+hopBend*1.1+senamSquat*1.6+jogLift*1.55+discoLeg*.9+zenLeg*1.65,1.40+s*.04*breathe,seated)
      foot.rotation.x=T.MathUtils.lerp(-bend*.3-hopBend*.35-senamSquat*.45+jogLift*.35,.23,seated)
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
      if(pose===7){
        const clap=Math.abs(Math.sin(time*9.5))
        x=-1.02;z=s*(-.22+.26*clap);elbow=-1.18;side=-s*(.62-.34*clap)
      }
      if(pose===8){
        x=-1.35+s*.65*dance;z=s*(.68+.28*Math.cos(time*7.2));elbow=-.95-.35*s*dance;side=-s*.25
      }
      if(pose===9){
        const pump=Math.sin(time*8.5)
        x=-2.45+.28*pump;z=s*(.5+.14*pump);elbow=-.32+.22*pump;side=0
      }
      if(pose===10){
        if(s===-1){x=-2.05;z=-.88;elbow=-1.55;side=.78}
        else{x=.05;z=.12;elbow=-.12;side=0}
      }
      if(pose===11){
        if(s===-1){x=-1.28;z=.24;elbow=-1.72+.08*Math.sin(time*3.2);side=.56}
        else{x=-.78;z=-.48;elbow=-1.48;side=-.36}
      }
      if(pose===12){
        x=-2.85;z=s*.56;elbow=-.55;side=-s*1.25
      }
      if(pose===13){
        x=-.25-2.15*senamUp;z=s*(.25+1.35*Math.sin(senamUp*Math.PI*.75));elbow=-.25-.45*(1-senamUp);side=-s*.2*senamUp
      }
      if(pose===14){
        x=-.2-s*jog*.95;z=s*.24;elbow=-1.48;side=-s*.12
      }
      if(pose===15){
        const activeSide=discoBeat>=0?1:-1
        if(s===activeSide){
          const reach=.5+.5*discoPhase
          x=-2.45+.95*(1-reach);z=s*(.78-.45*(1-reach));elbow=-.18-.9*(1-reach);side=-s*.3*(1-reach)
        }else{
          x=-.18;z=s*.62;elbow=-1.35;side=-s*.72
        }
      }
      if(pose===16){
        x=-.48;z=s*(.52+.06*Math.sin(time*2.2));elbow=-1.05;side=-s*.24
      }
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
