import * as T from 'three'
import {group,mesh,plane,tube,put,box,line,ball,flat,glow,shadow,texture,batch} from './shapes.js'
import {LOWER_Y,validVenue} from './shared.js'

const pi=Math.PI, gold='#e8ab51', brass='#ab6634', wood='#87402c'
let seed=125
const resetSeed=(v=125)=>{seed=v}
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const flatBulb=flat('#ffe4a2'), starMat=flat('#ffdc86')

// ---------------------------------------------------------------------------
// Shared interactive furniture & prop models (reused across all venues)
// ---------------------------------------------------------------------------
function props(scene){
  resetSeed(901)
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
  // Recolor only furniture. Scenery shares cached paints, so isolate these
  // materials once and let any newly spawned props inherit the same finish.
  const palette={
    '87402c':['#303d57','#413239'], 'db8947':['#c6deed','#eed5b5'],
    'd48745':['#97c6d9','#ffc58c'], 'e8ab51':['#78ebff','#ffbd76'],
    '206165':['#264464','#52343b'], '368587':['#5898bd','#ce7951'],
    'bc5b39':['#c0d9e9','#dbc6ad'], 'da7747':['#557493','#814432'],
    'ab6634':['#586c89','#7e5440'], 'ffd68c':['#b2f4ff','#ffdbad'],
    'ff9b40':['#64d9ff','#ff934f'], 'ffaf49':['#76d5ff','#ffaa61'],
    '84d4ee':['#81e7ff','#ffc38d'], '5993c3':['#3f82b8','#c26037']
  }
  const finishes=new Map()
  for(const model of models)model.traverse(o=>{
    if(!o.isMesh)return
    const mat=o.material
    const key=mat.color.getHexString()
    if(!palette[key])return
    if(!finishes.has(mat))finishes.set(mat,{material:mat.clone(),key})
    o.material=finishes.get(mat).material
  })
  const lampLight=lamp.children.find(c=>c.isPointLight)
  function tint(venue){
    const n=venue==='moon'?0:venue==='mars'?1:-1
    lampLight.color.set(['#8acfff','#ffba79'][n]||'#ffb863')
    for(const {material,key} of finishes.values()){
      material.color.set(palette[key][n]||'#'+key)
      if(material.emissive&&key==='e8ab51'){
        material.emissive.copy(material.color)
        material.emissiveIntensity=n<0?0:.55
      }
    }
  }
  return {models,tint}
}

// ---------------------------------------------------------------------------
// Shared helper: stairs & backstage frame for custom venues
// ---------------------------------------------------------------------------
function buildStairs(p,{riser,tread,trim,rail,glowColor}){
  const steps=7
  for(const s of [-1,1]){
    const cx=s*5.3
    for(let k=0;k<steps;k++){
      const topY=-(k+1)*Math.abs(LOWER_Y)/steps
      const h=topY-LOWER_Y
      const z=4.3+(k+.5)*(1.7/steps)
      box(p,riser,cx,LOWER_Y+h/2,z,1.54,Math.max(.08,h),1.7/steps+.02)
      box(p,tread,cx,topY-.02,z,1.58,.055,1.7/steps+.03,.01)
      box(p,trim,cx,topY+.008,z+.11,1.58,.024,.035)
    }
    for(const side of [-1,1]){
      const rx=cx+side*.78
      tube(p,rail,rx,.46,4.28,.038,.038,.94,10)
      ball(p,trim,rx,.96,4.28,.065)
      tube(p,rail,rx,LOWER_Y+.46,6.02,.038,.038,.94,10)
      ball(p,trim,rx,LOWER_Y+.96,6.02,.065)
      line(p,trim,[[rx,.92,4.28],[rx,LOWER_Y+.92,6.02]],.032)
    }
    glow(p,cx,LOWER_Y+.45,6.08,2.1,1.8,glowColor,.38)
  }
}

function buildSciFiWing(root,{label,deck,wall,panelCol,trim,lampCol,glowCol,borderCol}){
  const wing=group(root)
  const sign=texture(768,180,c=>{
    c.fillStyle=wall;c.fillRect(0,0,768,180)
    c.strokeStyle=trim;c.lineWidth=6;c.strokeRect(12,12,744,156)
    c.fillStyle=lampCol;c.font='bold 56px sans-serif';c.textAlign='center'
    c.fillText(label,384,113)
  })
  box(wing,deck,10.7,-.34,-.35,6.4,.69,9.3)
  box(wing,wall,11,4,-4.89,7,8,.18)
  for(let i=0;i<10;i++)box(wing,panelCol,7.76+i*.68,4,-4.74,.61,8,.13)
  for(const x of [7.55,13.44])box(wing,trim,x,3.9,-4.57,.09,7.8,.08)
  plane(wing,flat('white',{map:sign}),10.52,3.35,-4.57,4.71,1.104)
  for(let i=-9;i<=9;i++)box(wing,flat(lampCol),7.54,.02,i*.46,.092,.017,.27)
  for(let j=0;j<3;j++){
    for(const s of [-1,1]){
      box(wing,borderCol,10,.009,(j-1)*2.5+s*.824,2.48,.006,.034)
      box(wing,borderCol,10+1.23*s,.009,(j-1)*2.5,.034,.006,1.66)
    }
  }
  for(const x of [8.4,12.7]){
    tube(wing,flat(lampCol),x,4.66,-4.39,.18,.18,.34)
    glow(wing,x,4.66,-4.2,3.3,3.3,glowCol,.48)
  }
  box(wing,wall,13.91,3,-.2,.13,7,9.2)
  batch(wing)
  return wing
}

