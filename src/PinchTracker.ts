export const HAND_LANDMARKS = 21

const WRIST = 0
const THUMB_TIP = 4
const INDEX_TIP = 8
const MIDDLE_KNUCKLE = 9

// Thumb-to-index distance as a fraction of palm length, so it works at any
// distance from the camera. The gap between the two stops the pinch flickering.
const PINCH_START = 0.25
const PINCH_END = 0.36

/** How far a hand can plausibly move between detections, in world units. */
const MAX_JUMP = 1.5
/** Keep a hand alive through brief detection dropouts. */
const LOST_AFTER_MS = 250

export interface Pinch {
  /** Midpoint between the thumb and index fingertips, in world space. */
  x: number
  y: number
  active: boolean
  lastSeen: number
}

type Observation = Pick<Pinch, 'x' | 'y'> & { ratio: number }

function observe(positions: Float32Array, hand: number): Observation {
  const at = (landmark: number) => (hand * HAND_LANDMARKS + landmark) * 3
  const distance = (a: number, b: number) =>
    Math.hypot(
      positions[at(a)] - positions[at(b)],
      positions[at(a) + 1] - positions[at(b) + 1],
      positions[at(a) + 2] - positions[at(b) + 2],
    )
  return {
    x: (positions[at(THUMB_TIP)] + positions[at(INDEX_TIP)]) / 2,
    y: (positions[at(THUMB_TIP) + 1] + positions[at(INDEX_TIP) + 1]) / 2,
    ratio: distance(THUMB_TIP, INDEX_TIP) / distance(WRIST, MIDDLE_KNUCKLE),
  }
}

/**
 * Turns per-frame hand landmarks into pinches that keep their identity.
 * The detector can reorder hands between frames, so each one is matched to the
 * nearest hand from the previous frame.
 */
export class PinchTracker {
  hands: Pinch[] = []

  update(positions: Float32Array, handCount: number, now: number) {
    const observations = Array.from({ length: handCount }, (_, i) => observe(positions, i))

    const pairs = this.hands
      .flatMap((hand) =>
        observations.map((seen) => ({
          hand,
          seen,
          distance: Math.hypot(hand.x - seen.x, hand.y - seen.y),
        })),
      )
      .filter(({ distance }) => distance < MAX_JUMP)
      .sort((a, b) => a.distance - b.distance)

    const matchedHands = new Set<Pinch>()
    const matchedObservations = new Set<Observation>()
    for (const { hand, seen } of pairs) {
      if (matchedHands.has(hand) || matchedObservations.has(seen)) continue
      matchedHands.add(hand)
      matchedObservations.add(seen)
      hand.x = seen.x
      hand.y = seen.y
      hand.active = seen.ratio < (hand.active ? PINCH_END : PINCH_START)
      hand.lastSeen = now
    }

    this.hands = this.hands.filter((hand) => now - hand.lastSeen < LOST_AFTER_MS)
    for (const seen of observations) {
      if (matchedObservations.has(seen)) continue
      this.hands.push({ x: seen.x, y: seen.y, active: seen.ratio < PINCH_START, lastSeen: now })
    }
  }
}
