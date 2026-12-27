import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { Client } from 'colyseus.js'
import { LIMIT, LOWER_Y, furniture, placement, seatPose, tables } from '../src/shared.js'

async function waitForReady(proc) {
  let buf = ''
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Colyseus startup timeout: ' + buf)), 8000)
    const onData = chunk => {
      buf += String(chunk)
      if (/Lakon Colyseus listening/.test(buf)) {
        clearTimeout(timer)
        proc.stdout.off('data', onData)
        resolve(buf)
      }
    }
    proc.stdout.on('data', onData)
  })
}

let server, endpoint
before(async () => {
  const port = 2577
  server = spawn(process.execPath, ['colyseus-server/index.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', COLYSEUS_PORT: String(port), OFFLINE_GRACE_MS: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true
  })
  await waitForReady(server)
  endpoint = `ws://127.0.0.1:${port}`
})

after(async () => {
  if (server?.exitCode === null && !server.killed) {
    const exited = once(server, 'exit')
    server.kill()
    await exited
  }
})

async function connectGuest(t, code = '', options = {}, url = endpoint) {
  const client = new Client(url)
  const queue = []
  const mvQueue = []
  const waiters = []
  const mvWaiters = []
  const push = (list, waitList, item) => {
    if (waitList.length) waitList.shift()(item)
    else list.push(item)
  }
  const room = code
    ? await client.joinById(code, options)
    : await client.create('lakon', options)
  t.after(() => { try { room.connection?.close() } catch {} })
  room.onMessage('pkt', pkt => push(queue, waiters, pkt))
  room.onMessage('mv', bytes => {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    const dv = new DataView(view.buffer, view.byteOffset, view.byteLength)
    push(mvQueue, mvWaiters, {
      slot: Math.round(dv.getFloat32(0, true)),
      x: dv.getFloat32(4, true),
      y: dv.getFloat32(8, true),
      z: dv.getFloat32(12, true),
      a: dv.getFloat32(16, true)
    })
  })
  const next = (list, waitList) => new Promise((resolve, reject) => {
    if (list.length) return resolve(list.shift())
    const timer = setTimeout(() => reject(new Error('Timed out waiting for message')), 4000)
    waitList.push(item => { clearTimeout(timer); resolve(item) })
  })
  const welcome = await next(queue, waiters)
  assert.equal(welcome.type, 'welcome')
  return {
    room,
    welcome,
    send(msg) { room.send('msg', msg) },
    sendMove(x, y, z, a) {
      const buf = new ArrayBuffer(16)
      const dv = new DataView(buf)
      dv.setFloat32(0, x, true); dv.setFloat32(4, y, true); dv.setFloat32(8, z, true); dv.setFloat32(12, a, true)
      room.sendBytes('mv', new Uint8Array(buf))
    },
    async read(type) {
      const pkt = await next(queue, waiters)
      assert.equal(pkt.type, type, 'Expected ' + type + ' got ' + JSON.stringify(pkt))
      return pkt
    },
    readMove() { return next(mvQueue, mvWaiters) }
  }
}

test('Colyseus binary Float32Array sync delivers compact (slot, x, y, z, a) including lower floor', { timeout: 6000 }, async t => {
  const a = await connectGuest(t)
  const b = await connectGuest(t, a.welcome.code)
  await a.read('entered')

  a.sendMove(1.25, 0, -1.5, 1.2)
  const mv1 = await b.readMove()
  assert.equal(mv1.slot, a.welcome.user.slot)
  assert.ok(Math.abs(mv1.x - 1.25) < 1e-4)
  assert.equal(mv1.y, 0)
  assert.ok(Math.abs(mv1.z - (-1.5)) < 1e-4)
  assert.ok(Math.abs(mv1.a - 1.2) < 1e-4)

  // Move onto lower floor -> server computes authoritative LOWER_Y (-1.83)
  a.sendMove(0, 0, 6.8, Math.PI)
  const mv2 = await b.readMove()
  assert.ok(Math.abs(mv2.y - LOWER_Y) < 1e-3)
  assert.ok(Math.abs(mv2.z - 6.8) < 1e-4)
})

test('Room supports up to 10 players and configurable per-room limit (2-10)', { timeout: 8000 }, async t => {
  assert.equal(LIMIT, 10)
  const a = await connectGuest(t, '', { limit: 3 })
  assert.equal(a.welcome.limit, 3)
  const b = await connectGuest(t, a.welcome.code)
  await a.read('entered')

  a.send({ type: 'limit', limit: 2 })
  assert.equal((await a.read('limit')).limit, 2)
  assert.equal((await b.read('limit')).limit, 2)

  await assert.rejects(() => connectGuest(t, a.welcome.code))

  a.send({ type: 'limit', limit: 10 })
  assert.equal((await a.read('limit')).limit, 10)
  assert.equal((await b.read('limit')).limit, 10)

  const others = [a, b]
  while (others.length < 10) {
    const g = await connectGuest(t, a.welcome.code)
    others.push(g)
  }
  assert.equal(others.length, 10)
  await assert.rejects(() => connectGuest(t, a.welcome.code))
})

