// Lightweight zero-dependency Web Audio BGM (mutable) + SFX synthesizer.
let ctx, masterBgm, masterSfx, bgmTimer, bgmStep = 0, unlocked = false, lastStepAt = 0
let bgmMuted = false
try { bgmMuted = localStorage.getItem('lakon_bgm_muted') === '1' } catch {}

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    masterBgm = ctx.createGain()
    masterBgm.gain.value = bgmMuted ? 0 : 0.085
    const bgmFilter = ctx.createBiquadFilter()
    bgmFilter.type = 'lowpass'
    bgmFilter.frequency.value = 1650
    masterBgm.connect(bgmFilter)
    bgmFilter.connect(ctx.destination)

    masterSfx = ctx.createGain()
    masterSfx.gain.value = 0.22
    masterSfx.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone(dest, freq, dur, type = 'sine', vol = 0.25, delay = 0, slideTo = null) {
  const c = ensure()
  if (!c) return
  const t0 = c.currentTime + delay
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.025, dur * 0.25))
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain)
  gain.connect(dest)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

function noise(dest, dur, filterFreq = 900, filterType = 'bandpass', vol = 0.25, delay = 0, q = 1.2) {
  const c = ensure()
  if (!c) return
  const t0 = c.currentTime + delay
  const len = Math.max(1, Math.floor(c.sampleRate * dur))
  const buf = c.createBuffer(1, len, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const filter = c.createBiquadFilter()
  filter.type = filterType
  filter.frequency.setValueAtTime(filterFreq, t0)
  filter.Q.value = q
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.03, dur * 0.2))
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(dest)
  src.start(t0)
  src.stop(t0 + dur + 0.02)
}

// Cozy theater-lounge progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
const chords = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 174.61, 220.0, 261.63],
  [130.81, 164.81, 196.0, 246.94]
]
const melody = [523.25, 659.25, 587.33, 523.25, 493.88, 587.33, 523.25, 440.0, 440.0, 523.25, 587.33, 659.25, 523.25, 392.0, 440.0, 493.88]

function tickBgm() {
  if (!ctx || ctx.state !== 'running' || bgmMuted) return
  const bar = Math.floor(bgmStep / 4) % chords.length
  const beat = bgmStep % 4
  if (beat === 0) {
    const ch = chords[bar]
    tone(masterBgm, ch[0] * 0.5, 2.3, 'sine', 0.32, 0)
    for (let i = 0; i < ch.length; i++) {
      tone(masterBgm, ch[i], 2.25, 'triangle', 0.14, i * 0.04)
    }
  }
  if (beat === 0 || beat === 2) {
    const note = melody[bgmStep % melody.length]
    tone(masterBgm, note, 0.85, 'sine', 0.11, 0.02)
  } else if (beat === 3 && (bar === 1 || bar === 3)) {
    const note = melody[(bgmStep + 2) % melody.length]
    tone(masterBgm, note, 0.65, 'sine', 0.08, 0.03)
  }
  bgmStep = (bgmStep + 1) % 16
}

export function unlockAudio() {
  if (unlocked) {
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {})
    return
  }
  const c = ensure()
  if (!c) return
  unlocked = true
  if (!bgmTimer) {
    tickBgm()
    bgmTimer = setInterval(tickBgm, 620)
  }
}

export function isBgmMuted() { return bgmMuted }

export function setBgmMuted(muted) {
  bgmMuted = !!muted
  try { localStorage.setItem('lakon_bgm_muted', bgmMuted ? '1' : '0') } catch {}
  if (ctx && masterBgm) {
    const now = ctx.currentTime
    masterBgm.gain.cancelScheduledValues(now)
    masterBgm.gain.setValueAtTime(masterBgm.gain.value, now)
    masterBgm.gain.linearRampToValueAtTime(bgmMuted ? 0 : 0.085, now + 0.2)
  }
  return bgmMuted
}