// ---------------------------------------------------------------------------
// VENUE 1: TEATER UTAMA (Classic Theater)
// ---------------------------------------------------------------------------
function theaterFloor(p){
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
  buildStairs(p,{riser:'#481826',tread:wood,trim:gold,rail:brass,glowColor:'#ffaa4e'})
  for(const s of [-1,1]){
    const lx=s*8.35
    tube(p,brass,lx,LOWER_Y+.08,6.6,.22,.3,.16,16)
    tube(p,gold,lx,LOWER_Y+1.1,6.6,.034,.044,2.05,12)
    tube(p,flat('#ffd68c'),lx,LOWER_Y+2.15,6.6,.26,.42,.52,20)
    glow(p,lx,LOWER_Y+2.15,6.6,2.4,2.4,'#ff9b40',.44)
    box(p,'#57122a',lx,LOWER_Y+.36,8.05,.62,.42,1.9,.08)
    box(p,wood,lx,LOWER_Y+.14,8.05,.56,.26,1.82,.04)
  }
  for(const s of [-1,1]){
    for(const x of [s*1.55,s*4.8,s*8.05]){
      tube(p,brass,x,LOWER_Y+.44,9.18,.035,.045,.88,10)
      ball(p,gold,x,LOWER_Y+.9,9.18,.06)
    }
    line(p,'#9c2741',[[s*1.55,LOWER_Y+.72,9.18],[s*3.18,LOWER_Y+.54,9.18],[s*4.8,LOWER_Y+.72,9.18],[s*6.42,LOWER_Y+.54,9.18],[s*8.05,LOWER_Y+.72,9.18]],.03)
  }
}

function theaterNight(p){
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

function theaterAuditorium(root){
  const hall=group(root)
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

function buildTheater(scene,root){
  resetSeed(125)
  scene.background=new T.Color('#100919')
  scene.fog=null
  root.add(new T.HemisphereLight('#fff0f9','#f6a78b',1.52))
  put(root,new T.DirectionalLight('#ffe1af',2.06),5,9,5)
  put(root,new T.DirectionalLight('#ffcb8e',2.62),-4,5,-5)
  const set=group(root)
  theaterFloor(set);theaterNight(set);batch(set)
  const {right,top}=drapery(group(root))
  const hall=theaterAuditorium(root)
  const wing=buildSciFiWing(root,{
    label:'AREA SAMPING',deck:'#423747',wall:'#2a2339',panelCol:'#433547',
    trim:brass,lampCol:'#ffe4a2',glowCol:'#ffb865',borderCol:'#a69072'
  })
  const beam=texture(256,512,(c,w,h)=>{
    for(let y=0;y<h;y++){
      const v=y/h,r=12+v*116
      const g=c.createLinearGradient(128-r,0,128+r,0)
      for(const [f,a] of [[0,0],[.1,.29],[.32,.84],[.5,1],[.68,.84],[.9,.29],[1,0]])g.addColorStop(f,'rgba(255,255,255,'+a*(1-v**3)**2+')')
      c.fillStyle=g;c.fillRect(0,y,w,1)
    }
  })
  for(const s of [-1,1]){
    const light=plane(root,flat(s>0?'#ffd5a6':'#b7cfff',{transparent:true,map:beam,opacity:.43,depthWrite:false,blending:T.AdditiveBlending}),s*3.31,3.5,-2.59,4.6,10.7)
    light.rotation.z=-s*.63
    const light2=light.clone()
    light2.material=light.material.clone()
    light2.material.opacity=.18
    light2.position.set(s*5.82,3.5,-2.75)
    light2.rotation.z=-s*.34
    root.add(light2)
  }
  const dustGeo=new T.BufferGeometry()
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:180},()=>[(rand()-.5)*15,rand()*7,rand()*6-4]).flat(),3))
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#ffe0a8',size:.022,transparent:true,opacity:.7,depthWrite:false}))
  root.add(dust)
  return {
    right,top,wing,hall,
    update(t){
      dust.position.y=.16*Math.sin(t*.56)
      dust.position.x=.29*Math.sin(t*.37)
    }
  }
}

