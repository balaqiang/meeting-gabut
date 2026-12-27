import { randomInt } from 'node:crypto'
import { Room } from 'colyseus'
import { changeRoom } from '../room-actions.js'
import { LIMIT, EASTER_EGGS, easterEgg, clampPlayerY, validVenue, playerPosition, position, isMovableDecor, isStool } from '../src/shared.js'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newCode = () => Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
const offlineGrace = () => {
  const raw = process.env.OFFLINE_GRACE_MS
  if (raw === undefined) return 10000
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n >= 0 ? n : 10000
}

export class LakonRoom extends Room {
  onCreate(options = {}) {
    this.maxClients = LIMIT
    // Keep room alive during the offline ghost grace window so a solo or briefly
    // disconnected player can reconnect seamlessly to the exact same room.
    this.autoDispose = false
    this.roomId = (typeof options.code === 'string' && /^[A-HJ-NP-Z2-9]{6}$/.test(options.code))
      ? options.code
      : newCode()
    this.roomState = null
    this.cooldowns = new Map()
    this.ghostTimers = new Set()
    this.initialLimit = Number.isInteger(options.limit) ? options.limit : LIMIT
    this.initialVenue = validVenue(options.venue)
    this.lastPingBroadcast = 0
    this.pingsDirty = false

    // 15-20Hz compact binary position packet: client sends Float32Array([x, y, z, a]) (16 bytes).
    // Server validates & broadcasts Float32Array([slot, x, y, z, a]) (20 bytes) to all other clients.
    this.onMessage('mv', (client, bytes) => {
      if (!this.roomState || !bytes) return
      const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
      if (view.byteLength < 16) return
      const dv = new DataView(view.buffer, view.byteOffset, view.byteLength)
      const x = dv.getFloat32(0, true), rawY = dv.getFloat32(4, true), z = dv.getFloat32(8, true), a = dv.getFloat32(12, true)
      if (![x, rawY, z, a].every(Number.isFinite)) return
      const entry = this.roomState.users.find(e => e.user.id === client.sessionId)
      if (!entry) return
      const u = entry.user
      if (u.spectator || u.offline || u.sitting || u.carriedBy) return
      entry.seen = Date.now()
      Object.assign(u, playerPosition({ x, z, a }, u.hold))
      const y = clampPlayerY(this.roomState.venue, u.x, u.z, rawY)
      u.y = y
      const out = new ArrayBuffer(20)
      const odw = new DataView(out)
      odw.setFloat32(0, u.slot, true)
      odw.setFloat32(4, u.x, true)
      odw.setFloat32(8, y, true)
      odw.setFloat32(12, u.z, true)
      odw.setFloat32(16, u.a, true)
      this.broadcastBytes('mv', new Uint8Array(out), { except: client })
    })

    // Lightweight ping/pong RTT measurement & broadcast so every nameplate displays live ping.
    this.onMessage('ping', (client, data) => {
      const t = typeof data === 'number' ? data : data?.t
      client.send('pong', { t })
      if (!this.roomState) return
      const entry = this.roomState.users.find(e => e.user.id === client.sessionId)
      if (!entry) return
      entry.seen = Date.now()
      if (Number.isFinite(data?.rtt)) {
        const rtt = Math.max(1, Math.min(9999, Math.round(data.rtt)))
        if (entry.user.ping !== rtt) {
          entry.user.ping = rtt
          this.pingsDirty = true
        }
      }
      const now = Date.now()
      if (this.pingsDirty && now - this.lastPingBroadcast >= 1400) {
        this.broadcastPings()
      }
    })

    // Discrete & authoritative room messages (avatar, pose, props, carry, spawn, limit, spectate)
    this.onMessage('msg', (client, m) => {
      if (!m || typeof m !== 'object') return
      if (m.type === 'ability') {
        this.handleAbility(client, m)
        return
      }
      if (m.type === 'prop' && m.live) {
        this.handleLiveProp(client, m)
        return
      }
      this.applyAction(client.sessionId, 'message', m)
    })

    // Periodic ghost sweep & ping sync (passes live client IDs so idle players are never kicked)
    this.setSimulationInterval(() => {
      if (!this.roomState) return
      if (this.pingsDirty) this.broadcastPings()
      this.sweepAndDispose()
    }, 3000)
  }

