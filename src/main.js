import {Client} from 'colyseus.js'
import {createElement,Drama,UsersRound,Play,ArrowBigUp,Eye,Orbit,Focus,ScanEye,Table2,Sofa,LampFloor,Flower2,Laptop,Box,Clapperboard,Hand,Pointer,Smile,Frown,MoveHorizontal,PartyPopper,Dumbbell,Heart,Footprints,Brain,Activity,Sunrise,Shirt,PersonStanding,Camera,Armchair,ArrowRightFromLine,ArrowLeftFromLine,ArrowDownFromLine,ArrowUpFromLine,UserRoundPlus,ChevronDown,Copy,MousePointer2,CircleHelp,Maximize,Minimize,RotateCw,RotateCcw,X,Plus,DoorOpen,Link,Check,ChevronRight,Music,VolumeX,Trophy,Moon,Flame,Sparkles} from 'lucide'
import {world} from './world.js'
import {costumes,hairs,accessories,tones,gestures,furniture,guestName,LIMIT,MAX_STOOLS,MAX_LAPTOPS,VENUES,VENUE_IDS,validVenue,placement,tables,isTable,isStool,isLaptop,isMovableDecor,stoolIndices,laptopIndices,isDownstairs,floorY,easterEgg,EASTER_EGGS} from './shared.js'
import {unlockAudio,isBgmMuted,setBgmMuted,playSfx} from './audio.js'

const icons={Drama,UsersRound,Play,ArrowBigUp,Eye,Orbit,Focus,ScanEye,Table2,Sofa,LampFloor,Flower2,Laptop,Box,Clapperboard,Hand,Pointer,Smile,Frown,MoveHorizontal,PartyPopper,Dumbbell,Heart,Footprints,Brain,Activity,Sunrise,Shirt,PersonStanding,Camera,Armchair,ArrowRightFromLine,ArrowLeftFromLine,ArrowDownFromLine,ArrowUpFromLine,UserRoundPlus,ChevronDown,Copy,MousePointer2,CircleHelp,Maximize,Minimize,RotateCw,RotateCcw,X,Plus,DoorOpen,Link,Check,ChevronRight,Music,VolumeX,Trophy,Moon,Flame,Sparkles}
const VENUE_ICON={theater:'Drama',moon:'Moon',mars:'Orbit'}
const pingClass=ms=>ms<85?'good':ms<170?'mid':'bad'
const isSpectator=v=>v===3||v===4
const icon=name=>createElement(icons[name],{'aria-hidden':'true'}).outerHTML
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const gestureIcons=['PersonStanding','Hand','Pointer','Sparkles','ArrowDownFromLine','Frown','MoveHorizontal','Hand','Music','PartyPopper','Hand','Brain','Heart','Dumbbell','Footprints','Activity','Sunrise']
const round3=n=>Math.round(n*1000)/1000

function getPlayerId(){
  try{
    let id=localStorage.getItem('lakon_player_id')
    if(!id){
      id='p_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36)
      localStorage.setItem('lakon_player_id',id)
    }
    return id
  }catch{
    return 'p_'+Math.random().toString(36).slice(2,12)
  }
}

function getColyseusUrl(){
  const envUrl=process.env.NEXT_PUBLIC_COLYSEUS_URL
  if(envUrl)return envUrl
  const proto=location.protocol==='https:'?'wss://':'ws://'
  return proto+location.hostname+':2567'
}