// ---------------------------------------------------------------------------
// VENUE 2: BULAN (MOON) — Low-gravity lunar crater station + glowing Earth
// ---------------------------------------------------------------------------
function buildMoon(scene,root){
  resetSeed(404)
  scene.background=new T.Color('#040610')
  scene.fog=new T.FogExp2('#070c1b',0.011)
  root.add(new T.HemisphereLight('#dbeaff','#8495bd',1.48))
  put(root,new T.DirectionalLight('#ffe5cf',.75),-2,3,8)
  put(root,new T.DirectionalLight('#e4f0ff',2.35),6,11,5)
  put(root,new T.DirectionalLight('#6eb4ff',1.45),-5,6,-6)

  const set=group(root)
  const lunarMap=texture(2048,1024,(c,w,h)=>{
    c.fillStyle='#6c7484';c.fillRect(0,0,w,h)
    // Regolith speckle & subtle lunar base grid panels
    for(let i=0;i<1800;i++){
      const x=rand()*w,y=rand()*h,r=1+rand()*4.5
      c.fillStyle=rand()<.5?'rgba(218,230,255,0.16)':'rgba(32,38,54,0.22)'
      c.beginPath();c.arc(x,y,r,0,2*pi);c.fill()
    }
    // Lunar craters stamped on stage floor
    for(let i=0;i<26;i++){
      const x=rand()*w,y=rand()*h,r=22+rand()*74
      const g=c.createRadialGradient(x-r*.18,y-r*.18,r*.1,x,y,r)
      g.addColorStop(0,'rgba(44,49,64,0.52)')
      g.addColorStop(.72,'rgba(56,63,80,0.34)')
      g.addColorStop(.88,'rgba(216,232,255,0.28)')
      g.addColorStop(1,'rgba(108,116,132,0)')
      c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,2*pi);c.fill()
    }
    // Center glowing lunar landing pad emblem
    c.strokeStyle='rgba(125,220,255,0.45)';c.lineWidth=6
    c.beginPath();c.arc(w*.5,h*.55,210,0,2*pi);c.stroke()
    c.setLineDash([28,18])
    c.beginPath();c.arc(w*.5,h*.55,255,0,2*pi);c.stroke()
    c.setLineDash([])
    // Soft moonbeam spotlights
    for(const [x,r] of [[440,260],[1024,360],[1600,260]]){
      const spot=c.createRadialGradient(x,560,0,x,560,r)
      spot.addColorStop(0,'rgba(195,235,255,0.32)')
      spot.addColorStop(.7,'rgba(120,185,255,0.12)')
      spot.addColorStop(1,'rgba(10,16,34,0)')
      c.fillStyle=spot;c.fillRect(x-r,560-r,r*2,r*2)
    }
  })
  plane(set,flat('white',{map:lunarMap}),0,0,-.35,17,9.3).rotation.x=-pi/2
  box(set,'#394052',0,-.86,4,17,1.7,.6)
  for(const [y,h,col] of [[-.07,.13,'#8894aa'],[-.162,.038,'#7adfff'],[-.72,.07,'#556077'],[-.79,.03,'#7adfff']]){
    box(set,col,0,y,4.32,17,h,.1,.012)
  }
  const cyanBulb=flat('#b8f3ff')
  for(let i=-8;i<=8;i++){
    const x=i*.92
    if(Math.abs(x)>=4.45&&Math.abs(x)<=6.15)continue
    tube(set,'#5d6982',x,-.43,4.327,.11,.11,.064).rotation.x=pi/2
    ball(set,cyanBulb,x,-.43,4.39,.076,.076,.038)
    glow(set,x,-.43,4.47,.82,.82,'#5ccdff',.65)
  }

  // Lower lunar crater floor
  const lowerMoonMap=texture(2048,1024,(c,w,h)=>{
    c.fillStyle='#454c5e';c.fillRect(0,0,w,h)
    for(let i=0;i<1400;i++){
      c.fillStyle=rand()<.5?'rgba(210,226,255,0.12)':'rgba(18,22,34,0.22)'
      c.beginPath();c.arc(rand()*w,rand()*h,1.5+rand()*4,0,2*pi);c.fill()
    }
    for(let i=0;i<18;i++){
      const x=rand()*w,y=rand()*h,r=28+rand()*80
      const g=c.createRadialGradient(x,y,r*.1,x,y,r)
      g.addColorStop(0,'rgba(24,28,42,0.5)')
      g.addColorStop(.82,'rgba(170,210,255,0.2)')
      g.addColorStop(1,'rgba(69,76,94,0)')
      c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,2*pi);c.fill()
    }
    c.strokeStyle='rgba(122,223,255,0.45)';c.lineWidth=8
    c.strokeRect(w*.12,h*.14,w*.76,h*.66)
    c.fillStyle='rgba(122,223,255,0.08)'
    c.fillRect(w*.42,h*.68,w*.16,h*.32)
  })
  plane(set,flat('white',{map:lowerMoonMap}),0,LOWER_Y+.008,7.25,19,5.9).rotation.x=-pi/2
  box(set,'#2d3344',0,LOWER_Y-.13,7.25,19.4,.22,6.1)
  buildStairs(set,{riser:'#363e52',tread:'#7d889e',trim:'#7adfff',rail:'#5c6780',glowColor:'#63d3ff'})

  // Lunar surface beacons & craters on lower deck edges
  for(const s of [-1,1]){
    const lx=s*8.35
    tube(set,'#5c6780',lx,LOWER_Y+.08,6.6,.24,.32,.16,16)
    tube(set,'#a8b6cc',lx,LOWER_Y+1.15,6.6,.038,.05,2.15,12)
    ball(set,cyanBulb,lx,LOWER_Y+2.3,6.6,.18)
    glow(set,lx,LOWER_Y+2.3,6.6,2.5,2.5,'#64d4ff',.52)
    // Lunar boulders flanking lower zone
    ball(set,'#5c6478',s*8.6,LOWER_Y+.35,8.0,.72,.45,.62)
    ball(set,'#4d5468',s*8.0,LOWER_Y+.22,8.55,.45,.32,.42)
  }

  // Deep starfield sky + glowing Earth!
  const skyMap=texture(2048,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'#02030a');g.addColorStop(.68,'#060b1c');g.addColorStop(1,'#141e38')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    // Subtle Milky Way band
    c.save();c.translate(w*.62,h*.36);c.rotate(-.38)
    const mw=c.createRadialGradient(0,0,10,0,0,580)
    mw.addColorStop(0,'rgba(120,165,255,0.16)');mw.addColorStop(.5,'rgba(85,110,195,0.08)');mw.addColorStop(1,'rgba(0,0,0,0)')
    c.fillStyle=mw;c.scale(2.4,.42);c.fillRect(-600,-600,1200,1200);c.restore()
    for(let i=0;i<900;i++){
      const x=rand()*w,y=rand()*h,s=rand()**3*2.4+.55
      const tint=rand()<.2?'rgba(170,220,255,':rand()<.35?'rgba(255,240,210,':'rgba(255,255,255,'
      c.fillStyle=tint+(rand()*.85+.15)+')'
      c.beginPath();c.arc(x,y,s,0,2*pi);c.fill()
      if(s>2.45){
        c.fillRect(x-s*2.8,y-.8,s*5.6,1.6)
        c.fillRect(x-.8,y-s*3.2,1.6,s*6.4)
      }
    }
  })
  plane(set,flat('white',{map:skyMap}),0,4.8,-5.05,24,11)

  // Layered cratered lunar horizon silhouettes
  for(let j=0;j<3;j++){
    const shape=new T.Shape()
    shape.moveTo(-11,-.2)
    for(let i=-11;i<=11;i+=1.2){
      const y=.35+.48*(2-j)+Math.sin(i*.45+j*2.1)*.42+rand()*.32
      shape.lineTo(i,y)
    }
    shape.lineTo(11,-.2)
    mesh(set,new T.ShapeGeometry(shape),flat(['#4d566c','#353c4e','#222836'][j]),0,-.45,-4.88+j*.16)
  }

  // Glowing Planet Earth hanging in the lunar sky!
  const earthMap=texture(1024,512,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    for(const [f,color] of [[0,'#c2f2ff'],[.18,'#3564b3'],[.52,'#198ed7'],[.86,'#1c528c'],[1,'#afd7ef']])g.addColorStop(f,color)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    // Simplified equirectangular coastlines, with Indonesia in the foreground.
    function land(points){
      c.beginPath()
      points.forEach(([x,y])=>c.lineTo((x+180)/360*w,(90-y)/180*h))
      c.closePath();c.stroke();c.fill()
    }
    c.strokeStyle='#7de5d9';c.lineWidth=4;c.lineJoin='round';c.fillStyle='#50b797'
    land([[-9,36],[-5,47],[10,56],[5,60],[28,72],[48,68],[60,73],[98,75],[110,70],[144,71],[170,66],[158,59],[164,49],[143,55],[137,45],[121,39],[122,30],[110,21],[107,10],[100,15],[101,3],[95,14],[90,22],[81,16],[77,6],[68,22],[58,26],[45,14],[32,31],[20,41],[12,43],[1,38]])
    land([[-16,16],[-5,35],[16,32],[29,31],[41,12],[51,11],[41,-5],[36,-23],[18,-35],[10,-17],[9,2],[-10,5]])
    land([[112,-22],[125,-14],[130,-15],[134,-11],[142,-16],[144,-12],[154,-28],[149,-37],[138,-33],[130,-31],[116,-35]])
    land([[-163,65],[-129,69],[-90,72],[-58,59],[-77,30],[-85,22],[-83,10],[-108,23],[-126,48],[-149,55]])
    land([[-80,10],[-63,8],[-52,-2],[-37,-7],[-49,-29],[-68,-53],[-73,-20],[-82,-6]])
    land([[-93,76],[-41,83],[-21,71],[-48,61]])
    for(const [x,y,r] of [[99,0,5],[110,-7,4],[114,0,6],[122,-2,3],[138,-5,5],[146,-6,4],[122,11,3],[139,38,3],[172,-42,3]]){
      land([[x-r,y+2],[x+1,y+r*.7],[x+r,y-1],[x+2,y-r*.65]])
    }
    c.fillStyle='#e4fbff8f'
    for(let i=0;i<58;i++){
      const x=rand()*w,y=rand()*h
      for(let j=0;j<5;j++){
        c.beginPath();c.ellipse(x+j*11,y+Math.sin(j+i)*4,4+rand()*14,1+rand()*3,.1,0,pi*2);c.fill()
      }
    }
  })
  const earth=mesh(root,new T.SphereGeometry(1.26,48,32),new T.MeshStandardMaterial({map:earthMap,roughness:.68}),-2.93,4.29,-4.25)
  glow(root,-2.93,4.29,-4.32,5.9,5.9,'#329eff',.62)
  // Distant bright sun pinprick on right side of sky
  ball(set,flat('#fffbe8'),4.8,5.1,-4.35,.24)
  glow(set,4.8,5.1,-4.42,2.6,2.6,'#d8eeff',.38)

  // Iconic lunar flag & satellite dish on left stage border (outside walkable area)
  const flagX=-7.1,flagZ=-2.2
  tube(set,'#d4dce8',flagX,1.15,flagZ,.03,.03,2.3,8)
  box(set,'#d4dce8',flagX+.44,2.15,flagZ,.9,.03,.03)
  box(set,'#e85a50',flagX+.44,1.95,flagZ,.86,.22,.02)
  box(set,'#f5f7ff',flagX+.44,1.73,flagZ,.86,.22,.02)
  // Crater rocks framing stage back-left & back-right
  for(const [rx,rz,sx,sy,sz] of [[-7.4,-3.2,.85,.5,.7],[-6.6,-3.8,.55,.35,.5],[-7.7,1.4,.9,.55,.8],[6.9,-3.7,.75,.45,.65]]){
    ball(set,'#667085',rx,sy*.6,rz,sx,sy,sz)
  }

  batch(set)

  // Futuristic lunar dome framing arches (right & top hide automatically when camera shifts!)
  const leftArch=group(root), right=group(root), top=group(root)
  for(const s of [-1,1]){
    const p=s>0?right:leftArch
    for(const z of [-3.4,-1.2,1.2]){
      box(p,'#475169',s*8.25,3.8,z,.38,8.2,.38,.06)
      box(p,cyanBulb,s*8.02,3.8,z,.06,7.4,.08)
    }
    line(p,'#7d8ba8',[[s*8.25,7.4,-3.4],[s*8.25,7.4,1.4]],.09)
    line(p,'#7adfff',[[s*8.02,7.1,-3.4],[s*8.02,7.1,1.4]],.035)
    batch(p)
  }
  for(const z of [-2.4,.2]){
    const archPts=Array.from({length:25},(_,i)=>{
      const u=i/24,ang=u*pi
      return [Math.cos(ang)*8.3,6.15+Math.sin(ang)*1.95,z]
    })
    line(top,'#58647d',archPts,.12)
    line(top,'#7adfff',archPts.map(([x,y,zz])=>[x,y-.14,zz]),.03)
  }
  batch(top)

  // Lunar observatory auditorium
  const hall=group(root)
  box(hall,'#1d2230',0,-1.97,10,34,.2,14)
  box(hall,'#151b2b',0,3.85,16.36,30,13,.32)
  for(let row=0;row<6;row++){
    for(let i=-8;i<=8;i++){
      const x=(i+.5*(row%2))*1.07
      if(Math.abs(x)<1.55)continue
      const seat=group(hall,x,-1.18+.24*row+.009*x*x,10.2+row*1.05-.014*x*x)
      seat.rotation.y=x*.051
      box(seat,'#2c354c',0,.27,0,.96,1.08,.24,.12)
      box(seat,'#495c84',0,.29,-.096,.85,.92,.16,.079)
      box(seat,'#35415c',0,-.089,-.29,.86,.158,.58,.077)
    }
    box(hall,'#252c3f',0,.22*row-1.82,9.8+1.05*row,22,.32,1.05)
    box(hall,'#7adfff',0,.22*row-1.71,9.26+1.05*row,2.7,.036,.036)
  }
  for(let i=-5;i<=5;i++){
    box(hall,'#263047',i*2.3,4.52,16,2.21,8,.26)
    tube(hall,cyanBulb,i*2.3,3.49,15.68,.12,.12,.51)
    glow(hall,i*2.3,3.49,15.41,2.2,2.2,'#62c8ff',.45)
  }
  batch(hall)

  const wing=buildSciFiWing(root,{
    label:'MODUL BULAN',deck:'#4e576b',wall:'#1a2134',panelCol:'#2f384e',
    trim:'#7adfff',lampCol:'#b8f3ff',glowCol:'#5ccdff',borderCol:'#8fa3c4'
  })

  // Floating low-gravity moon dust motes slowly drifting upward!
  const count=240
  const posArr=new Float32Array(count*3)
  const speeds=new Float32Array(count)
  for(let i=0;i<count;i++){
    posArr[i*3]=(rand()-.5)*18
    posArr[i*3+1]=rand()*7.5-1.5
    posArr[i*3+2]=rand()*12-4.5
    speeds[i]=.14+rand()*.24
  }
  const dustGeo=new T.BufferGeometry()
  dustGeo.setAttribute('position',new T.BufferAttribute(posArr,3))
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#cceaff',size:.032,transparent:true,opacity:.72,depthWrite:false}))
  root.add(dust)

  return {
    right,top,wing,hall,
    update(t,dt){
      earth.rotation.y=Math.PI+.38+Math.sin(t*.045)*.25
      const attr=dustGeo.attributes.position
      for(let i=0;i<count;i++){
        let y=attr.getY(i)+speeds[i]*dt
        if(y>6.8)y=-1.5
        const x=attr.getX(i)+Math.sin(t*.7+i)*.004
        attr.setXYZ(i,x,y,attr.getZ(i))
      }
      attr.needsUpdate=true
    }
  }
}