test('Props, tables, stools, spawn up to 10 stools & 10 laptops, carry, and Easter-egg abilities work', { timeout: 8000 }, async t => {
  const a = await connectGuest(t)
  const b = await connectGuest(t, a.welcome.code)
  await a.read('entered')

  // Spawn 9 extra stools (max 10)
  for (let i = 2; i <= 10; i++) {
    a.send({ type: 'spawn', kind: 'stool' })
    const evA = await a.read('spawned')
    const evB = await b.read('spawned')
    assert.equal(evA.prop.kind, 'stool')
    assert.equal(evB.index, evA.index)
  }
  a.send({ type: 'spawn', kind: 'stool' })
  assert.ok((await a.read('notice')).message)

  // Spawn 9 extra laptops (max 10)
  for (let i = 2; i <= 10; i++) {
    a.send({ type: 'spawn', kind: 'laptop' })
    await a.read('spawned')
    await b.read('spawned')
  }
  a.send({ type: 'spawn', kind: 'laptop' })
  assert.ok((await a.read('notice')).message)

  // Carry another player and release
  a.send({ type: 'state', x: -1.4, z: 0.65, a: 0 })
  await b.read('state')
  a.send({ type: 'carry' })
  const c1 = await a.read('state'), r1 = await a.read('state')
  await b.read('state'); await b.read('state')
  assert.equal(c1.user.carry, r1.user.id)
  assert.equal(r1.user.carriedBy, c1.user.id)

  b.send({ type: 'carry' })
  const c2 = await a.read('state'), r2 = await a.read('state')
  await b.read('state'); await b.read('state')
  assert.equal(c2.user.carry, '')
  assert.equal(r2.user.carriedBy, '')

  // Easter-egg Blackhole with target coordinates
  a.send({ type: 'state', x: 0, z: 0, a: 0, name: 'Blackhole' })
  await b.read('state')
  a.send({ type: 'ability', kind: 'blackhole', x: 0, z: 0, a: 0, tx: 1.5, tz: -0.5 })
  const fxA = await a.read('ability')
  const fxB = await b.read('ability')
  assert.equal(fxA.kind, 'blackhole')
  assert.equal(fxB.tx, 1.5)
  assert.equal(fxB.tz, -0.5)
})

test('Disconnected guest stays pale/offline during grace period then vanishes', { timeout: 8000 }, async t => {
  const port = 2578
  const srv = spawn(process.execPath, ['colyseus-server/index.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', COLYSEUS_PORT: String(port), OFFLINE_GRACE_MS: '350' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true
  })
  t.after(async () => {
    if (srv.exitCode === null && !srv.killed) {
      const exited = once(srv, 'exit')
      srv.kill()
      await exited
    }
  })
  await waitForReady(srv)
  const url = `ws://127.0.0.1:${port}`

  const a = await connectGuest(t, '', {}, url)
  const b = await connectGuest(t, a.welcome.code, {}, url)
  await a.read('entered')

  await b.room.leave()
  const ghost = await a.read('state')
  assert.equal(ghost.user.id, b.welcome.user.id)
  assert.equal(ghost.user.offline, true)
  const left = await a.read('left')
  assert.equal(left.id, b.welcome.user.id)
})

test('Room venues (moon, mars), owner switching, low-gravity Y sync, and player ping broadcast', { timeout: 8000 }, async t => {
  const a = await connectGuest(t, '', { venue: 'moon' })
  assert.equal(a.welcome.venue, 'moon')
  assert.equal(a.welcome.ownerId, a.welcome.user.id)

  const b = await connectGuest(t, a.welcome.code)
  assert.equal(b.welcome.venue, 'moon')
  await a.read('entered')

  // On Moon, high jump Y (2.35) is preserved in binary mv sync!
  a.sendMove(0.5, 2.35, 0.2, 0.4)
  const mvMoon = await b.readMove()
  assert.ok(Math.abs(mvMoon.y - 2.35) < 1e-3, 'Expected Moon jump Y ~2.35, got ' + mvMoon.y)

  // Non-owner cannot change venue
  b.send({ type: 'venue', venue: 'mars' })
  const denied = await b.read('notice')
  assert.match(denied.message, /pemilik/i)

  // Owner can switch venue to Mars
  a.send({ type: 'venue', venue: 'mars' })
  assert.equal((await a.read('venue')).venue, 'mars')
  assert.equal((await b.read('venue')).venue, 'mars')

  // Ping / pong & broadcast pings map
  const pongPromise = new Promise(resolve => a.room.onMessage('pong', resolve))
  a.room.send('ping', { t: 12345, rtt: 37 })
  const pong = await pongPromise
  assert.equal(pong.t, 12345)
  const pings = await b.read('pings')
  assert.equal(pings.map[a.welcome.user.id], 37)
})

test('Solo player stays alive in room during disconnect grace period and reconnects seamlessly with token', { timeout: 8000 }, async t => {
  const port = 2580
  const srv = spawn(process.execPath, ['colyseus-server/index.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', COLYSEUS_PORT: String(port), OFFLINE_GRACE_MS: '2500' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true
  })
  t.after(async () => {
    if (srv.exitCode === null && !srv.killed) {
      const exited = once(srv, 'exit')
      srv.kill()
      await exited
    }
  })
  await waitForReady(srv)
  const url = `ws://127.0.0.1:${port}`

  // Solo player creates a Moon room and moves
  const a = await connectGuest(t, '', { venue: 'moon' }, url)
  const code = a.welcome.code
  const token = a.welcome.token
  a.send({ type: 'state', x: 2.2, z: -0.8, a: 1.1, name: 'Astronot' })
  await new Promise(r => setTimeout(r, 80))

  // Simulate abrupt network disconnect (close WebSocket)
  a.room.connection.close()
  await new Promise(r => setTimeout(r, 250))

  // Reconnect with same room code + token -> room is still alive and revives the exact character!
  const revived = await connectGuest(t, code, { token }, url)
  assert.equal(revived.welcome.code, code)
  assert.equal(revived.welcome.venue, 'moon')
  assert.equal(revived.welcome.user.name, 'Astronot')
  assert.equal(revived.welcome.user.offline, false)
  assert.equal(revived.welcome.user.slot, a.welcome.user.slot)
})
