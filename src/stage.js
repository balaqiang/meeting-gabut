import * as T from 'three'
import {group,mesh,plane,tube,put,box,line,ball,flat,glow,shadow,texture,batch} from './shapes.js'
import {LOWER_Y} from './shared.js'

const pi=Math.PI, gold='#e8ab51', brass='#ab6634', wood='#87402c'
let seed=125
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)

function floor(p){
  const map=texture(2048,1024,(c,w,h)=>{
    c.fillStyle='#572733';c.fillRect(0,0,w,h)
    for(let j=0;j<20;j++){
      let x=-rand()*480
      const y=j*h/20
      while(x<w){
        const l=350+rand()*250
        c.fillStyle='hsl('+(22+rand()*5)+' 53% '+(48+rand()*8)+'%)'
        c.fillRect(x,y,l-2,h/20-2)
        c.fillStyle='#ffc48188';c.fillRect(x,y,l-1,2)
        for(let i=0;i<100;i++){
          c.fillStyle=rand()<.5?'#ffe5ab16':'#66192811'
          c.fillRect(x+rand()*l,y+rand()*48,rand()*100,rand()*2)
        }
        for(const a of [x+9,x+l-10])for(const b of [y+10,y+39]){
          c.fillStyle='#53252266';c.beginPath();c.arc(a,b,1.7,0,2*pi);c.fill()
        }
        x+=l
      }
    }
    const g=c.createRadialGradient(1024,562,85,1024,562,985)
    g.addColorStop(0,'#ffcc7c44');g.addColorStop(.46,'#df783925');g.addColorStop(1,'#260c29dd')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    const d=c.createLinearGradient(0,0,0,h)
    for(const [f,v] of [[0,'#1c0c23ef'],[.28,'#2c122335'],[.58,'#56203a00'],[.84,'#672a3e16'],[1,'#52162b88']])d.addColorStop(f,v)
    c.fillStyle=d;c.fillRect(0,0,w,h)
    for(const [x,r] of [[432,238],[1024,330],[1610,238]]){
      c.save();c.translate(x,587);c.scale(1,.73)
      const spot=c.createRadialGradient(0,0,0,0,0,r)
      for(const [f,v] of [[0,'#fff1ac77'],[.72,'#ffdd9555'],[.91,'#ffe5ab44'],[1,'#ffd89800']])spot.addColorStop(f,v)
      c.fillStyle=spot;c.fillRect(-r,-r,r*2,r*2);c.restore()
    }
  })
  plane(p,flat('white',{map}),0,0,-.35,17,9.3).rotation.x=-pi/2
  box(p,'#481826',0,-.86,4,17,1.7,.6)
  for(const [y,h,col] of [[-.07,.13,wood],[-.162,.035,gold],[-.72,.07,wood],[-.79,.027,gold]]){
    box(p,col,0,y,4.32,17,h,.1,.012)
  }
  for(let i=-8;i<=8;i++){
    const x=i*.92
    if(Math.abs(x)>=4.45&&Math.abs(x)<=6.15)continue
    tube(p,brass,x,-.43,4.327,.116,.116,.064).rotation.x=pi/2
    ball(p,flatBulb,x,-.43,4.39,.076,.076,.038)
    glow(p,x,-.43,4.47,.77,.77,'#ff9736',.7)
  }
  // Lower floor deck right below the raised stage (y = LOWER_Y = -1.83).
  const lowerMap=texture(2048,1024,(c,w,h)=>{
    c.fillStyle='#2a1524';c.fillRect(0,0,w,h)
    for(let j=0;j<16;j++){
      let x=-rand()*420
      const y=j*h/16
      while(x<w){
        const l=280+rand()*220
        c.fillStyle='hsl('+(338+rand()*10)+' 34% '+(17+rand()*5)+'%)'
        c.fillRect(x,y,l-2,h/16-2)
        c.fillStyle='#ffca8618';c.fillRect(x,y,l-1,2)
        x+=l
      }
    }
    // Warm crimson carpet runner across the lower floor promenade & center aisle.
    c.fillStyle='#5c162d'
    c.fillRect(w*.12,h*.14,w*.76,h*.66)
    c.strokeStyle='#e8ab51aa';c.lineWidth=10
    c.strokeRect(w*.12+12,h*.14+12,w*.76-24,h*.66-24)
    c.fillStyle='#6e1c36'
    c.fillRect(w*.42,h*.68,w*.16,h*.32)
    c.strokeStyle='#e8ab5199';c.lineWidth=6
    c.strokeRect(w*.42+8,h*.68,w*.16-16,h*.32)
    for(const [x,y,r] of [[w*.5,h*.28,420],[w*.22,h*.35,280],[w*.78,h*.35,280]]){
      const spot=c.createRadialGradient(x,y,0,x,y,r)
      spot.addColorStop(0,'#ffcf8538');spot.addColorStop(.7,'#e07b3918');spot.addColorStop(1,'#14081900')
      c.fillStyle=spot;c.fillRect(x-r,y-r,r*2,r*2)
    }
  })
  plane(p,flat('white',{map:lowerMap}),0,LOWER_Y+.008,7.25,19,5.9).rotation.x=-pi/2
  box(p,'#3a192a',0,LOWER_Y-.13,7.25,19.4,.22,6.1)
  // Left & right staircases connecting the stage (y=0) and lower floor (y=LOWER_Y).
  const steps=7
  for(const s of [-1,1]){
    const cx=s*5.3
    for(let k=0;k<steps;k++){
      const topY=-(k+1)*Math.abs(LOWER_Y)/steps
      const h=topY-LOWER_Y
      const z=4.3+(k+.5)*(1.7/steps)
      box(p,'#481826',cx,LOWER_Y+h/2,z,1.54,Math.max(.08,h),1.7/steps+.02)
      box(p,wood,cx,topY-.02,z,1.58,.055,1.7/steps+.03,.01)
      box(p,gold,cx,topY+.008,z+.11,1.58,.024,.035)
    }
    for(const side of [-1,1]){
      const rx=cx+side*.78
      tube(p,brass,rx,.46,4.28,.038,.038,.94,10)
      ball(p,gold,rx,.96,4.28,.065)
      tube(p,brass,rx,LOWER_Y+.46,6.02,.038,.038,.94,10)
      ball(p,gold,rx,LOWER_Y+.96,6.02,.065)
      line(p,gold,[[rx,.92,4.28],[rx,LOWER_Y+.92,6.02]],.032)
    }
    glow(p,cx,LOWER_Y+.45,6.08,2.1,1.8,'#ffaa4e',.38)
  }
  // Decorative side lamps & velvet benches flanking the lower floor.
  for(const s of [-1,1]){
    const lx=s*8.35
    tube(p,brass,lx,LOWER_Y+.08,6.6,.22,.3,.16,16)
    tube(p,gold,lx,LOWER_Y+1.1,6.6,.034,.044,2.05,12)
    tube(p,flat('#ffd68c'),lx,LOWER_Y+2.15,6.6,.26,.42,.52,20)
    glow(p,lx,LOWER_Y+2.15,6.6,2.4,2.4,'#ff9b40',.44)
    box(p,'#57122a',lx,LOWER_Y+.36,8.05,.62,.42,1.9,.08)
    box(p,wood,lx,LOWER_Y+.14,8.05,.56,.26,1.82,.04)
  }
  // Low velvet & brass border separating lower floor from seating rows.
  for(const s of [-1,1]){
    for(const x of [s*1.55,s*4.8,s*8.05]){
      tube(p,brass,x,LOWER_Y+.44,9.18,.035,.045,.88,10)
      ball(p,gold,x,LOWER_Y+.9,9.18,.06)
    }
    line(p,'#9c2741',[[s*1.55,LOWER_Y+.72,9.18],[s*3.18,LOWER_Y+.54,9.18],[s*4.8,LOWER_Y+.72,9.18],[s*6.42,LOWER_Y+.54,9.18],[s*8.05,LOWER_Y+.72,9.18]],.03)
  }
}
const flatBulb=flat('#ffe4a2'), starMat=flat('#ffdc86')
function night(p){
  const map=texture(2048,1024,(c,w,h)=>{
    const g=c.createRadialGradient(1024,890,0,1024,650,1070)
    for(const [f,v] of [[0,'#987194'],[.28,'#594c81'],[.6,'#282952'],[1,'#0c0d27']])g.addColorStop(f,v)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let x=0;x<w;x++){
      const u=x*.051+Math.sin(x*.042)*.38
      c.fillStyle='rgba(11,4,34,'+(.145+.105*Math.sin(u)+.031*Math.sin(u*2))+')'
      c.fillRect(x,0,1,h)
    }
    for(let i=0;i<460;i++){
      const x=rand()*w,y=rand()*h,s=rand()**3*2.6+.65
      c.fillStyle='rgba(255,230,184,'+(rand()*.8+.16)+')'
      c.beginPath();c.arc(x,y,s,0,pi*2);c.fill()
      if(s>2.72){
        c.fillRect(x-s*2.6,y-1,s*5.2,2)
        c.fillRect(x-1,y-s*3.6,2,s*7.2)
      }
    }
  })
  plane(p,flat('white',{map}),0,4.8,-5.01,21,10)
  // Layered, scalloped flats at the back of the stage.
  for(let j=0;j<3;j++){
    const shape=new T.Shape()
    shape.moveTo(-9,-.1)
    for(let i=-9;i<9;i+=1.5){
      const y=.2+(.024*i*i)+.36*(2-j)+rand()*.42
      shape.lineTo(i,y)
      shape.bezierCurveTo(i+.18,y+.53,i+1.11,y+.88,i+1.5,y)
    }
    shape.lineTo(9,-.1)
    mesh(p,new T.ShapeGeometry(shape),flat(['#514369','#342f54','#211d38'][j]),0,-.48,-4.85+j*.16)
  }
  const moon=new T.Shape()
  const r=.76
  moon.absarc(0,0,r,pi*.31,pi*1.69,false)
  moon.absarc(.36,0,.631,-1.464,1.464,true)
  const crescent=mesh(p,new T.ExtrudeGeometry(moon,{depth:.08,bevelSize:.022,bevelThickness:.018,bevelSegments:3}),starMat,-2.86,4.5,-4.18)
  crescent.rotation.z=.4
  glow(p,-2.86,4.5,-4.39,4.6,4.6,'#ffae51',.32)
  const wire=flat('#b78a61')
  tube(p,wire,-3.11,6.6,-4.21,.008,.008,3,6)
  for(const [x,y,r] of [[-6.4,3.14,.28],[-5.08,5.1,.23],[-4.47,3.64,.13],[-1.1,5.47,.15],[1.66,4.64,.25],[3.26,3.66,.16],[4.48,5.29,.35],[6,4.14,.19]]){
    const shape=new T.Shape()
    for(let j=0;j<10;j++){
      const a=j*pi/5,l=j%2?.46*r:r
      shape[j?'lineTo':'moveTo'](l*Math.sin(a),l*Math.cos(a))
    }
    mesh(p,new T.ExtrudeGeometry(shape,{depth:.06,bevelEnabled:false}),starMat,x,y,-4.1).rotation.z=.16*Math.sin(x)
    tube(p,wire,x,(y+8)/2,-4.12,.007,.007,8-y,5)
    glow(p,x,y,-4.2,r*6,r*6,'#ffab4b',.28)
  }
}
function drapery(parent){
  const right=group(parent),top=group(parent)
  let p=parent
  function panel(nx,ny,fn){
    const g=new T.PlaneGeometry(1,1,nx,ny)
    const pos=g.attributes.position,colors=[]
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)+.5,v=pos.getY(i)+.5
      const [x,y,z,f]=fn(u,v)
      pos.setXYZ(i,x,y,z)
      const color=new T.Color('#320519').lerp(new T.Color('#be1834'),Math.max(0,Math.min(1,f)))
      colors.push(color.r,color.g,color.b)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    mesh(p,g,flat('white',{vertexColors:true,side:T.DoubleSide}))
  }
  for(const s of [-1,1]){
    p=s>0?right:parent
    for(const [layer,z] of [[0,-3.72],[1,-1.94],[2,.15]]){
      function pt(u,v){
        const y=v*8.6-.09,t=(y-2.15)/6
        const phase=u*10*pi+Math.sin(y*.87+u*4)*.35
        const ridge=(.5+.5*Math.sin(phase))
        const x=7.86+(layer-1)*.12-1.11*Math.pow(Math.abs(t),1.34)*(t<0?3.45:1.98)+u*(1.9+3*Math.abs(t))
        return [s*x,y,z+.24*ridge+u*.45,(.04+.94*ridge**1.7)*(.39+.6*Math.sin(pi*v))*(1-.63*u)*(.5+layer*.25)]
      }
      panel(128,48,pt)
      const points=Array.from({length:42},(_,i)=>pt(.025,i/41).slice(0,3))
      line(p,brass,points,.027)
      if(layer===2){
        for(let i=0;i<3;i++)line(p,gold,[[s*7.77,2.23+i*.06,.22],[s*8.27,2.15+i*.06,.61],[s*9.55,2.5+i*.06,.69]],.041)
        line(p,gold,[[s*8.05,2.23,.47],[s*7.74,1.81,.51],[s*7.67,1.02,.55]],.038)
        ball(p,gold,s*7.67,1.09,.55,.097)
        tube(p,gold,s*7.67,.88,.55,.066,.14,.3)
      }
    }
  }
  p=top
  for(let j=-2;j<=2;j++){
    function valance(u,v){
      const curve=Math.sin(u*pi)
      const phase=v*32+u*2+curve*3
      const y=6.64-(j===0?.87:1.1)*curve**.72+v*2.5
      return [(j+u-.5)*5.5,y,.32+curve*.2+.09*Math.sin(phase),(.38+.34*Math.sin(phase))*(1-.8*v)]
    }
    panel(60,84,valance)
    for(const v of [0,.046])line(p,gold,Array.from({length:33},(_,i)=>valance(i/32,v).slice(0,3)),v?.017:.036)
  }
  return {right,top}
}
function auditorium(scene){
  const hall=group(scene)
  box(hall,'#1e1124',0,-1.97,10,34,.2,14)
  box(hall,'#231325',0,3.85,16.36,30,13,.32)
  for(let row=0;row<6;row++){
    for(let i=-8;i<=8;i++){
      const x=(i+.5*(row%2))*1.07
      if(Math.abs(x)<1.55)continue
      const seat=group(hall,x,-1.18+.24*row+.009*x*x,10.2+row*1.05-.014*x*x)
      seat.rotation.y=x*.051
      box(seat,'#60152a',0,.27,0,.98,1.13,.24,.12)
      box(seat,'#9c2741',0,.29,-.096,.87,.97,.16,.079)
      box(seat,'#751631',0,-.089,-.29,.88,.158,.59,.077)
    }
    box(hall,'#2e1428',0,.22*row-1.82,9.8+1.05*row,22,.32,1.05)
    box(hall,brass,0,.22*row-1.71,9.26+1.05*row,2.7,.036,.036)
  }
  for(let i=-5;i<=5;i++){
    box(hall,'#501328',i*2.3,4.52,16,2.21,8,.26)
    box(hall,brass,i*2.3+1.1,4.52,15.87,.05,8,.08)
    tube(hall,flatBulb,i*2.3,3.49,15.68,.15,.15,.51)
    glow(hall,i*2.3,3.49,15.41,2.45,2.45,'#ff9750',.59)
  }
  for(const s of [-1,1]){
    box(hall,'#291629',s*12,4,10,.21,12,13)
    for(let i=0;i<6;i++){
      tube(hall,flatBulb,s*11.7,3,5+i*1.98,.12,.12,.55)
      box(hall,'#561a31',s*11.86,4,5+i*1.98,.15,10,1.88)
    }
  }
  batch(hall)
  return hall
}
function backstage(scene){
  const wing=group(scene)
  const sign=texture(768,180,c=>{
    c.fillStyle='#241727';c.fillRect(0,0,768,180)
    c.strokeStyle='#cb9059';c.lineWidth=5;c.strokeRect(12,12,744,156)
    c.fillStyle='#ffda96';c.font='bold 60px sans-serif';c.textAlign='center'
    c.fillText('AREA SAMPING',384,113)
  })
  box(wing,'#423747',10.7,-.34,-.35,6.4,.69,9.3)
  box(wing,'#2a2339',11,4,-4.89,7,8,.18)
  for(let i=0;i<10;i++)box(wing,'#433547',7.76+i*.68,4,-4.74,.61,8,.13)
  for(const x of [7.55,13.44])box(wing,brass,x,3.9,-4.57,.09,7.8,.08)
  plane(wing,flat('white',{map:sign}),10.52,3.35,-4.57,4.71,1.104)
  for(let i=-9;i<=9;i++)box(wing,starMat,7.54,.02,i*.46,.092,.017,.27)
  for(let j=0;j<3;j++){
    for(const s of [-1,1]){
      box(wing,'#a69072',10,.009,(j-1)*2.5+s*.824,2.48,.006,.034)
      box(wing,'#a69072',10+1.23*s,.009,(j-1)*2.5,.034,.006,1.66)
    }
  }
  for(const x of [8.4,12.7]){
    tube(wing,flatBulb,x,4.66,-4.39,.18,.18,.34)
    glow(wing,x,4.66,-4.2,3.3,3.3,'#ffb865',.53)
  }
  box(wing,'#2a1d33',13.91,3,-.2,.13,7,9.2)
  batch(wing)
  return wing
}
function props(scene){
  const plant=group(scene),stool=group(scene),chair=group(scene),lamp=group(scene)
  shadow(plant,0,0,2.1,1.21)
  tube(plant,'#bc5b39',0,.36,0,.43,.32,.68)
  tube(plant,'#da7747',0,.65,0,.464,.464,.15)
  tube(plant,'#482134',0,.73,0,.411,.411,.025)
  for(let i=0;i<19;i++){
    const branch=group(plant,0,.7,0)
    branch.rotation.y=i*2.4
    const l=.67+rand()*.98
    branch.rotation.z=(.18+rand()*.95)
    tube(branch,'#376455',0,l*.38,0,.018,.022,l*.76,7)
    ball(branch,['#5e995d','#43846d','#276458'][i%3],0,l*.8,0,.177,l*.37,.069).rotation.z=.24
  }
  shadow(stool,0,0,1.9,1.25)
  tube(stool,'#d48745',0,.86,0,.46,.46,.144)
  tube(stool,wood,0,.75,0,.368,.384,.109)
  for(const s of [-1,1])for(const t of [-1,1]){
    const leg=tube(stool,wood,s*.231,.37,t*.231,.063,.04,.75)
    leg.rotation.set(-t*.119,0,s*.119)
    box(stool,wood,s*.24,.284,0,.045,.064,.51)
    box(stool,wood,0,.284,t*.24,.51,.064,.045)
    box(chair,wood,s*.597,.193,t*.44,.116,.376,.116,.028)
  }
  shadow(chair,0,0,3.34,2.38)
  const teal='#206165',light='#368587'
  box(chair,teal,0,.52,0,1.64,.42,1.28,.148)
  box(chair,teal,0,1.056,-.48,1.68,1.46,.389,.183).rotation.x=-.14
  box(chair,light,0,1.29,-.26,1.29,.92,.343,.161).rotation.x=-.16
  box(chair,light,0,.759,.12,1.21,.29,1.031,.14)
  for(const s of [-1,1]){
    box(chair,teal,s*.716,.846,0,.35,.69,1.347,.172)
    ball(chair,'#205659',s*.225,1.35,-.082,.039)
  }
  shadow(lamp,0,0,1.5,1)
  tube(lamp,brass,0,.072,0,.24,.33,.14)
  tube(lamp,gold,0,1.12,0,.034,.048,2.22)
  ball(lamp,brass,0,1.81,0,.089,.154,.089)
  tube(lamp,flat('#ffd68c'),0,2.24,0,.315,.526,.648,32)
  for(const [y,r] of [[1.91,.537],[2.57,.33]])tube(lamp,brass,0,y,0,r,r,.041)
  ball(lamp,gold,0,2.626,0,.066)
  glow(lamp,0,2.25,.32,2.8,2.8,'#ff9b40',.52)
  glow(lamp,0,.016,0,3,3,'#ffaf49',.45,true)
  put(lamp,new T.PointLight('#ffb863',5.5,4),0,2.16,0)
  const desk=group(scene),computer=group(scene)
  shadow(desk,0,0,3.38,1.96)
  for(const s of [-1,1])for(const t of [-1,1]){
    box(desk,wood,s*.82,.504,t*.398,.115,1.008,.115,.022)
    box(desk,gold,s*.82,.073,t*.398,.118,.122,.118,.012)
  }
  box(desk,wood,0,.94,0,1.81,.2,.932,.036)
  box(desk,'#db8947',0,1.058,0,2,.128,1.08,.045)
  box(desk,gold,0,.991,0,1.96,.021,1.022)
  const shell='#272b42',silver='#9193a5'
  shadow(computer,0,0,1.48,.9,.48)
  box(computer,silver,0,.032,0,.875,.056,.534,.019)
  box(computer,shell,0,.064,-.04,.784,.014,.266)
  box(computer,'#696682',0,.064,.169,.262,.012,.112)
  const screen=group(computer,0,.045,-.244)
  screen.rotation.x=-.21
  box(screen,shell,0,.292,0,.882,.59,.054,.026)
  box(screen,flat('#84d4ee'),0,.295,.03,.812,.51,.012)
  box(screen,flat('#d0faf8'),0,.29,.038,.526,.36,.004)
  for(let i=0;i<4;i++)box(screen,flat('#5993c3'),-.05,.39-.068*i,.045,.337-i*.027,.017,.006)
  ball(screen,'#dcddeb',0,.297,-.032,.064,.064,.008)
  const models=[plant,stool,chair,lamp,desk,computer]
  models.forEach(batch)
  for(let i=0;i<3;i++){
    const extra=desk.clone()
    scene.add(extra);models.push(extra)
  }
  return models
}
export function stage(scene){
  scene.background=new T.Color('#100919')
  scene.add(new T.HemisphereLight('#fff0f9','#f6a78b',1.52))
  put(scene,new T.DirectionalLight('#ffe1af',2.06),5,9,5)
  put(scene,new T.DirectionalLight('#ffcb8e',2.62),-4,5,-5)
  const set=group(scene)
  floor(set);night(set);batch(set)
  const {right,top}=drapery(group(scene)),hall=auditorium(scene),wing=backstage(scene)
  const beam=texture(256,512,(c,w,h)=>{
    for(let y=0;y<h;y++){
      const v=y/h,r=12+v*116
      const g=c.createLinearGradient(128-r,0,128+r,0)
      for(const [f,a] of [[0,0],[.1,.29],[.32,.84],[.5,1],[.68,.84],[.9,.29],[1,0]])g.addColorStop(f,'rgba(255,255,255,'+a*(1-v**3)**2+')')
      c.fillStyle=g;c.fillRect(0,y,w,1)
    }
  })
  for(const s of [-1,1]){
    const light=plane(scene,flat(s>0?'#ffd5a6':'#b7cfff',{transparent:true,map:beam,opacity:.43,depthWrite:false,blending:T.AdditiveBlending}),s*3.31,3.5,-2.59,4.6,10.7)
    light.rotation.z=-s*.63
    const light2=light.clone()
    light2.material=light.material.clone()
    light2.material.opacity=.18
    light2.position.set(s*5.82,3.5,-2.75)
    light2.rotation.z=-s*.34
    scene.add(light2)
  }
  const dustGeo=new T.BufferGeometry()
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:180},()=>[(rand()-.5)*15,rand()*7,rand()*6-4]).flat(),3))
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#ffe0a8',size:.022,transparent:true,opacity:.7,depthWrite:false}))
  scene.add(dust)
  return {models:props(scene),dust,right,top,wing,hall}
}
