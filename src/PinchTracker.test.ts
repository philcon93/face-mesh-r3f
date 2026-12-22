import { beforeEach, describe, expect, it } from 'vitest'
import { HAND_LANDMARKS, PinchTracker } from './PinchTracker'

const OPEN = 1
const PINCHED = 0.06

/** World-space landmarks for hands with a palm one unit long. */
function hands(...list: { x: number; y: number; gap: number }[]) {
  const positions = new Float32Array(list.length * HAND_LANDMARKS * 3)
  list.forEach(({ x, y, gap }, hand) => {
    const set = (landmark: number, px: number, py: number) =>
      positions.set([px, py, 0], (hand * HAND_LANDMARKS + landmark) * 3)
    set(0, x, y - 1.2)
    set(9, x, y - 0.2)
    set(4, x - gap / 2, y)
    set(8, x + gap / 2, y)
  })
  return [positions, list.length] as const
}

describe('PinchTracker', () => {
  let tracker: PinchTracker
  beforeEach(() => {
    tracker = new PinchTracker()
  })

  it('tells a pinch from an open hand', () => {
    tracker.update(...hands({ x: 1, y: 0.5, gap: OPEN }), 0)
    expect(tracker.hands[0]).toMatchObject({ x: 1, y: 0.5, active: false })
    tracker.update(...hands({ x: 1, y: 0.5, gap: PINCHED }), 33)
    expect(tracker.hands[0]).toMatchObject({ active: true, activeSince: 33 })
  })

  it('holds a slightly loose pinch, but does not start one', () => {
    const loose = hands({ x: 0, y: 0, gap: 0.3 })
    tracker.update(...loose, 0)
    expect(tracker.hands[0].active).toBe(false)
    tracker.update(...hands({ x: 0, y: 0, gap: PINCHED }), 33)
    tracker.update(...loose, 66)
    expect(tracker.hands[0].active).toBe(true)
  })

  it('releases for a relaxed hand', () => {
    // Relaxed open hands in real photos measured as low as 0.39.
    tracker.update(...hands({ x: 0, y: 0, gap: PINCHED }), 0)
    tracker.update(...hands({ x: 0, y: 0, gap: 0.39 }), 33)
    expect(tracker.hands[0].active).toBe(false)
  })

  it('follows each hand when the detector swaps their order', () => {
    tracker.update(...hands({ x: -1, y: 0, gap: PINCHED }, { x: 1, y: 0, gap: OPEN }), 0)
    const [left, right] = tracker.hands
    tracker.update(...hands({ x: 0.9, y: 0, gap: OPEN }, { x: -0.9, y: 0, gap: PINCHED }), 33)
    expect(tracker.hands).toEqual([left, right])
    expect(left.x).toBeCloseTo(-0.9)
    expect(left.active).toBe(true)
    expect(right.active).toBe(false)
  })

  it('treats a sudden jump as a different hand', () => {
    tracker.update(...hands({ x: -2, y: 0, gap: PINCHED }), 0)
    const [before] = tracker.hands
    tracker.update(...hands({ x: 2, y: 0, gap: PINCHED }), 33)
    expect(tracker.hands.at(-1)).not.toBe(before)
  })

  it('keeps a hand through a short dropout, then forgets it', () => {
    tracker.update(...hands({ x: 0, y: 0, gap: PINCHED }), 0)
    const [hand] = tracker.hands
    tracker.update(...hands(), 120)
    expect(tracker.hands).toEqual([hand])
    tracker.update(...hands(), 300)
    expect(tracker.hands).toEqual([])
  })

  it('measures velocity over recent movement', () => {
    for (let time = 0; time <= 300; time += 30) {
      tracker.update(...hands({ x: time / 500, y: -time / 1000, gap: PINCHED }), time)
    }
    expect(tracker.hands[0].vx).toBeCloseTo(2)
    expect(tracker.hands[0].vy).toBeCloseTo(-1)
  })
})