  sweepAndDispose() {
    if (!this.roomState) return
    const activeIds = new Set(this.clients.map(c => c.sessionId))
    this.applyAction('', 'expire', { activeIds })
    if (this.clients.length === 0 && (!this.roomState || this.roomState.users.length === 0)) {
      this.disconnect().catch(() => {})
    }
  }

  broadcastPings() {
    if (!this.roomState) return
    this.pingsDirty = false
    this.lastPingBroadcast = Date.now()
    const map = {}
    for (const { user } of this.roomState.users) {
      if (!user.offline && Number.isFinite(user.ping) && user.ping > 0) map[user.id] = user.ping
    }
    this.broadcast('pkt', { type: 'pings', map })
  }

  deliver(events) {
    for (const { packet, to, except } of events) {
      for (const client of this.clients) {
        if (client.sessionId === except || (to && to !== client.sessionId)) continue
        if (packet.type === 'expired') client.leave(4012)
        else client.send('pkt', packet)
      }
    }
  }

  applyAction(id, action, m) {
    const change = changeRoom(this.roomState, this.roomId, id, action, m)
    if (change.room) {
      this.roomState = change.room
      this.maxClients = this.roomState.limit || LIMIT
    }
    if (change.events?.length) this.deliver(change.events)
    return change.result
  }

  handleLiveProp(client, m) {
    if (!this.roomState || !Number.isInteger(m.index) || !isMovableDecor(m.index, this.roomState.props)) return
    const entry = this.roomState.users.find(e => e.user.id === client.sessionId)
    if (!entry || entry.user.spectator || entry.user.offline) return
    if (isStool(m.index, this.roomState.props)) {
      for (const e of this.roomState.users) {
        if (e.user.sitting && (e.user.seat ?? 1) === m.index) return
      }
    }
    const p = position(m)
    Object.assign(this.roomState.props[m.index], p)
    this.deliver([{ packet: { type: 'prop', index: m.index, prop: p }, except: client.sessionId }])
  }

  handleAbility(client, m) {
    if (!this.roomState) return
    const entry = this.roomState.users.find(e => e.user.id === client.sessionId)
    if (!entry) return
    const u = entry.user
    const kind = easterEgg(u.name)
    if (!kind || u.spectator || u.offline || u.carriedBy) return
    const now = Date.now()
    const ck = client.sessionId + ':' + kind
    if (now - (this.cooldowns.get(ck) || 0) < EASTER_EGGS[kind].cooldown) return
    this.cooldowns.set(ck, now)
    const pos = playerPosition({
      x: Number.isFinite(m.x) ? m.x : u.x,
      z: Number.isFinite(m.z) ? m.z : u.z,
      a: Number.isFinite(m.a) ? m.a : u.a
    }, -1)
    const tx = Number.isFinite(m.tx) ? m.tx : undefined
    const tz = Number.isFinite(m.tz) ? m.tz : undefined
    this.deliver([{ packet: { type: 'ability', id: client.sessionId, kind, x: pos.x, z: pos.z, a: pos.a, tx, tz, ts: now } }])
  }

  onJoin(client, options = {}) {
    const action = this.roomState ? 'join' : 'create'
    const result = this.applyAction(client.sessionId, action, {
      code: this.roomId,
      token: options.token,
      limit: this.initialLimit,
      venue: this.initialVenue
    })
    if (result !== 'ok') {
      const message = result === 'full' ? 'Ruang sudah penuh.' : 'Ruang tidak ditemukan.'
      client.send('pkt', { type: 'error', message })
      client.leave(4001)
    }
  }

  onLeave(client) {
    if (!this.roomState) return
    const result = this.applyAction(client.sessionId, 'leave')
    if (result === 'offline') {
      const grace = offlineGrace()
      const timer = setTimeout(() => {
        this.ghostTimers.delete(timer)
        this.sweepAndDispose()
      }, grace + 120)
      timer.unref()
      this.ghostTimers.add(timer)
    } else if (this.clients.length === 0 && this.roomState.users.length === 0) {
      this.disconnect().catch(() => {})
    }
  }

  onDispose() {
    for (const t of this.ghostTimers) clearTimeout(t)
    this.ghostTimers.clear()
  }
}