// ---------------------------------------------------------------------------
// VENUE 3: MARS — Red planet canyon dome, blowing Martian dust storm & clouds
// ---------------------------------------------------------------------------
function buildMars(scene,root){
  resetSeed(777)
  scene.background=new T.Color('#3b160d')
  scene.fog=new T.FogExp2('#592214',0.021)
  root.add(new T.HemisphereLight('#ffe3ce','#d19d96',1.36))
  put(root,new T.DirectionalLight('#ffebd4',.68),-3,2,6)
  put(root,new T.DirectionalLight('#ffb87a',2.4),6,9,5)
  put(root,new T.DirectionalLight('#ff7c44',1.75),-5,5,-5)

  const set=group(root)
  const marsMap=texture(2048,1024,(c,w,h)=>{
    c.fillStyle='#9e4426';c.fillRect(0,0,w,h)
    // Wind-blown Martian sand ripples
    for(let j=0;j<42;j++){
      const y=j*(h/42)
      c.strokeStyle=j%2?'rgba(235,142,84,0.18)':'rgba(84,26,14,0.22)'
      c.lineWidth=14+rand()*18
      c.beginPath();c.moveTo(0,y)
      for(let x=0;x<=w;x+=160)c.lineTo(x,y+Math.sin(x*.008+j)*14)
      c.stroke()
    }
    // Red dust & pebble grain
    for(let i=0;i<1800;i++){
      c.fillStyle=rand()<.5?'rgba(255,178,118,0.16)':'rgba(66,20,10,0.25)'
      c.beginPath();c.arc(rand()*w,rand()*h,1.2+rand()*4.5,0,2*pi);c.fill()
    }
    // Habitat deck plates in center with weathered rust edges
    c.fillStyle='rgba(72,30,22,0.42)'
    c.fillRect(w*.1,h*.14,w*.8,h*.72)
    c.strokeStyle='rgba(255,154,74,0.55)';c.lineWidth=8
    c.strokeRect(w*.1+10,h*.14+10,w*.8-20,h*.72-20)
    // Craters & rocks
    for(let i=0;i<16;i++){
      const x=rand()*w,y=rand()*h,r=20+rand()*58
      const g=c.createRadialGradient(x,y,r*.12,x,y,r)
      g.addColorStop(0,'rgba(68,20,10,0.45)')
      g.addColorStop(.82,'rgba(242,140,78,0.24)')
      g.addColorStop(1,'rgba(158,68,38,0)')
      c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,2*pi);c.fill()
    }
    for(const [x,r] of [[440,260],[1024,350],[1600,260]]){
      const spot=c.createRadialGradient(x,560,0,x,560,r)
      spot.addColorStop(0,'rgba(255,200,130,0.34)')
      spot.addColorStop(.7,'rgba(240,120,56,0.14)')
      spot.addColorStop(1,'rgba(59,22,13,0)')
      c.fillStyle=spot;c.fillRect(x-r,560-r,r*2,r*2)
    }
  })
  plane(set,flat('white',{map:marsMap}),0,0,-.35,17,9.3).rotation.x=-pi/2
  box(set,'#5e2315',0,-.86,4,17,1.7,.6)
  for(const [y,h,col] of [[-.07,.13,'#9c4728'],[-.162,.038,'#ff9848'],[-.72,.07,'#6e2c1a'],[-.79,.03,'#ff9848']]){
    box(set,col,0,y,4.32,17,h,.1,.012)
  }
  const amberBulb=flat('#ffd18c')
  for(let i=-8;i<=8;i++){
    const x=i*.92
    if(Math.abs(x)>=4.45&&Math.abs(x)<=6.15)continue
    tube(set,'#7a3720',x,-.43,4.327,.11,.11,.064).rotation.x=pi/2
    ball(set,amberBulb,x,-.43,4.39,.076,.076,.038)
    glow(set,x,-.43,4.47,.85,.85,'#ff7f33',.72)
  }

  // Lower Martian canyon deck
  const lowerMarsMap=texture(2048,1024,(c,w,h)=>{
    c.fillStyle='#78311b';c.fillRect(0,0,w,h)
    for(let j=0;j<28;j++){
      const y=j*(h/28)
      c.strokeStyle=j%2?'rgba(232,136,76,0.16)':'rgba(54,18,10,0.22)'
      c.lineWidth=16
      c.beginPath();c.moveTo(0,y)
      for(let x=0;x<=w;x+=180)c.lineTo(x,y+Math.cos(x*.009+j)*12)
      c.stroke()
    }
    c.strokeStyle='rgba(255,152,74,0.5)';c.lineWidth=8
    c.strokeRect(w*.12,h*.14,w*.76,h*.66)
    c.fillStyle='rgba(255,132,58,0.1)'
    c.fillRect(w*.42,h*.68,w*.16,h*.32)
  })
  plane(set,flat('white',{map:lowerMarsMap}),0,LOWER_Y+.008,7.25,19,5.9).rotation.x=-pi/2
  box(set,'#4d1d11',0,LOWER_Y-.13,7.25,19.4,.22,6.1)
  buildStairs(set,{riser:'#5c2416',tread:'#a65130',trim:'#ff9848',rail:'#783822',glowColor:'#ff8338'})

  // Martian rocks, hazard lamps & solar panels flanking lower floor
  for(const s of [-1,1]){
    const lx=s*8.35
    tube(set,'#6e3422',lx,LOWER_Y+.08,6.6,.24,.32,.16,16)
    tube(set,'#b8633d',lx,LOWER_Y+1.15,6.6,.04,.05,2.15,12)
    ball(set,amberBulb,lx,LOWER_Y+2.3,6.6,.18)
    glow(set,lx,LOWER_Y+2.3,6.6,2.6,2.6,'#ff8338',.55)
    ball(set,'#873720',s*8.7,LOWER_Y+.42,8.1,.85,.58,.72)
    ball(set,'#6b2816',s*7.9,LOWER_Y+.26,8.65,.52,.36,.48)
  }

  // Rusty Martian dusty sky + pale hazy sun + Phobos & Deimos moons!
  const marsSkyMap=texture(2048,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'#2c100c')
    g.addColorStop(.32,'#612537')
    g.addColorStop(.68,'#dd6942')
    g.addColorStop(1,'#ffc078')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    // Hazy dusty Martian sun
    const sun=c.createRadialGradient(w*.625,h*.54,45,w*.625,h*.54,340)
    sun.addColorStop(0,'rgba(255,244,218,0.95)')
    sun.addColorStop(.16,'rgba(255,204,142,0.58)')
    sun.addColorStop(.52,'rgba(232,118,62,0.22)')
    sun.addColorStop(1,'rgba(181,76,40,0)')
    c.fillStyle=sun;c.fillRect(0,0,w,h)
    c.fillStyle='#fff2c9'
    c.beginPath();c.arc(w*.625,h*.54,57,0,2*pi);c.fill()
    // Dust haze bands
    for(let i=0;i<24;i++){
      const y=h*.38+rand()*h*.58
      const band=c.createLinearGradient(0,y,0,y+31)
      band.addColorStop(0,'#ffae7300');band.addColorStop(.45,'#ffae7311');band.addColorStop(1,'#ffae7300')
      c.fillStyle=band;c.fillRect(0,y,w,31)
    }
    // Faint stars near upper zenith
    for(let i=0;i<160;i++){
      c.fillStyle='rgba(255,222,190,'+(rand()*.45)+')'
      c.beginPath();c.arc(rand()*w,rand()*h*.36,1+rand()*1.3,0,2*pi);c.fill()
    }
  })
  plane(set,flat('white',{map:marsSkyMap}),0,4.8,-5.05,24,11)

  // Phobos & Deimos moons
  ball(set,'#c4a088',-3.4,4.9,-4.3,.32,.24,.24)
  glow(set,-3.4,4.9,-4.38,1.5,1.5,'#ffba8a',.25)
  ball(set,'#d4b69f',-1.9,5.55,-4.35,.15,.13,.13)

  // Layered red Martian mesas & canyon ridges
  for(let j=0;j<3;j++){
    const shape=new T.Shape()
    shape.moveTo(-11,-.2)
    const offset=j*.86
    const base=.28+(2-j)*.42
    for(const [x,width,height] of [[-11,3,1.3],[-7,2.1,1.1],[-4.2,1.1,1.45],[-2.4,1,.72],[.25,1.75,.39],[2.35,1.6,.7],[4.45,1,1.64],[6.1,2.4,1.22],[9.3,2,1.3]]){
      const a=x+offset*.5,b=a+width
      const y=base+height+rand()*.34
      shape.lineTo(a,base)
      shape.lineTo(a+width*.22,base+height*.36)
      shape.lineTo(a+width*.28,y-.13)
      shape.lineTo(a+width*.38,y)
      shape.lineTo(b-width*.21,y-.04)
      shape.lineTo(b-width*.18,base+height*.32)
      shape.lineTo(b,base)
    }
    shape.lineTo(13,-.2)
    mesh(set,new T.ShapeGeometry(shape),flat(['#b64f34','#80332b','#4b2030'][j]),0,-.48,-4.88+j*.16)
  }

  // Cute low-poly Mars Rover + Solar Array + Red Boulders on left flank (outside walkable bounds)
  const rover=group(set,-7.2,.24,-1.8)
  rover.rotation.y=.52
  box(rover,'#e0dad0',0,.48,0,.95,.36,.68,.06)
  box(rover,'#d97836',0,.5,0,.98,.12,.7)
  tube(rover,'#b8b0a6',.32,.86,.08,.045,.045,.55,8)
  box(rover,'#ece6dc',.32,1.16,.08,.28,.16,.2,.03)
  ball(rover,flat('#7df0ff'),.45,1.16,.08,.05)
  for(const wx of [-.42,0,.42])for(const wz of [-.38,.38]){
    tube(rover,'#2c2220',wx,.18,wz,.16,.16,.12,12).rotation.x=pi/2
  }
  // Red Martian boulders
  for(const [rx,rz,sx,sy,sz] of [[-7.3,-3.3,.95,.62,.8],[-6.4,-3.85,.62,.4,.55],[-7.7,1.6,1.05,.65,.85],[6.8,-3.7,.8,.48,.7]]){
    ball(set,'#963c20',rx,sy*.55,rz,sx,sy,sz)
  }
  batch(set)

  // Geodesic Mars habitat arches (right & top hide dynamically)
  const leftArch=group(root), right=group(root), top=group(root)
  for(const s of [-1,1]){
    const p=s>0?right:leftArch
    for(const z of [-3.4,-1.2,1.2]){
      box(p,'#6e3220',s*8.25,3.8,z,.42,8.2,.42,.06)
      box(p,amberBulb,s*8.0,3.8,z,.06,7.2,.08)
    }
    line(p,'#b85d35',[[s*8.25,7.4,-3.4],[s*8.25,7.4,1.4]],.1)
    batch(p)
  }
  for(const z of [-2.4,.2]){
    const archPts=Array.from({length:25},(_,i)=>{
      const u=i/24,ang=u*pi
      return [Math.cos(ang)*8.3,6.15+Math.sin(ang)*1.95,z]
    })
    line(top,'#7d3922',archPts,.13)
    line(top,'#ff9848',archPts.map(([x,y,zz])=>[x,y-.14,zz]),.035)
  }
  batch(top)

  // Martian canyon amphitheater
  const hall=group(root)
  box(hall,'#421a10',0,-1.97,10,34,.2,14)
  box(hall,'#38150d',0,3.85,16.36,30,13,.32)
  for(let row=0;row<6;row++){
    for(let i=-8;i<=8;i++){
      const x=(i+.5*(row%2))*1.07
      if(Math.abs(x)<1.55)continue
      const seat=group(hall,x,-1.18+.24*row+.009*x*x,10.2+row*1.05-.014*x*x)
      seat.rotation.y=x*.051
      box(seat,'#6b2b1a',0,.27,0,.96,1.08,.24,.12)
      box(seat,'#a84b29',0,.29,-.096,.85,.92,.16,.079)
      box(seat,'#78311d',0,-.089,-.29,.86,.158,.58,.077)
    }
    box(hall,'#522114',0,.22*row-1.82,9.8+1.05*row,22,.32,1.05)
    box(hall,'#ff9848',0,.22*row-1.71,9.26+1.05*row,2.7,.036,.036)
  }
  for(let i=-5;i<=5;i++){
    box(hall,'#5e2516',i*2.3,4.52,16,2.21,8,.26)
    tube(hall,amberBulb,i*2.3,3.49,15.68,.13,.13,.51)
    glow(hall,i*2.3,3.49,15.41,2.4,2.4,'#ff8338',.5)
  }
  batch(hall)

  const wing=buildSciFiWing(root,{
    label:'HABITAT MARS',deck:'#6e3220',wall:'#3d170e',panelCol:'#572316',
    trim:'#ff9848',lampCol:'#ffd18c',glowCol:'#ff7f33',borderCol:'#cc784c'
  })

  // 1) Dense wind-blown Martian dust & sand storm particles (540 grains!)
  const count=540
  const posArr=new Float32Array(count*3)
  const vxArr=new Float32Array(count)
  const phaseArr=new Float32Array(count)
  for(let i=0;i<count;i++){
    posArr[i*3]=rand()*26-12
    posArr[i*3+1]=rand()*7.5-1.7
    posArr[i*3+2]=rand()*14-4.5
    vxArr[i]=2.4+rand()*3.8
    phaseArr[i]=rand()*pi*2
  }
  const dustGeo=new T.BufferGeometry()
  dustGeo.setAttribute('position',new T.BufferAttribute(posArr,3))
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#f7aa74',size:.045,transparent:true,opacity:.72,depthWrite:false}))
  root.add(dust)

  // 2) Translucent drifting Martian dust clouds gliding across the stage & canyon
  const clouds=[]
  for(let i=0;i<10;i++){
    const cx=rand()*22-11
    const cy=i<6?(0.6+rand()*2.4):(LOWER_Y+0.8+rand()*1.4)
    const cz=i<6?(rand()*5.8-2.6):(5.5+rand()*3.5)
    const w=4.5+rand()*4.2,h=1.8+rand()*1.5
    const cloud=glow(root,cx,cy,cz,w,h,i%2?'#e8864f':'#cf6436',.14+rand()*.1)
    clouds.push({mesh:cloud,speed:.85+rand()*1.25,baseY:cy,phase:rand()*pi*2})
  }

  // 3) Swirling mini Dust Devil off to the side of the Martian canyon
  const devil=group(root,-6.9,0,2.8)
  const devilRingGeo=new T.RingGeometry(.45,.95,24)
  const devilRings=[]
  for(let k=0;k<6;k++){
    const r=mesh(devil,devilRingGeo,flat('#f29c64',{transparent:true,opacity:.32-k*.035,side:T.DoubleSide,depthWrite:false}),0,.22+k*.48,0)
    r.scale.setScalar(.42+k*.24)
    r.rotation.x=pi/2
    devilRings.push(r)
  }

  return {
    right,top,wing,hall,
    update(t,dt){
      const gust=1+.35*Math.sin(t*.9)
      const attr=dustGeo.attributes.position
      for(let i=0;i<count;i++){
        let x=attr.getX(i)+vxArr[i]*gust*dt
        let y=attr.getY(i)+Math.sin(t*2.4+phaseArr[i])*.28*dt
        if(x>14)x=-12
        if(y<-1.8)y=5.5
        if(y>6.2)y=-1.4
        attr.setXYZ(i,x,y,attr.getZ(i))
      }
      attr.needsUpdate=true
      for(const c of clouds){
        c.mesh.position.x+=c.speed*gust*dt
        c.mesh.position.y=c.baseY+Math.sin(t*.8+c.phase)*.22
        if(c.mesh.position.x>14)c.mesh.position.x=-12
      }
      devil.position.x=-6.9+Math.sin(t*.45)*.65
      devil.position.z=2.3+Math.cos(t*.38)*.75
      devil.rotation.y=t*5.5
      devilRings.forEach((r,k)=>{
        r.position.x=Math.sin(t*4+k)*.12
      })
    }
  }
}

