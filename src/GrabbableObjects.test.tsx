import { afterEach, describe, expect, it } from 'vitest'
import { cleanup } from 'vitest-browser-react'
import { DEFAULT_TUNING, FLOOR_Y } from './GrabbableObjects'
import { OPEN, PINCHED, wait } from './test/FakeWebcam'
import { renderScene } from './test/renderScene'

afterEach(async () => {
  await cleanup()
})

const ON_FLOOR = FLOOR_Y + 0.6

describe('grabbing and throwing', () => {
  it('rests objects on the floor, within view', async () => {
    const { get } = await renderScene()
    for (const model of ['box', 'gem', 'ball', 'ring'] as const) {
      const { x, y } = get(model)
      expect(y).toBeGreaterThan(FLOOR_Y)
      expect(y).toBeLessThan(ON_FLOOR)
      expect(Math.abs(x)).toBeLessThan(3.2)
    }
  })

  it('carries a pinched object, and drops it on release', async () => {
    const { webcam, get, pickUp } = await renderScene()
    await pickUp('ball')
    await webcam.moveHand({ x: 1.8, y: 0.6 }, 500)
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(true)
    await expect.poll(() => get('ball').x, { timeout: 3000 }).toBeCloseTo(1.8, 1)
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeCloseTo(0.6, 1)

    webcam.hands = [{ x: 1.8, y: 0.6, gap: OPEN }]
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeLessThan(ON_FLOOR)
  })

  it('ignores an open hand', async () => {
    const { webcam, get } = await renderScene()
    const { x, y } = get('ball')
    webcam.hands = [{ x, y, gap: OPEN }]
    await webcam.moveHand({ x, y: y + 1.5 }, 400)
    expect(get('ball').y).toBeLessThan(ON_FLOOR)
  })

  it('does not grab when an already closed hand sweeps past', async () => {
    const { webcam, get } = await renderScene()
    const { x, y } = get('box')
    webcam.hands = [{ x, y: y + 1.6, gap: PINCHED }]
    await wait(400)
    await webcam.moveHand({ x, y }, 400)
    await wait(200)
    expect(get('box').held).toBe(false)
  })

  it('throws upwards and catches on the way down', async () => {
    const { webcam, get, pickUp } = await renderScene()
    await pickUp('ball')
    const { x, y } = get('ball')
    await webcam.moveHand({ x, y: y + 2.4 }, 350, { releaseAt: 250 })
    webcam.hands = [{ x, y: 0.6, gap: OPEN }]

    await expect.poll(() => get('ball').y, { timeout: 2000, interval: 10 }).toBeGreaterThan(1.7)
    await expect.poll(() => get('ball').y, { timeout: 3000, interval: 10 }).toBeLessThan(1)
    webcam.hands = [{ x: get('ball').x, y: 0.6, gap: PINCHED }]
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(true)
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeCloseTo(0.6, 1)
  })

  it('lets an object fly on when a fast hand is lost', async () => {
    const { webcam, get, pickUp } = await renderScene()
    await pickUp('ball')
    const { x, y } = get('ball')
    await webcam.moveHand({ x, y: y + 1.4 }, 250)
    const lostAt = get('ball').y
    webcam.hands = []
    await expect.poll(() => get('ball').y, { interval: 10 }).toBeGreaterThan(lostAt + 0.4)
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(false)
  })

  it('keeps hold through a brief tracking dropout', async () => {
    const { webcam, get, pickUp } = await renderScene()
    await pickUp('ball')
    await webcam.moveHand({ x: 1.8, y: 0.4 }, 500)
    const { hands } = webcam
    webcam.hands = []
    await wait(120)
    webcam.hands = hands
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(true)
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeCloseTo(0.4, 1)
  })

  it('holds an object in each hand', async () => {
    const { webcam, get } = await renderScene()
    const box = get('box')
    const ball = get('ball')
    const both = (gap: number) => [
      { x: box.x, y: box.y, gap },
      { x: ball.x, y: ball.y, gap },
    ]
    webcam.hands = both(OPEN)
    await wait(150)
    webcam.hands = both(PINCHED)
    await expect.poll(() => get('box').held && get('ball').held).toBe(true)
  })

  it('keeps hard throws between the walls', async () => {
    const { webcam, get, pickUp } = await renderScene()
    await pickUp('ball')
    const { x, y } = get('ball')
    await webcam.moveHand({ x: x + 1.2, y: y + 2 }, 200, { releaseAt: 130 })
    const end = performance.now() + 2000
    while (performance.now() < end) {
      expect(Math.abs(get('ball').x)).toBeLessThan(3.25)
      await wait(16)
    }
  })

  it('drops what it holds when hand tracking is switched off', async () => {
    const { webcam, get, pickUp, switchHandsOff } = await renderScene()
    await pickUp('ball')
    await webcam.moveHand({ x: 1.8, y: 0.6 }, 500)
    await switchHandsOff()
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeLessThan(ON_FLOOR)
    expect(get('ball').held).toBe(false)
  })

  it('floats released objects when gravity is off', async () => {
    const { webcam, get, pickUp } = await renderScene({ tuning: { ...DEFAULT_TUNING, gravity: 0 } })
    await pickUp('ball')
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(true)
    const { y } = get('ball')
    webcam.hands[0].gap = OPEN
    await wait(1000)
    expect(get('ball').y).toBeCloseTo(y, 1)
  })
})

