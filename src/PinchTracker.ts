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
/** Velocity is averaged over this window to smooth out tracking jitter. */
const VELOCITY_WINDOW_MS = 100

export interface Pinch {
  /** Midpoint between the thumb and index fingertips, in world space. */
  x: number
  y: number
  /** Velocity in world units per second. */
  vx: number
  vy: number
  active: boolean
  /** When the current pinch closed. */
  activeSince: number
  lastSeen: number
  /** Recent positions, oldest first. */
  trail: { x: number; y: number; time: number }[]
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

function move(hand: Pinch, { x, y, ratio }: Observation, now: number) {
  hand.x = x
  hand.y = y
  hand.lastSeen = now

  hand.trail.push({ x, y, time: now })
  // Always keep the previous position, even if a dropout made it old.
  while (hand.trail.length > 2 && now - hand.trail[0].time > VELOCITY_WINDOW_MS) hand.trail.shift()
  const oldest = hand.trail[0]
  const seconds = Math.max(now - oldest.time, 1) / 1000
  hand.vx = (x - oldest.x) / seconds
  hand.vy = (y - oldest.y) / seconds

  const active = ratio < (hand.active ? PINCH_END : PINCH_START)
  if (active && !hand.active) hand.activeSince = now
  hand.active = active
}

/**
 * Turns per-frame hand landmarks into pinches that keep their identity.
 * The detector can reorder hands between frames, so each one is matched to the
 * nearest hand from the previous frame.
 */
export class PinchTracker {
  hands: Pinch[] = []
  lastUpdate = 0

  clear() {
    this.hands = []
  }

  update(positions: Float32Array, handCount: number, now: number) {
    this.lastUpdate = now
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
      move(hand, seen, now)
    }

    this.hands = this.hands.filter((hand) => now - hand.lastSeen < LOST_AFTER_MS)
    for (const seen of observations) {
      if (matchedObservations.has(seen)) continue
      this.hands.push({
        x: seen.x,
        y: seen.y,
        vx: 0,
        vy: 0,
        active: seen.ratio < PINCH_START,
        activeSince: now,
        lastSeen: now,
        trail: [{ x: seen.x, y: seen.y, time: now }],
      })
    }
  }
}