function disposeGroup(obj){
  const seenGeo=new Set(),seenMat=new Set()
  obj.traverse(o=>{
    if(o.isMesh||o.isPoints){
      if(o.geometry&&!seenGeo.has(o.geometry)){seenGeo.add(o.geometry)}
      if(o.material&&!seenMat.has(o.material)){
        seenMat.add(o.material)
        if(o.material.map&&o.material.map.isCanvasTexture)o.material.map.dispose()
      }
    }
  })
}

export function stage(scene,initialVenue='theater'){
  const {models,tint}=props(scene)
  let venueRoot=null,currentVenue='',refs=null

  function setVenue(venueId){
    const next=validVenue(venueId)
    if(next===currentVenue&&refs)return refs
    if(venueRoot){
      disposeGroup(venueRoot)
      venueRoot.removeFromParent()
    }
    currentVenue=next
    tint(next)
    venueRoot=group(scene)
    if(next==='moon')refs=buildMoon(scene,venueRoot)
    else if(next==='mars')refs=buildMars(scene,venueRoot)
    else refs=buildTheater(scene,venueRoot)
    return refs
  }

  setVenue(initialVenue)
  return {
    models,
    setVenue,
    get venue(){return currentVenue},
    get right(){return refs.right},
    get top(){return refs.top},
    get wing(){return refs.wing},
    get hall(){return refs.hall},
    update(t,dt){refs?.update?.(t,dt)}
  }
}