export function playSfx(name) {
  if (!unlocked) return
  const c = ensure()
  if (!c || c.state !== 'running') return
  switch (name) {
    case 'step': {
      const now = performance.now()
      if (now - lastStepAt < 310) return
      lastStepAt = now
      tone(masterSfx, 130 + Math.random() * 25, 0.055, 'triangle', 0.09, 0, 75)
      break
    }
    case 'join':
      tone(masterSfx, 523.25, 0.16, 'sine', 0.22, 0)
      tone(masterSfx, 659.25, 0.24, 'sine', 0.22, 0.09)
      break
    case 'leave':
      tone(masterSfx, 440, 0.16, 'sine', 0.18, 0, 310)
      break
    case 'pick':
      tone(masterSfx, 290, 0.09, 'triangle', 0.26, 0, 480)
      break
    case 'drop':
      tone(masterSfx, 240, 0.11, 'triangle', 0.26, 0, 120)
      break
    case 'spawn':
      tone(masterSfx, 392, 0.1, 'sine', 0.22, 0)
      tone(masterSfx, 587.33, 0.16, 'sine', 0.22, 0.07)
      break
    case 'sit':
      tone(masterSfx, 190, 0.12, 'sine', 0.22, 0, 130)
      break
    case 'carry':
      tone(masterSfx, 300, 0.14, 'sine', 0.24, 0, 560)
      break
    case 'release':
      tone(masterSfx, 460, 0.13, 'sine', 0.22, 0, 240)
      break
    case 'emote':
      tone(masterSfx, 620, 0.09, 'sine', 0.15, 0, 780)
      break
    case 'view':
      tone(masterSfx, 420, 0.08, 'sine', 0.14, 0, 540)
      break
    case 'jump':
      tone(masterSfx, 240, 0.24, 'sine', 0.2, 0, 620)
      noise(masterSfx, 0.14, 1400, 'bandpass', 0.12, 0, 1.8)
      break
    case 'land':
      tone(masterSfx, 145, 0.11, 'triangle', 0.18, 0, 68)
      noise(masterSfx, 0.08, 520, 'lowpass', 0.12)
      break
    case 'gun':
      tone(masterSfx, 980, 0.13, 'sawtooth', 0.28, 0, 150)
      noise(masterSfx, 0.08, 2200, 'highpass', 0.22)
      break
    case 'hit':
      tone(masterSfx, 220, 0.18, 'triangle', 0.36, 0, 75)
      tone(masterSfx, 520, 0.12, 'sine', 0.2, 0.02, 260)
      noise(masterSfx, 0.09, 1200, 'bandpass', 0.25)
      break
    case 'fireball':
      tone(masterSfx, 260, 0.26, 'sawtooth', 0.2, 0, 120)
      noise(masterSfx, 0.28, 650, 'bandpass', 0.3, 0, 0.8)
      break
    case 'boom':
      tone(masterSfx, 140, 0.42, 'sine', 0.42, 0, 38)
      noise(masterSfx, 0.45, 360, 'lowpass', 0.4, 0, 0.7)
      break
    case 'blackhole':
      tone(masterSfx, 110, 0.85, 'sine', 0.3, 0, 52)
      tone(masterSfx, 220, 0.7, 'triangle', 0.18, 0.05, 88)
      noise(masterSfx, 0.6, 260, 'lowpass', 0.22)
      break
    case 'thunder':
      noise(masterSfx, 0.14, 2800, 'highpass', 0.36)
      noise(masterSfx, 0.55, 280, 'lowpass', 0.38, 0.06)
      tone(masterSfx, 160, 0.38, 'sawtooth', 0.22, 0.04, 48)
      break
    case 'tornado':
      noise(masterSfx, 0.7, 720, 'bandpass', 0.3, 0, 2.4)
      tone(masterSfx, 320, 0.55, 'sine', 0.16, 0, 520)
      break
  }
}
