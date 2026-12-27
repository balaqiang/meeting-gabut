import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import WebSocket from 'ws'

// One keyboard player, plus an independent guest observing the room protocol.
const url = new URL(process.env.URL || 'http://localhost:3000/')
const socketURL = new URL('/room', url)
socketURL.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
})
const page = await browser.newPage({ viewport: { width: 1040, height: 680 } })
page.setDefaultTimeout(30000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
await page.addInitScript(() => {
  window.__THREE_DEVTOOLS__ = new EventTarget()
  window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
    if (detail.isScene) window.stageScene = detail
  })
})
const self = '#labels .tag.self'
const remote = '#labels .tag:not(.self)'
let peer, player, props
const send = message => peer.send(JSON.stringify(message))

async function received(test, description) {
  const end = Date.now() + 5000
  while (!test()) {
    if (Date.now() >= end) assert.fail('Peer did not receive ' + description + ': ' + JSON.stringify(player))
    await delay(30)
  }
}

async function observe(selector, field, value) {
  await page.locator(selector + '[data-' + field + '="' + value + '"]').waitFor({ state: 'attached' })
  if (selector === self) await received(() => player[field] === value, field + '=' + value)
  if ((field === 'sitting' && value) || (field === 'hold' && value >= 0)) {
    const joint = field === 'sitting' ? 'hip' : 'shoulder'
    await page.waitForFunction(({ slot, joint }) => {
      const actor = window.stageScene?.getObjectByName('actor' + slot)
      return [-1, 1].every(side =>
        actor?.getObjectByName(joint + side)?.rotation.x < (joint === 'hip' ? -1.3 : -0.8))
    }, { slot: selector === self ? 0 : 1, joint })
  }
}

async function walk(key, field, target) {
  const direction = ['a', 'w'].includes(key) ? -1 : 1
  await page.keyboard.down(key)
  try {
    await page.waitForFunction(({ self, field, target, direction }) =>
      (+document.querySelector(self).dataset[field] - target) * direction >= 0,
    { self, field, target, direction })
  } finally {
    await page.keyboard.up(key)
  }
  const value = Number(await page.locator(self).getAttribute('data-' + field))
  await received(() => Math.abs(player[field] - value) < 0.05, 'walk to ' + field + '=' + value)
}

async function press(key, field, value) {
  await page.keyboard.press(key)
  await observe(self, field, value)
}

try {
  await page.goto(url.href)
  await page.waitForURL(/[?&]r=[A-Z0-9]{6}/)
  peer = new WebSocket(socketURL)
  peer.on('message', data => {
    const m = JSON.parse(data)
    if (m.type === 'welcome') {
      player = m.users[0]
      props = m.props
    }
    if (m.type === 'state' && m.user.id === player?.id) player = m.user
    if (m.type === 'prop') props[m.index] = m.prop
    if (['notice', 'error'].includes(m.type)) errors.push(m.message)
  })
  await once(peer, 'open')
  send({ type: 'join', code: new URL(page.url()).searchParams.get('r') })
  await received(() => player && props, 'room snapshot')
  const stool = props[1]
  const originalTable = props[4]
  assert.equal(props[5].onTable, true)

  send({ type: 'state', x: stool.x, z: stool.z + 0.6, a: Math.PI })
  send({ type: 'sit' })
  await observe(remote, 'sitting', true)
  send({ type: 'sit' })
  await observe(remote, 'sitting', false)
  send({ type: 'state', x: 5, z: 2, a: 0 })

  await walk('a', 'x', stool.x + 0.25)
  await walk('w', 'z', stool.z + 0.6)
  await page.locator('#action [data-key="f"]').waitFor()
  await press('f', 'sitting', true)
  assert.ok(Math.hypot(player.x - stool.x, player.z - stool.z) < 0.05)
  await press('f', 'sitting', false)
  console.log('Both guests can sit and stand')

  await page.locator('#action [data-key="e"]').waitFor()
  await press('e', 'hold', 4)
  await walk('s', 'z', 2.7)
  await page.locator('#footprint[data-valid="false"]').waitFor({ state: 'attached' })
  await page.keyboard.press('e')
  await walk('d', 'x', -0.25)
  assert.equal(player.hold, 4, 'Invalid placement must keep the table in hand')
  await walk('w', 'z', 0.8)
  await page.locator('#footprint[data-valid="true"]').waitFor({ state: 'attached' })
  await press('e', 'hold', -1)
  const table = props[4]
  assert.ok(Math.abs(table.x - originalTable.x) > 2)
  assert.equal(props[5].onTable, true)
  assert.equal(props[5].x, table.x)
  assert.equal(props[5].z, table.z)
  console.log('Table relocated with laptop; invalid drop blocked', table)

  await page.locator('#action [data-key="l"]').waitFor()
  await press('l', 'hold', 5)
  await walk('d', 'x', 1.2)
  await page.locator('#footprint[data-valid="true"]').waitFor({ state: 'attached' })
  await press('l', 'hold', -1)
  assert.equal(props[5].onTable, false)
  assert.ok(props[5].x > table.x + 1)
  assert.deepEqual(props[4], table)
  console.log('Laptop moved independently', props[5])

  send({ type: 'state', x: props[5].x, z: props[5].z + 0.6, a: Math.PI })
  send({ type: 'take', index: 5 })
  await observe(remote, 'hold', 5)
  send({ type: 'state', x: table.x, z: table.z + 0.9, a: Math.PI })
  send({ type: 'drop' })
  await observe(remote, 'hold', -1)
  await received(() => props[5].onTable, 'laptop returned to the table')
  assert.equal(props[5].table, 4)

  // The keyboard player carries the middle spare table out of the right wing.
  const adjacent = [props[6], props[8]]
  assert.ok(props[7].x > 7.5)
  await walk('d', 'x', 9)
  await page.locator('#action [data-key="e"]').waitFor()
  await press('e', 'hold', 7)
  await walk('a', 'x', 7)
  await page.locator('#footprint[data-valid="true"]').waitFor({ state: 'attached' })
  await press('e', 'hold', -1)
  const moved = props[7]
  assert.ok(moved.x < 7.5)
  console.log('Spare table carried onto the stage', moved)

  // The other guest picks up that same table and returns it to the wing.
  send({ type: 'state', x: moved.x - 1, z: moved.z, a: Math.PI / 2 })
  send({ type: 'take', index: 7 })
  await observe(remote, 'hold', 7)
  send({ type: 'state', x: 8.8, z: 0, a: Math.PI / 2 })
  await page.waitForFunction(remote => Number(document.querySelector(remote).dataset.x) > 7.5, remote)
  send({ type: 'drop' })
  await observe(remote, 'hold', -1)
  await received(() => props[7].x > 7.5, 'spare table returned to wing')
  assert.deepEqual([props[6], props[8]], adjacent)
  assert.deepEqual(props[4], table)
  assert.equal(props[5].table, 4)
  console.log('Second guest returned the spare table', props[7])
  assert.deepEqual(errors, [])
  console.log('PASS — seating, placement hints, invalid drop, laptop and two-player table transport')
} finally {
  peer?.close()
  await browser.close()
}
