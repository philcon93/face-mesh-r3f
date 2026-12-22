import { expect, it } from 'vitest'
import { Mouth } from './Mouth'

const positions = new Float32Array(478 * 3)
positions.set([0.4, 1, 0], 13 * 3)
positions.set([0.6, 0.8, 0], 14 * 3)

it('sits between the lips', () => {
  const mouth = new Mouth()
  mouth.update(positions, 0)
  expect(mouth.x).toBeCloseTo(0.5)
  expect(mouth.y).toBeCloseTo(0.9)
})

it('opens at scores seen in real photos', () => {
  const mouth = new Mouth()
  // Closed mouths scored up to 0.26, and open ones 0.57 and above.
  mouth.update(positions, 0.26)
  expect(mouth.open).toBe(false)
  mouth.update(positions, 0.57)
  expect(mouth.open).toBe(true)
})

it('closes when the face is lost', () => {
  const mouth = new Mouth()
  mouth.update(positions, 1)
  mouth.lose()
  expect(mouth.open).toBe(false)
})