describe('eating', () => {
  it('eats only when the mouth is open and close enough', async () => {
    const { webcam, all, get } = await renderScene()
    const { x, y } = get('ball')
    webcam.faces = [{ x, y, jawOpen: 0.2 }]
    await wait(500)
    expect(all('ball')).toHaveLength(1)

    webcam.faces = [{ x: 0, y: 0.8, jawOpen: 0.9 }]
    await wait(500)
    expect(all('ball')).toHaveLength(1)

    webcam.faces = [{ x, y, jawOpen: 0.9 }]
    await expect.poll(() => all('ball')).toHaveLength(0)
  })

  it('brings a starting object back, and it can be grabbed again', async () => {
    const { webcam, all, get, pickUp } = await renderScene()
    webcam.faces = [{ ...get('ball'), jawOpen: 0.9 }]
    await expect.poll(() => all('ball')).toHaveLength(0)
    webcam.faces = []
    await expect.poll(() => all('ball'), { timeout: 5000 }).toHaveLength(1)
    await expect.poll(() => get('ball').y, { timeout: 5_000 }).toBeLessThan(ON_FLOOR)
    await expect.poll(() => get('ball').y).toBeGreaterThan(FLOOR_Y)
    await pickUp('ball')
    await pickUp('box')
  })

  it('takes food from the hand holding it', async () => {
    const { webcam, all, pickUp } = await renderScene()
    await pickUp('box')
    webcam.faces = [{ x: 0, y: 0.8, jawOpen: 0.9 }]
    await webcam.moveHand({ x: 0, y: 0.7 }, 700)
    await expect.poll(() => all('box')).toHaveLength(0)
  })
})

