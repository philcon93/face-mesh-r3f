import { expect, it } from 'vitest'
import { FACE_LANDMARKS, Mouths } from './Mouths'

/** Landmarks for faces whose lips are 0.2 apart, centred on each point. */
function faces(...centers: [x: number, y: number][]) {
  const positions = new Float32Array(centers.length * FACE_LANDMARKS * 3)
  centers.forEach(([x, y], face) => {
    positions.set([x, y + 0.1, 0], (face * FACE_LANDMARKS + 13) * 3)
    positions.set([x, y - 0.1, 0], (face * FACE_LANDMARKS + 14) * 3)
  })
  return positions
}

it('finds each mouth between its lips', () => {
  const mouths = new Mouths()
  mouths.update(faces([-1, 0.5], [1, 0.9]), [0, 1])
  expect(mouths.all).toHaveLength(2)
  expect(mouths.all[0].x).toBeCloseTo(-1)
  expect(mouths.all[1].y).toBeCloseTo(0.9)
  expect(mouths.all.map(({ open }) => open)).toEqual([false, true])
})

it('opens at scores seen in real photos', () => {
  const mouths = new Mouths()
  // Closed mouths scored up to 0.26, and open ones 0.57 and above.
  mouths.update(faces([0, 0], [1, 0]), [0.26, 0.57])
  expect(mouths.all.map(({ open }) => open)).toEqual([false, true])
})

it('picks the nearest mouth in range, skipping closed ones if asked', () => {
  const mouths = new Mouths()
  mouths.update(faces([-0.2, 0], [0.4, 0]), [0, 1])
  const [closed, open] = mouths.all
  expect(mouths.nearest({ x: 0, y: 0 }, 0.6)).toBe(closed)
  expect(mouths.nearest({ x: 0, y: 0 }, 0.6, { openOnly: true })).toBe(open)
  expect(mouths.nearest({ x: 0, y: 2 }, 0.6)).toBeNull()
})