export function initLakon(){
  const $=s=>document.querySelector(s)
  for(const el of document.querySelectorAll('[data-i]'))el.outerHTML=icon(el.dataset.i)

  const defaultHints=$('#hints').innerHTML
  const panel=$('#panel'),modal=$('#modal'),action=$('#action')
  const playerId=getPlayerId()
  const colyseus=new Client(getColyseusUrl())

  let active='',colyseusRoom=null,room='',roomLimit=LIMIT,roomVenue='theater',ownerId='',me=null,myPing=0,firstPongSent=false
  let moveDirty=false,metaDirty=false,retry=null,toastTimer=null
  let chosen=-1,camera=0,profile=null,connected=false,token=null,delay=800
  let sessionId=null,sessionStartedAt=0,baseScore=0,sessionScore=0,sessionHits=0,sessionEmotes=0

  function updateVenueBadge(){
    const info=VENUES[roomVenue]||VENUES.theater
    document.body.dataset.venue=info.id
    $('#jump').hidden=!info.canJump
    const el=$('#venueTag')
    if(el){
      el.innerHTML=icon(VENUE_ICON[info.id])+info.short
      el.dataset.venue=info.id
    }
  }
  updateVenueBadge()

  const mvRaw=new ArrayBuffer(16),mvDv=new DataView(mvRaw),mvBytes=new Uint8Array(mvRaw)
  const changedProps=new Map(),propGuard=new Map()
  let draggingProp=-1

  function updateScoreBadge(){
    const el=$('#scoreVal')
    if(el)el.textContent=String(baseScore+sessionScore)
  }
  function addScore(kind,pts){
    if(!connected)return
    sessionScore+=pts
    if(kind==='hit')sessionHits++
    if(kind==='emote')sessionEmotes++
    updateScoreBadge()
  }

  function updateBgmButton(){
    const muted=isBgmMuted()
    $('#bgm').innerHTML=icon(muted?'VolumeX':'Music')
    $('#bgm').classList.toggle('muted',muted)
    $('#bgm').setAttribute('aria-pressed',String(!muted))
    $('#bgm').title=muted?'Nyalakan musik latar (M)':'Matikan musik latar (M)'
    $('#bgm').setAttribute('aria-label',muted?'Nyalakan musik latar':'Matikan musik latar')
  }
  function toggleBgm(){
    unlockAudio()
    const muted=setBgmMuted(!isBgmMuted())
    updateBgmButton()
    notify(muted?'Musik latar dimatikan':'Musik latar dinyalakan')
  }
  updateBgmButton()
  $('#bgm').onclick=toggleBgm
  $('#jump').onclick=()=>{if(connected){hide();sim.jump()}}
  window.addEventListener('pointerdown',unlockAudio,{passive:true})
  window.addEventListener('keydown',unlockAudio,{passive:true})

  const send=msg=>{
    if(colyseusRoom&&connected)colyseusRoom.send('msg',msg)
  }
  function notify(text){
    clearTimeout(toastTimer)
    $('#toast').textContent=text
    $('#toast').classList.add('show')
    toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3300)
  }

  // Dipanggil HANYA sekali saat masuk room -> Supabase via Next.js API
  async function startSessionApi(code,venue){
    sessionStartedAt=Date.now()
    sessionScore=0;sessionHits=0;sessionEmotes=0
    try{
      const res=await fetch('/api/session/start',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          playerId,roomCode:code,venue:validVenue(venue),
          name:me?.name,color:me?.color,hair:me?.hair,acc:me?.acc,tone:me?.tone
        })
      })
      if(!res.ok)return
      const data=await res.json()
      sessionId=data.sessionId||null
      if(data.player){
        baseScore=data.player.score||0
        updateScoreBadge()
      }
    }catch{}
  }

  // Dipanggil HANYA sekali saat keluar room / tutup tab -> Supabase via Next.js API
  function endSessionApi(useBeacon=false){
    if(!sessionStartedAt)return
    const durationSec=Math.max(1,Math.round((Date.now()-sessionStartedAt)/1000))
    const payload=JSON.stringify({
      playerId,sessionId,
      name:me?.name,color:me?.color,hair:me?.hair,acc:me?.acc,tone:me?.tone,
      scoreDelta:sessionScore,hits:sessionHits,emotes:sessionEmotes,durationSec
    })
    sessionStartedAt=0;sessionId=null
    baseScore+=sessionScore;sessionScore=0;sessionHits=0;sessionEmotes=0
    updateScoreBadge()
    try{
      if(useBeacon&&navigator.sendBeacon){
        navigator.sendBeacon('/api/session/end',new Blob([payload],{type:'application/json'}))
      }else{
        fetch('/api/session/end',{method:'POST',headers:{'Content-Type':'application/json'},body:payload,keepalive:true}).catch(()=>{})
      }
    }catch{}
  }

  const sim=world({
    change(){moveDirty=true},
    moveProp,
    onScore:addScore,
    dragState(index,activeDrag){
      if(activeDrag){
        draggingProp=index
      }else if(draggingProp>=0){
        const i=draggingProp
        draggingProp=-1
        propGuard.set(i,Date.now()+650)
        const p=sim.props[i]
        changedProps.set(i,{x:round3(p.x),z:round3(p.z),a:round3(p.a),live:false})
        flush()
      }
    },
    select,
    close(){
      if(active==='move')return false
      const closed=!!active
      hide()
      return closed
    }
  })

  function moveProp(i,p,live=false){
    if(!isMovableDecor(i,sim.props))return
    if(isStool(i,sim.props)){
      for(const e of sim.actors.values())if(e.user.sitting&&(e.user.seat??1)===i)return notify('Bangku sedang ditempati.')
    }
    const clean={x:round3(p.x),z:round3(p.z),a:round3(p.a)}
    Object.assign(sim.props[i],clean)
    propGuard.set(i,Date.now()+650)
    changedProps.set(i,{...clean,live})
  }

  // 18 Hz (~55ms) binary Float32Array([x, y, z, a]) stream for silky 60 FPS client lerp!
  function flush(){
    if(!connected||!me||!colyseusRoom)return
    if(metaDirty){
      send({type:'state',x:round3(me.x),z:round3(me.z),a:round3(me.a),pose:me.pose,color:me.color,hair:me.hair,acc:me.acc,tone:me.tone,name:me.name})
      metaDirty=false;moveDirty=false
    }else if(moveDirty){
      const py=Number.isFinite(me.y)?me.y:floorY(me.x,me.z)
      mvDv.setFloat32(0,me.x,true)
      mvDv.setFloat32(4,py,true)
      mvDv.setFloat32(8,me.z,true)
      mvDv.setFloat32(12,me.a,true)
      colyseusRoom.sendBytes('mv',mvBytes)
      moveDirty=false
    }
    for(const [index,p] of changedProps){
      const msg={type:'prop',index,x:p.x,z:p.z,a:p.a}
      if(p.live)msg.live=true
      send(msg)
    }
    changedProps.clear()
  }
  const flushTimer=setInterval(flush,55)
  function sendPing(){
    if(!connected||!colyseusRoom)return
    colyseusRoom.send('ping',{t:performance.now(),rtt:myPing||undefined})
  }
  const pingTimer=setInterval(sendPing,2200)

  function handlePacket(m){
    switch(m.type){
      case 'welcome':{
        clearTimeout(toastTimer);$('#toast').classList.remove('show')
        const resume=me&&!connected&&room===m.code
        const previous=me
        delay=800;token=m.token
        connected=true
        me=m.user;room=m.code;roomLimit=m.limit||LIMIT;roomVenue=validVenue(m.venue);ownerId=m.ownerId||'';chosen=-1;myPing=0;firstPongSent=false
        $('#pose').classList.remove('selected')
        moveDirty=false;metaDirty=false;changedProps.clear()
        if(resume){
          const {x,z,a,color,name,hair,acc,tone,pose}=previous
          Object.assign(me,{x,z,a,color,name,hair,acc,tone,pose})
          metaDirty=true;flush()
        }else{
          if(profile){Object.assign(me,profile);metaDirty=true}
          startSessionApi(room,roomVenue)
        }
        history.replaceState(null,'','?r='+room)
        $('#status').className='online'
        $('#code').textContent=room
        updateVenueBadge()
        hide();modal.close();modal.replaceChildren()
        sim.reset(me,m.users,m.props,roomVenue)
        setView(resume?camera:0)
        $('#pose').classList.toggle('selected',!!me.pose)
        members()
        sendPing()
        if(resume)notify('Terhubung kembali!')
        break
      }
      case 'entered':
        sim.add(m.user);members()
        playSfx('join')
        notify(m.user.name+' bergabung')
        break
      case 'left':{
        if(m.id===me?.id)break
        const name=sim.actors.get(m.id)?.user.name
        sim.remove(m.id);members()
        playSfx('leave')
        if(name)notify(name+' keluar')
        break
      }
      case 'state':{
        const entry=sim.actors.get(m.user.id)
        if(!entry)break
        const before=entry.user
        if(m.user.sitting){
          const sIdx=m.user.seat??1
          changedProps.delete(sIdx)
          if(sim.props[sIdx])Object.assign(sim.props[sIdx],{x:m.user.x,z:m.user.z})
        }
        const updateList=before.spectator!==m.user.spectator||before.name!==m.user.name||before.color!==m.user.color||before.offline!==m.user.offline
        if(entry.local){
          if(m.user.sitting||before.sitting!==m.user.sitting||before.carriedBy!==m.user.carriedBy){
            if(before.sitting!==m.user.sitting)playSfx('sit')
            if(before.carriedBy!==m.user.carriedBy)playSfx(m.user.carriedBy?'carry':'release')
            Object.assign(me,{x:m.user.x,z:m.user.z,a:m.user.a,sitting:m.user.sitting,seat:m.user.seat})
            sim.stop()
          }
          if(before.spectator!==m.user.spectator){
            Object.assign(me,m.user)
            $('#pose').classList.toggle('selected',!!me.pose)
          }
          if(before.hold!==m.user.hold){
            playSfx(m.user.hold>=0?'pick':'drop')
            if(m.user.hold===-1)addScore('prop',3)
          }
          if(before.carry!==(m.user.carry||'')){
            playSfx(m.user.carry?'carry':'release')
            if(m.user.carry)addScore('carry',5)
          }
          me.hold=m.user.hold
          me.carry=m.user.carry||''
          me.carriedBy=m.user.carriedBy||''
          if(me.hold!==-1||me.sitting)hide()
        }else Object.assign(entry.user,m.user)
        if(updateList)members()
        break
      }
      case 'limit':
        roomLimit=m.limit||LIMIT
        members()
        if(active==='rooms')controls.rooms()
        notify('Batas pemain ruang diubah menjadi '+roomLimit)
        break
      case 'venue':
        roomVenue=validVenue(m.venue)
        updateVenueBadge()
        sim.setVenue(roomVenue)
        updateHints()
        if(active==='rooms')controls.rooms()
        notify('Lokasi berganti ke '+VENUES[roomVenue].name)
        break
      case 'owner':
        ownerId=m.ownerId||''
        members()
        if(active==='rooms')controls.rooms()
        break
      case 'pings':
        if(m.map&&typeof m.map==='object'){
          for(const [uid,ms] of Object.entries(m.map)){
            const entry=sim.actors.get(uid)
            if(entry&&!entry.local)entry.user.ping=ms
          }
          if(active==='users')members()
        }
        break
      case 'spawned':
        sim.props[m.index]=m.prop
        sim.syncProps()
        playSfx('spawn')
        addScore('spawn',3)
        if(active==='prop')controls.prop()
        notify(m.prop.name+' ditambahkan!')
        break
      case 'ability':
        sim.castAbility(m)
        break
      case 'prop':
        if(draggingProp===m.index||changedProps.has(m.index)||Date.now()<(propGuard.get(m.index)||0))break
        if(sim.props[m.index])Object.assign(sim.props[m.index],m.prop)
        break
      case 'notice': notify(m.message);break
      case 'error':
        if(!modal.open||!$('#error'))joinDialog()
        $('#error').textContent=m.message
        break
    }
  }

  let intentionalLeave=false,connectSeq=0,isReconnecting=false
  function scheduleReconnect(targetCode,limit,venue){
    clearTimeout(retry)
    isReconnecting=true
    const wait=Math.min(delay,4000)
    delay=Math.min(delay*1.7,4000)
    retry=setTimeout(()=>connect(targetCode,limit,venue,{reconnect:true}),wait+Math.random()*250)
  }
  function triggerImmediateReconnect(){
    if(connected||intentionalLeave||!room)return
    delay=350
    clearTimeout(retry)
    connect(room,roomLimit,roomVenue,{reconnect:true})
  }
  async function connect(code='',limit,venue,{reconnect=false}={}){
    clearTimeout(retry)
    const seq=++connectSeq
    if(colyseusRoom){
      const old=colyseusRoom
      colyseusRoom=null
      connected=false
      if(!reconnect){
        intentionalLeave=true
        endSessionApi(false)
      }
      try{await old.leave()}catch{}
    }
    if(seq!==connectSeq)return
    intentionalLeave=false
    isReconnecting=reconnect
    const targetCode=(code||'').trim().toUpperCase()
    const opts={
      token:targetCode&&targetCode===room?token:undefined,
      limit:limit||roomLimit,
      venue:venue?validVenue(venue):roomVenue
    }
    try{
      let r
      if(targetCode){
        try{
          r=await colyseus.joinById(targetCode,opts)
        }catch(joinErr){
          // During auto-reconnect, if the room was disposed after everyone disconnected,
          // recreate the exact same room code so the player returns seamlessly.
          const msg=String(joinErr?.message||joinErr||'')
          const notFound=/not found|4212|404/i.test(msg)
          if(reconnect&&notFound){
            r=await colyseus.create('lakon',{code:targetCode,limit:opts.limit,venue:opts.venue})
          }else{
            throw joinErr
          }
        }
      }else{
        r=await colyseus.create('lakon',opts)
      }
      if(seq!==connectSeq){
        try{await r.leave()}catch{}
        return
      }
      colyseusRoom=r
      isReconnecting=false
      r.onMessage('pkt',handlePacket)
      r.onMessage('pong',data=>{
        if(typeof data?.t!=='number')return
        myPing=Math.max(1,Math.min(9999,Math.round(performance.now()-data.t)))
        if(me)me.ping=myPing
        if(!firstPongSent){
          firstPongSent=true
          r.send('ping',{t:performance.now(),rtt:myPing})
        }
        if(active==='users')members()
      })
      // Receive compact 20-byte binary Float32Array([slot, x, y, z, a]) for 60 FPS lerp!
      r.onMessage('mv',bytes=>{
        if(!bytes)return
        const view=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
        if(view.byteLength<20)return
        const dv=new DataView(view.buffer,view.byteOffset,view.byteLength)
        const slot=Math.round(dv.getFloat32(0,true))
        for(const {user,local} of sim.actors.values()){
          if(!local&&user.slot===slot){
            user.x=dv.getFloat32(4,true);user.y=dv.getFloat32(8,true);user.z=dv.getFloat32(12,true);user.a=dv.getFloat32(16,true)
            break
          }
        }
      })
      r.onLeave(()=>{
        if(colyseusRoom!==r)return
        colyseusRoom=null
        connected=false
        $('#status').className=''
        if(intentionalLeave)return
        notify('Koneksi terputus. Menyambungkan kembali…')
        delay=350
        scheduleReconnect(room||targetCode,roomLimit,roomVenue)
      })
    }catch(err){
      if(seq!==connectSeq)return
      connected=false
      $('#status').className=''
      if(reconnect){
        notify('Menyambungkan kembali ke ruang '+(targetCode||room)+'…')
        scheduleReconnect(targetCode||room,opts.limit,opts.venue)
      }else if(targetCode){
        if(!modal.open||!$('#error'))joinDialog()
        $('#error').textContent='Ruang tidak ditemukan atau penuh. Periksa kode ruang.'
      }else{
        notify('Belum terhubung ke ruang. Mencoba lagi…')
        scheduleReconnect('',opts.limit,opts.venue)
      }
    }
  }

  function switchRoom(code='',limit,venue){
    if(code&&code===room&&connected){modal.close();hide();return}
    delay=400
    connect(code,limit,venue,{reconnect:false})
  }

  function members(){
    $('#count').textContent=sim.actors.size+'/'+roomLimit
    if(active!=='users')return
    const minLimit=Math.max(2,sim.actors.size)
    show('users','Pemain · '+sim.actors.size+' / '+roomLimit,Array.from(sim.actors.values(),({user,local})=>{
      const p=!user.offline&&Number.isFinite(user.ping)&&user.ping>0?'<span class="ping '+pingClass(user.ping)+'">'+Math.round(user.ping)+'ms</span>':''
      const crown=user.id===ownerId?'<span class="ownerBadge">Pemilik</span>':''
      return '<div class="member'+(user.offline?' off':'')+'"><span class="dot" style="background:'+(user.offline?'#90909e':costumes[user.color%costumes.length])+'"></span><b>'+escapeText(user.name)+(local?' (kamu)':'')+crown+'</b><span class="mMeta">'+p+(user.offline?'Terputus':user.spectator?'Penonton':'Pemain')+'</span></div>'
    }).join('')+
      '<div class="limitRow"><span>Batas pemain</span><div class="stepper"><button type="button" class="soft" id="limitDec" '+(roomLimit<=minLimit?'disabled':'')+' aria-label="Kurangi batas">−</button><b>'+roomLimit+'</b><button type="button" class="soft" id="limitInc" '+(roomLimit>=LIMIT?'disabled':'')+' aria-label="Tambah batas">+</button></div></div>'+
      '<button class="gold wide" id="more">'+icon('UserRoundPlus')+'Undang pemain</button>')
    $('#limitDec').onclick=()=>{if(roomLimit>minLimit)send({type:'limit',limit:roomLimit-1})}
    $('#limitInc').onclick=()=>{if(roomLimit<LIMIT)send({type:'limit',limit:roomLimit+1})}
    $('#more').onclick=invite
  }

  async function leaderboard(){
    const summary='<div class="scoreSummary">'+icon('Trophy')+'<div>Skor sesi ini<strong>'+sessionScore+' poin</strong></div></div>'
    show('board','Papan skor',summary+'<p>Memuat peringkat…</p>')
    try{
      const res=await fetch('/api/leaderboard')
      if(!res.ok)throw new Error()
      const data=await res.json()
      if(active!=='board')return
      const rows=(data.players||[]).map((p,i)=>
        '<div class="member rank"><span class="place">'+(i+1)+'</span><b>'+escapeText(p.name)+'</b><strong>'+Number(p.score).toLocaleString('id-ID')+' poin</strong></div>'
      ).join('')
      show('board','Papan skor',summary+(data.supabaseEnabled?
        '<p>Skor diperbarui setelah keluar ruang.</p>'+(rows||'<p>Belum ada skor tersimpan.</p>'):
        '<p>Skor hanya tersedia selama sesi ini. Gunakan gestur dan properti untuk mengumpulkan poin.</p>'))
    }catch{
      if(active==='board')show('board','Papan skor',summary+'<p>Peringkat belum tersedia. Coba lagi nanti.</p>')
    }
  }

  function hide(){
    if(active){
      const button=document.getElementById(active)
      button?.classList.remove('on')
      button?.setAttribute('aria-expanded','false')
    }
    delete document.body.dataset.panel
    panel.hidden=true;panel.replaceChildren();active=''
    if(chosen>=0){chosen=-1;sim.choose(-1)}
  }
  function heading(title,exit=true){
    return '<div class="head"><h2>'+title+'</h2>'+(exit?'<button aria-label="Tutup" class="close">'+icon('X')+'</button>':'')+'</div>'
  }
  function show(id,title,html){
    const offset=active===id?panel.scrollTop:0
    if(active!==id)hide()
    active=id
    document.body.dataset.panel=id
    $('#'+id)?.setAttribute('aria-expanded','true')
    panel.hidden=false
    panel.className=id==='rooms'?'top':(id==='users'||id==='board')?'top right':id==='move'?'moving':''
    $('#'+id)?.classList.add('on')
    panel.innerHTML=heading(title)+html
    panel.scrollTop=offset
    panel.querySelector('.close').onclick=hide
  }
  function dialog(title,html){
    hide();sim.stop()
    modal.setAttribute('aria-label',title)
    modal.innerHTML=heading(title,connected)+html
    if(connected)modal.querySelector('.close').onclick=()=>modal.close()
    if(!modal.open)modal.showModal()
  }
  modal.oncancel=e=>{if(!connected)e.preventDefault()}
  modal.onclick=e=>{if(e.target===modal&&connected){
    const r=modal.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
  }}
  async function copy(text,button){
    try{await navigator.clipboard.writeText(text)}
    catch{
      const field=document.createElement('textarea')
      field.value=text
      ;(modal.open?modal:document.body).append(field)
      field.select()
      const ok=document.execCommand('copy')
      field.remove()
      if(!ok){if($('#share'))$('#share').select();return}
    }
    if(button){
      const old=button.innerHTML
      button.innerHTML=icon('Check')+'Tersalin'
      setTimeout(()=>button.innerHTML=old,1700)
    }else notify('Kode ruang disalin')
  }
  function invite(){
    if(!connected)return
    dialog('Undang pemain','<p>Bagikan tautan atau kode ini. Temanmu bisa langsung masuk tanpa akun.</p><div class="split"><b class="invitecode">'+room+'</b><button class="soft" id="copyCode">'+icon('Copy')+'Salin kode</button></div><input id="share" aria-label="Tautan ruang" readonly><button class="gold wide" id="link">'+icon('Link')+'Salin tautan</button><p id="localNote"></p>')
    $('#share').value=location.href
    $('#share').onclick=e=>e.target.select()
    $('#link').onclick=e=>copy(location.href,e.currentTarget)
    $('#copyCode').onclick=e=>copy(room,e.currentTarget)
    if(['localhost','127.0.0.1'].includes(location.hostname))$('#localNote').textContent='Tautan lokal ini hanya bisa dibuka di perangkat yang sama.'
  }
  function createRoomDialog(){
    let selectedVenue=roomVenue||'theater'
    let selectedLimit=roomLimit||LIMIT
    const cards=VENUE_IDS.map(id=>{
      const v=VENUES[id]
      return '<button type="button" aria-pressed="'+(id===selectedVenue)+'" class="venueCard'+(id===selectedVenue?' selected':'')+'" data-venue="'+id+'"><span class="vIcon">'+icon(VENUE_ICON[id])+'</span><span class="vInfo"><strong>'+v.name+'</strong><small>'+v.desc+'</small></span><span class="tick">'+icon('Check')+'</span></button>'
    }).join('')
    dialog('Buat ruang baru','<label>Lokasi</label><div class="venueGrid">'+cards+'</div><div class="limitRow"><span>Batas pemain</span><div class="stepper"><button type="button" class="soft" id="newLimitDec" aria-label="Kurangi batas">−</button><b id="newLimitVal">'+selectedLimit+'</b><button type="button" class="soft" id="newLimitInc" aria-label="Tambah batas">+</button></div></div><button class="gold wide" id="confirmCreate">'+icon('Plus')+'Buat ruang</button>')
    const syncStepper=()=>{
      $('#newLimitVal').textContent=selectedLimit
      $('#newLimitDec').disabled=selectedLimit<=2
      $('#newLimitInc').disabled=selectedLimit>=LIMIT
    }
    syncStepper()
    modal.querySelectorAll('.venueCard').forEach(btn=>btn.onclick=()=>{
      selectedVenue=btn.dataset.venue
      modal.querySelectorAll('.venueCard').forEach(b=>{b.classList.toggle('selected',b===btn);b.setAttribute('aria-pressed',String(b===btn))})
    })
    $('#newLimitDec').onclick=()=>{if(selectedLimit>2){selectedLimit--;syncStepper()}}
    $('#newLimitInc').onclick=()=>{if(selectedLimit<LIMIT){selectedLimit++;syncStepper()}}
    $('#confirmCreate').onclick=()=>switchRoom('',selectedLimit,selectedVenue)
  }
  function joinDialog(){
    dialog('Gabung ruang','<form><label for="joinCode">Kode ruang</label><input id="joinCode" placeholder="6 karakter" required maxlength="6" autocomplete="off"><div id="error"></div><button class="gold wide">Gabung</button></form><button id="newRoom" class="soft wide">'+icon('Plus')+'Buat ruang baru</button>')
    $('#joinCode').focus()
    $('#newRoom').onclick=()=>createRoomDialog()
    modal.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const code=$('#joinCode').value.trim().toUpperCase()
      if(code.length!==6){$('#error').textContent='Masukkan enam karakter.';return}
      switchRoom(code)
    }
  }
  function options(items,selected,fn,keys=false){
    const list=items.map((v,i)=>'<button class="option '+(i===selected?'selected':'')+'">'+(keys?icon(gestureIcons[i]):'')+v+(keys&&i<=9?'<kbd>'+i+'</kbd>':i===selected?'<span class="end">'+icon('Check')+'</span>':'')+'</button>').join('')
    panel.insertAdjacentHTML('beforeend','<div class="'+(keys?'emoteGrid':'propGrid')+'">'+list+'</div>')
    panel.querySelectorAll('.option').forEach((b,i)=>b.onclick=()=>fn(i))
  }
  function gesture(i){
    if(me.hold>=0)return notify('Letakkan barang sebelum memilih gestur.')
    me.pose=i;metaDirty=true;flush()
    $('#pose').classList.toggle('selected',i!==0)
    if(i!==0){playSfx('emote');addScore('emote',2)}
    hide()
  }
  function select(i){
    if(isTable(i)||isLaptop(i,sim.props)){
      hide()
      if(distance(i)>2.15||isDownstairs(me.z)){
        if(me.sitting)return notify('Berdiri dahulu untuk mendekati barang.')
        const prop=sim.props[i]
        if(camera===1||camera===5)setView(0)
        sim.go(prop.x,prop.z+(prop.z>1.8?-1.4:1.4))
        return notify('Menuju '+prop.name.toLowerCase())
      }
      return take(i)
    }
    if(camera===1||camera===5)setView(0)
    show('move',sim.props[i].name,'<p>Geser atau ketuk lantai untuk memindahkan.</p><div class="row"><button class="soft" id="rotate">'+icon('RotateCw')+'Putar</button><button class="gold" id="done">Selesai</button></div>')
    chosen=i;sim.choose(i)
    $('#rotate').onclick=()=>{moveProp(i,{...sim.props[i],a:sim.props[i].a+Math.PI/4},false);flush()}
    $('#done').onclick=hide
  }
  function avatar(){
    sim.stop()
    show('avatar','Karakter saya','<form id="avatarForm"><label for="name">Nama panggung</label><input id="name" maxlength="18" required><label>Warna baju</label><div class="row swatches">'+costumes.map((c,i)=>'<button type="button" aria-label="Warna '+(i+1)+'" style="--c:'+c+'"></button>').join('')+'</div><label>Warna kulit</label><div class="row swatches tones">'+tones.map((c,i)=>'<button type="button" aria-label="Kulit '+(i+1)+'" style="--c:'+c+'"></button>').join('')+'</div><label>Gaya rambut</label><div class="row hair">'+hairs.map(v=>'<button type="button" class="soft">'+v+'</button>').join('')+'</div><label>Aksesori</label><div class="row acc">'+accessories.map(v=>'<button type="button" class="soft">'+v+'</button>').join('')+'</div></form><button type="submit" form="avatarForm" class="gold wide">Simpan</button>')
    $('#name').value=me.name
    if(!Number.isInteger(me.tone))me.tone=me.hair%tones.length
    if(!Number.isInteger(me.acc))me.acc=0
    for(const [key,selector] of [['color','.swatches:not(.tones)'],['tone','.tones'],['hair','.hair'],['acc','.acc']]){
      const buttons=panel.querySelectorAll(selector+' button')
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===me[key])))
      buttons[me[key]]?.classList.add('selected')
      buttons.forEach((button,i)=>button.onclick=()=>{
        buttons[me[key]]?.classList.remove('selected')
        buttons[me[key]]?.setAttribute('aria-pressed','false')
        button.setAttribute('aria-pressed','true')
        button.classList.add('selected')
        me[key]=i;metaDirty=true
      })
    }
    panel.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const prevEgg=easterEgg(me.name)
      me.name=guestName($('#name').value)||me.name
      profile={name:me.name,hair:me.hair,color:me.color,acc:me.acc,tone:me.tone}
      metaDirty=true;flush();hide()
      const egg=easterEgg(me.name)
      if(egg&&egg!==prevEgg)notify(EASTER_EGGS[egg].notice)
    }
  }
  const controls={
    rooms(){
      const minLimit=Math.max(2,sim.actors.size)
      const isOwner=!ownerId||ownerId===me?.id
      const venueBtns=VENUE_IDS.map(id=>
        '<button type="button" class="soft'+(id===roomVenue?' selected':'')+'" data-venue="'+id+'" '+(isOwner?'':'disabled')+'>'+icon(VENUE_ICON[id])+VENUES[id].short+'</button>'
      ).join('')
      show('rooms','Ruang latihan','<div class="split caption">Lokasi'+(isOwner?'<span class="ownerBadge">Pemilik</span>':'<small>Diatur pemilik</small>')+'</div><div class="venueRow">'+venueBtns+'</div><div class="limitRow"><span>Batas pemain</span><div class="stepper"><button type="button" class="soft" id="roomLimitDec" '+(roomLimit<=minLimit?'disabled':'')+' aria-label="Kurangi batas">−</button><b>'+roomLimit+'</b><button type="button" class="soft" id="roomLimitInc" '+(roomLimit>=LIMIT?'disabled':'')+' aria-label="Tambah batas">+</button></div></div><button class="option" id="create">'+icon('Plus')+'Buat ruang baru</button><button class="option" id="join">'+icon('DoorOpen')+'Gabung dengan kode</button>')
      panel.querySelectorAll('.venueRow button').forEach(b=>b.onclick=()=>{
        if(isOwner&&b.dataset.venue!==roomVenue)send({type:'venue',venue:b.dataset.venue})
      })
      $('#roomLimitDec').onclick=()=>{if(roomLimit>minLimit)send({type:'limit',limit:roomLimit-1})}
      $('#roomLimitInc').onclick=()=>{if(roomLimit<LIMIT)send({type:'limit',limit:roomLimit+1})}
      $('#create').onclick=()=>createRoomDialog()
      $('#join').onclick=joinDialog
    },
    users(){hide();active='users';members()},
    board:leaderboard,
    avatar,
    pose(){show('pose','Gestur','');panel.classList.add('emotes');options(gestures,me.pose,gesture,true)},
    prop(){
      const sc=stoolIndices(sim.props).length,lc=laptopIndices(sim.props).length
      show('prop','Properti panggung','<p>Pilih meja atau laptop untuk dibawa. Properti lain bisa digeser dan diputar.</p><div class="row spawnRow"><button class="soft" id="spawnStool" '+(sc>=MAX_STOOLS?'disabled':'')+'>'+icon('Plus')+'Bangku ('+sc+'/'+MAX_STOOLS+')</button><button class="soft" id="spawnLaptop" '+(lc>=MAX_LAPTOPS?'disabled':'')+'>'+icon('Plus')+'Laptop ('+lc+'/'+MAX_LAPTOPS+')</button></div>')
      $('#spawnStool').onclick=()=>{flush();send({type:'spawn',kind:'stool'})}
      $('#spawnLaptop').onclick=()=>{flush();send({type:'spawn',kind:'laptop'})}
      const extraLaptops=laptopIndices(sim.props).filter(i=>i!==5)
      const extraStools=stoolIndices(sim.props).filter(i=>i!==1)
      const order=[...tables,5,1,2,0,3,...extraLaptops,...extraStools]
      options(order.map(i=>{
        const prop=sim.props[i]
        const symbol=isTable(i)?'Table2':isLaptop(i,sim.props)?'Laptop':isStool(i,sim.props)?'Armchair':({0:'Flower2',2:'Sofa',3:'LampFloor'})[i]||'Box'
        const location=prop.x>7.5?'Samping':'Panggung'
        return icon(symbol)+'<span>'+escapeText(prop.name)+'<small>'+location+'</small></span>'
      }),-1,n=>select(order[n]))
      panel.classList.add('inventory')
    },
    camera(){
      show('camera','Sudut kamera','')
      const views=[
        [0,'Panggung'],
        [1,'Orang pertama (FPP)','V'],
        [5,'Orang ketiga (TPP)','V'],
        [2,'Dari atas'],
        [3,'Penonton'],
        [4,'Kamera bebas']
      ]
      const symbols=['Clapperboard','ScanEye','Focus','Eye','Orbit','PersonStanding']
      panel.insertAdjacentHTML('beforeend',views.map(([v,label,key])=>
        '<button class="option '+(v===camera?'selected':'')+'" data-view="'+v+'" aria-pressed="'+(v===camera)+'">'+icon(symbols[v])+label+(v===camera?'<span class="end">'+icon('Check')+'</span>':key?'<kbd>'+key+'</kbd>':'')+'</button>'
      ).join(''))
      panel.querySelectorAll('.option').forEach(b=>b.onclick=()=>setView(+b.dataset.view))
      panel.insertAdjacentHTML('beforeend','<p>Mode penonton dan kamera bebas menyembunyikan karaktermu.</p>')
    }
  }
  for(const [key,fn] of Object.entries(controls))$('#'+key).onclick=()=>{if(connected||key==='board')active===key?hide():fn()}
  $('#copy').onclick=()=>copy(room)
  $('#invite').onclick=invite
  function updateHints(){
    const hints={
      1:'<span>FPP</span><span>Seret untuk melihat</span><span><kbd>V</kbd> Ganti ke TPP</span>',
      5:'<span>TPP</span><span>Seret untuk memutar</span><span>Gulir untuk zoom</span><span><kbd>V</kbd> Ganti ke FPP</span>',
      4:'<span>Seret untuk memutar</span><span>Gulir untuk zoom</span><span>Seret tombol kanan untuk geser</span>',
      3:'<span>Mode penonton</span>'
    }
    $('#hints').innerHTML=(hints[camera]||defaultHints)+(VENUES[roomVenue]?.canJump&&!isSpectator(camera)?'<span><kbd>Spasi</kbd> Loncat</span>':'')
  }
  function setView(i){
    hide()
    const spectate=isSpectator(i)
    if(spectate!==!!me.spectator||spectate!==isSpectator(camera)){
      flush()
      send({type:'spectate',value:spectate})
    }
    camera=i;sim.camera(i)
    document.body.dataset.view=i
    document.body.classList.toggle('watch',spectate)
    $('#backPlay').hidden=!spectate
    updateHints()
    if(i===4)notify('Seret untuk memutar. Gunakan dua jari atau roda mouse untuk zoom.')
    if(i===1)notify('Mode FPP (Orang pertama) · Tekan V untuk TPP')
    if(i===5)notify('Mode TPP (Orang ketiga) · Tekan V untuk FPP')
    playSfx('view')
  }
  $('#backPlay').onclick=()=>setView(0)
  function toggleFloor(){
    if(!connected)return
    if(me.sitting)return notify('Berdiri dahulu untuk berpindah lantai.')
    if(me.hold>=0)return notify('Letakkan barang sebelum berpindah lantai.')
    hide()
    const down=isDownstairs(me.z)
    if(down){
      sim.go(0,1.4)
      notify('Naik ke panggung')
    }else{
      sim.go(0,6.8)
      notify('Turun ke lantai bawah')
    }
  }
  $('#floor').onclick=toggleFloor
  $('#wings').onclick=()=>{
    if(!connected||me.sitting)return notify('Berdiri dahulu untuk berjalan.')
    hide()
    if(camera===1||camera===5)setView(0)
    const back=me.x>7.5&&!isDownstairs(me.z)
    sim.go(back?2.1:8.55,1.32)
    notify(back?'Menuju panggung':'Menuju area samping')
  }
  $('#expand').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()}catch{notify('Layar penuh tidak tersedia pada perangkat ini.')}
  }
  document.onfullscreenchange=()=>$('#expand').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize')
  $('#leave').onclick=()=>{
    dialog('Keluar ruang?','<p>Kamu bisa kembali menggunakan kode '+room+'.</p><div class="actions"><button class="soft" id="cancel">Batal</button><button class="danger" id="exit">Keluar</button></div>')
    $('#cancel').onclick=()=>modal.close()
    $('#exit').onclick=()=>{
      clearTimeout(retry);intentionalLeave=true;connected=false
      endSessionApi(false)
      colyseusRoom?.leave().catch(()=>{})
      colyseusRoom=null;room='';token=null
      history.replaceState(null,'','/')
      $('#status').className='';$('#code').textContent='······'
      for(const id of sim.actors.keys())sim.remove(id)
      me=null;members();joinDialog()
    }
  }
  $('#guide').onclick=()=>{
    const groups=[
      ['Gerak dan kamera',[['Jalan','WASD'],['Putar di tempat','Q / R'],['Loncat di Bulan dan Mars','Spasi'],['Pindah lantai','G'],['Ganti FPP dan TPP','V'],['Kamera dan penonton','K']]],
      ['Aksi dan properti',[['Angkat atau taruh meja','E'],['Bawa atau taruh laptop','L'],['Duduk atau berdiri','F'],['Gendong atau turunkan','C'],['Gestur dan posisi netral','1–9 / 0'],['Musik latar','M'],['Kemampuan khusus','X']]]
    ]
    const list=groups.map(([name,rows])=>'<div><h3>'+name+'</h3>'+rows.map(([label,key])=>'<div class="split">'+label+'<kbd>'+key+'</kbd></div>').join('')+'</div>').join('')
    dialog('Panduan latihan','<p>Klik lantai untuk berjalan. Di ponsel, gunakan joystick dan tombol aksi yang muncul saat mendekati objek.</p><div class="manual">'+list+'</div><details><summary>Kemampuan khusus</summary><p>Ubah nama karakter menjadi Gun, Fireball, Blackhole, Thunder, atau Tornado. Arahkan ke sasaran, lalu tekan X atau ketuk tombol kemampuan.</p></details>')
  }
  const distance=i=>Math.hypot(me.x-sim.props[i].x,me.z-sim.props[i].z)
  function nearestTable(){
    return tables.reduce((best,i)=>distance(i)<distance(best)?i:best)
  }
  function nearestFrom(indices){
    return indices.reduce((best,i)=>distance(i)<distance(best)?i:best,indices[0])
  }
  function nearestCarryTarget(){
    let best=null,dist=Infinity
    for(const {user} of sim.actors.values()){
      if(user.id===me.id||user.spectator||user.offline||user.sitting||user.hold!==-1||user.carry||user.carriedBy)continue
      const d=Math.hypot(me.x-user.x,me.z-user.z)
      if(d<=2.6&&d<dist){dist=d;best=user}
    }
    return best
  }
  const lastAbility={}
  function useAbility(){
    const kind=easterEgg(me.name)
    if(!kind||me.spectator||me.carriedBy)return
    const now=Date.now()
    if(now-(lastAbility[kind]||0)<EASTER_EGGS[kind].cooldown)return
    lastAbility[kind]=now
    let aim=me.a,tx,tz
    const pt=sim.aim()
    if(pt){
      const targetX=(kind==='blackhole'||kind==='thunder')?pt.x:(pt.ax??pt.x)
      const targetZ=(kind==='blackhole'||kind==='thunder')?pt.z:(pt.az??pt.z)
      const dx=targetX-me.x,dz=targetZ-me.z
      if(Math.hypot(dx,dz)>.15){
        aim=Math.atan2(dx,dz)
        me.a=aim;moveDirty=true
      }
      if(kind==='blackhole'||kind==='thunder'){tx=round3(pt.x);tz=round3(pt.z)}
    }
    flush()
    const msg={type:'ability',kind,x:round3(me.x),z:round3(me.z),a:round3(aim)}
    if(tx!==undefined){msg.tx=tx;msg.tz=tz}
    send(msg)
  }
  function take(index){
    flush()
    send(me.hold>=0?{type:'drop'}:{type:'take',index})
  }
  function interact(k){
    if(!connected)return
    if(k==='space'){sim.jump();return}
    if(k==='g'){toggleFloor();return}
    if(k==='x'){useAbility();return}
    if(k==='c'){
      flush()
      if(me.carry||me.carriedBy)return send({type:'carry'})
      const target=nearestCarryTarget()
      if(target)send({type:'carry',targetId:target.id})
      else notify('Dekati pemain lain untuk menggendong.')
      return
    }
    if(k==='f'){flush();send({type:'sit'});return}
    const table=nearestTable()
    const lap=nearestFrom(laptopIndices(sim.props))
    take(k==='l'||(distance(table)>2.15&&distance(lap)<=2.15)?lap:table)
  }
  let previous='',wing,downState
  const uiTimer=setInterval(()=>{
    const actions=[]
    if(connected&&wing!==(me.x>7.5&&!isDownstairs(me.z))){
      wing=me.x>7.5&&!isDownstairs(me.z)
      $('#wings').innerHTML=icon(wing?'ArrowLeftFromLine':'ArrowRightFromLine')+'<span>'+(wing?'Panggung':'Samping')+'</span>'
    }
    if(connected&&downState!==isDownstairs(me.z)){
      downState=isDownstairs(me.z)
      $('#floor').innerHTML=icon(downState?'ArrowUpFromLine':'ArrowDownFromLine')+'<span>'+(downState?'Lt. Atas':'Lt. Bawah')+'</span>'
    }
    if(connected&&!active&&!modal.open&&!isSpectator(camera)&&!me.spectator){
      if(me.carriedBy)actions.push(['c','Turun dari gendongan'])
      else if(me.carry){
        const rider=sim.actors.get(me.carry)?.user.name||'pemain'
        actions.push(['c','Turunkan '+rider])
      }else if(me.sitting)actions.push(['f','Berdiri'])
      else if(me.hold>=0){
        const p=placement(me,sim.props,me.hold)
        actions.push(['e',p.valid?(p.onTable?'Taruh di meja':'Letakkan '+sim.props[me.hold].name.toLowerCase()):'Posisi tidak pas'])
      }else{
        if(!isDownstairs(me.z)){
          const table=nearestTable()
          const lap=nearestFrom(laptopIndices(sim.props))
          const stool=nearestFrom(stoolIndices(sim.props))
          if(distance(table)<=2.15)actions.push(['e','Bawa '+sim.props[table].name.toLowerCase()])
          if(distance(lap)<=2.15)actions.push(['l','Bawa '+sim.props[lap].name.toLowerCase()])
          if(distance(stool)<=1.55)actions.push(['f','Duduk'])
        }
        const target=nearestCarryTarget()
        if(target)actions.push(['c','Gendong '+target.name])
      }
      const egg=easterEgg(me.name)
      if(egg&&!me.carriedBy)actions.push(['x',EASTER_EGGS[egg].label])
      $('#jump').disabled=!!(me.sitting||me.carriedBy)
    }
    const html=actions.map(([key,text])=>'<button data-key="'+key+'"><kbd>'+(key==='space'?'SPASI':key.toUpperCase())+'</kbd>'+escapeText(text)+'</button>').join('')
    if(previous!==html){previous=html;action.innerHTML=html}
  },100)
  action.onclick=e=>{const b=e.target.closest('button');if(b)interact(b.dataset.key)}

  const onKeyDown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||modal.open||!connected)return
    const key=e.key.toLowerCase()
    if(key==='escape'){hide();return}
    if(e.target.tagName==='INPUT'||e.repeat)return
    if(key==='k')return controls.camera()
    if(key==='m')return toggleBgm()
    if(key==='v')return setView(camera===1?5:1)
    if(isSpectator(camera)||me.spectator)return
    if(key==='g')return toggleFloor()
    if(key===' '){
      e.preventDefault()
      if(me.carriedBy)return interact('c')
      if(VENUES[roomVenue]?.canJump)sim.jump()
      return
    }
    if(['e','l','f','c','x'].includes(key))interact(key)
    else if(/^[0-9]$/.test(key))gesture(+key)
    else sim.keys.add(key)
  }
  const onKeyUp=e=>sim.keys.delete(e.key.toLowerCase())
  const onDocPointer=e=>{
    if(active&&!panel.contains(e.target)&&!e.target.closest('header,footer,#stage'))hide()
  }
  const onPageHide=()=>{
    endSessionApi(true)
    colyseusRoom?.leave().catch(()=>{})
  }
  const onVisible=()=>{
    if(!document.hidden)triggerImmediateReconnect()
  }
  window.addEventListener('keydown',onKeyDown)
  window.addEventListener('keyup',onKeyUp)
  document.addEventListener('pointerdown',onDocPointer)
  window.addEventListener('pagehide',onPageHide)
  window.addEventListener('online',triggerImmediateReconnect)
  document.addEventListener('visibilitychange',onVisible)

  connect(new URLSearchParams(location.search).get('r')?.toUpperCase())

  return ()=>{
    clearInterval(flushTimer)
    clearInterval(pingTimer)
    clearInterval(uiTimer)
    clearTimeout(retry)
    window.removeEventListener('keydown',onKeyDown)
    window.removeEventListener('keyup',onKeyUp)
    document.removeEventListener('pointerdown',onDocPointer)
    window.removeEventListener('pagehide',onPageHide)
    window.removeEventListener('online',triggerImmediateReconnect)
    document.removeEventListener('visibilitychange',onVisible)
    window.removeEventListener('pointerdown',unlockAudio)
    window.removeEventListener('keydown',unlockAudio)
    endSessionApi(true)
    colyseusRoom?.leave().catch(()=>{})
    sim.dispose()
  }
}