describe('two people', () => {
  it('holds an object in each of four hands', async () => {
    const { webcam, get } = await renderScene()
    const models = ['box', 'gem', 'ball', 'ring'] as const
    const reach = models.map((model) => ({ x: get(model).x, y: get(model).y }))
    webcam.hands = reach.map((at) => ({ ...at, gap: OPEN }))
    await wait(150)
    webcam.hands = reach.map((at) => ({ ...at, gap: PINCHED }))
    await expect.poll(() => models.every((model) => get(model).held)).toBe(true)
  })

  it('lets the second person eat too', async () => {
    const { webcam, all, get } = await renderScene()
    const box = get('box')
    const ball = get('ball')
    webcam.faces = [
      { x: box.x, y: box.y, jawOpen: 0.1 },
      { x: ball.x, y: ball.y, jawOpen: 0.9 },
    ]
    await expect.poll(() => all('ball')).toHaveLength(0)
    expect(all('box')).toHaveLength(1)
  })

  it('gives food to the nearest open mouth, even if the faces swap order', async () => {
    const { webcam, all, get } = await renderScene()
    const { x, y } = get('ball')
    const near = { x: x - 0.4, y, jawOpen: 0.9 }
    const far = { x: x + 0.55, y, jawOpen: 0.9 }
    webcam.faces = [far, near]
    await expect.poll(() => all('ball')[0]?.scale, { interval: 5 }).toBeLessThan(0.95)
    webcam.faces = [near, far]
    let last = x
    while (all('ball').length > 0) {
      last = get('ball').x
      await wait(10)
    }
    expect(last).toBeCloseTo(near.x, 1)
  })

  it('passes an object from one person to the other', async () => {
    const { webcam, get, pickUp } = await renderScene()
    await pickUp('ball')
    await webcam.moveHand({ x: 1, y: 0.9 }, 600)
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(true)
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeCloseTo(0.9, 1)
    const giver = { x: 1, y: 0.9 }
    const taker = { x: 0.7, y: 0.3 }
    webcam.hands = [{ ...giver, gap: PINCHED }, { ...taker, gap: OPEN }]
    await wait(150)
    webcam.hands = [{ ...giver, gap: OPEN }, { ...taker, gap: OPEN }]
    await expect.poll(() => get('ball').y, { interval: 5 }).toBeLessThan(0.75)
    webcam.hands = [{ ...giver, gap: OPEN }, { ...taker, gap: PINCHED }]
    await expect.poll(() => get('ball').held, { timeout: 3000 }).toBe(true)
    await expect.poll(() => get('ball').y, { timeout: 3000 }).toBeCloseTo(taker.y, 1)
  })
})

describe('spawning', () => {
  const banana = { label: 'banana', x: 0, y: 0.8 }

  it('ignores a one-off detection', async () => {
    const { webcam, all } = await renderScene()
    webcam.items = [banana]
    await wait(200)
    webcam.items = []
    await wait(1000)
    expect(all('banana')).toHaveLength(0)
  })

  it('adds one copy each time something is shown', async () => {
    const { webcam, all } = await renderScene()
    webcam.items = [banana]
    await wait(2500)
    expect(all('banana')).toHaveLength(1)

    // Losing sight of it briefly doesn't count as showing it again.
    webcam.items = []
    await wait(600)
    webcam.items = [banana]
    await wait(1200)
    expect(all('banana')).toHaveLength(1)

    webcam.items = []
    await wait(2000)
    webcam.items = [banana]
    await expect.poll(() => all('banana'), { timeout: 2500 }).toHaveLength(2)
  })

  it('keeps items shown at the edge of the frame inside the walls', async () => {
    const { webcam, all } = await renderScene()
    webcam.items = [{ label: 'apple', x: -3.4, y: 0.5 }]
    await expect.poll(() => all('apple'), { timeout: 2500 }).toHaveLength(1)
    await wait(1000)
    expect(all('apple')[0].x).toBeGreaterThan(-3.2)
  })

  it('does not bring spawned items back once eaten', async () => {
    const { webcam, all } = await renderScene()
    webcam.items = [banana]
    await expect.poll(() => all('banana'), { timeout: 2500 }).toHaveLength(1)
    webcam.items = []
    await wait(1000)
    webcam.faces = [{ ...all('banana')[0], jawOpen: 0.9 }]
    await expect.poll(() => all('banana')).toHaveLength(0)
    await wait(3500)
    expect(all('banana')).toHaveLength(0)
  })

  it('removes the oldest beyond eight', async () => {
    const { webcam, all, pickUp } = await renderScene()
    webcam.items = [banana]
    await expect.poll(() => all('banana'), { timeout: 2500 }).toHaveLength(1)
    for (let count = 1; count <= 8; count++) {
      webcam.items = []
      await wait(1900)
      webcam.items = [{ label: 'apple', x: 0, y: 1 }]
      await expect.poll(() => all('apple').length, { timeout: 2500 }).toBe(count)
    }
    expect(all('banana')).toHaveLength(0)
    // Touching a removed body crashes the physics, which would break grabbing.
    await pickUp('ball')
  })
})
