import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Run against the built app with npm start in another terminal.
const url = process.env.URL || 'http://localhost:3000/'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
})
const errors = []
const self = '#labels .tag.self'
const other = '#labels .tag:not(.self)'

async function guest(viewport) {
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(30000)
  page.on('pageerror', error => {
    console.error(error)
    errors.push(error.message)
  })
  // Inspect animated joints via Three's scene observer.
  await page.addInitScript(() => {
    window.__THREE_DEVTOOLS__ = new EventTarget()
    window.__THREE_DEVTOOLS__.addEventListener('observe', ({ detail }) => {
      if (detail.isScene) window.stageScene = detail
    })
    window.findActor = slot => window.stageScene?.getObjectByName('actor' + slot)
  })
  return page
}

async function state(page, selector = self) {
  return page.locator(selector).evaluate(({ dataset: d }) =>
    ({ name: d.name, x: Number(d.x), z: Number(d.z), a: Number(d.a), pose: Number(d.pose) })
  )
}

async function checkSync(actor, observer) {
  const expected = await state(actor)
  await observer.waitForFunction(({ other, expected }) => {
    const data = document.querySelector(other)?.dataset
    return data?.name === expected.name && +data.pose === expected.pose &&
      Math.hypot(+data.x - expected.x, +data.z - expected.z) < 0.03 &&
      Math.abs(Math.sin((+data.a - expected.a) / 2)) < 0.015
  }, { other, expected })
  return expected
}

async function holdKey(page, key, field, observer) {
  const before = await state(page)
  await page.keyboard.down(key)
  try {
    await page.waitForFunction(({ self, before, field }) =>
      Math.abs(Number(document.querySelector(self).dataset[field]) - before[field]) > 0.15,
    { self, before, field })
    if (field === 'x') {
      await Promise.all([page, observer].map(view => view.waitForFunction(() => {
        const actor = window.findActor(0)
        if (!actor) return false
        return [-1, 1].some(side => {
          const shoulder = actor.getObjectByName('shoulder' + side)
          const hip = actor.getObjectByName('hip' + side)
          const knee = hip?.getObjectByName('knee' + side)
          return shoulder?.getObjectByName('elbow' + side) &&
            Math.abs(shoulder.rotation.x) > 0.07 && knee?.rotation.x > 0.07
        })
      })))
    }
  } finally {
    await page.keyboard.up(key)
  }
}

async function pose(actor, observer, number) {
  await actor.keyboard.press(String(number))
  await actor.locator(self + '[data-pose="' + number + '"]').waitFor({ state: 'attached' })
  await checkSync(actor, observer)
}

async function camera(actor, observer, view) {
  await actor.locator('#camera').click()
  await actor.locator('#panel').getByRole('button', {
    name: view === 3 ? 'Penonton' : 'Panggung', exact: true
  }).click()
  await actor.locator('body[data-view="' + view + '"]').waitFor({ state: 'attached' })
  await Promise.all([actor, observer].map(page =>
    page.waitForFunction(({ player, partner, spectator }) =>
      document.querySelector(player)?.hidden === spectator &&
      window.findActor(0)?.visible === !spectator &&
      document.querySelector(partner)?.hidden === false &&
      window.findActor(1)?.visible === true,
    { player: page === actor ? self : other, partner: page === actor ? other : self, spectator: view === 3 })
  ))
}

try {
  const first = await guest({ width: 1120, height: 720 })
  const second = await guest({ width: 390, height: 844 })
  await first.goto(url)
  await first.waitForURL(/[?&]r=[A-Z0-9]{6}/)
  await second.goto(first.url())
  await Promise.all([first, second].map(page =>
    page.locator(other).waitFor({ state: 'attached' })
  ))
  const player1 = await checkSync(first, second)
  const player2 = await checkSync(second, first)
  assert.notEqual(player1.name, player2.name)
  console.log('Shared guest room:', player1, player2)

  await holdKey(first, 'd', 'x', second)
  const moved = await checkSync(first, second)
  assert.ok(moved.x > player1.x)
  await holdKey(first, 'q', 'a')
  const turned = await checkSync(first, second)
  assert.equal(turned.x, moved.x)
  assert.equal(turned.z, moved.z)
  await second.waitForFunction(({ x, a }) => {
    const actor = window.findActor(0)
    return Math.abs(actor.position.x - x) < 0.05 && Math.cos(actor.rotation.y - a) > 0.998
  }, turned)
  assert.deepEqual(await state(second), player2)
  console.log('Movement and independent turning:', moved, turned)

  for (let i = 1; i <= 6; i++) await pose(first, second, i)
  await Promise.all([first, second].map(view => view.waitForFunction(() =>
    [-1, 1].every(side => window.findActor(0).getObjectByName('shoulder' + side).rotation.z * side > 1.3)
  )))
  await pose(second, first, 2)
  assert.equal((await state(first)).pose, 6)
  console.log('Six gestures synchronized, both guests independently controlled')

  await camera(first, second, 3)
  await camera(first, second, 0)
  console.log('Spectator mode hides and restores the player and label for both guests')

  await second.close()
  await first.locator(other).waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  console.log('PASS — two guests, movement, facing, gestures, departure')
} finally {
  await browser.close()
}
