import type { Tracker } from '../useTracker'

export interface FakeHand {
  /** Position of the fingertips in world space. */
  x: number
  y: number
  /** Thumb-to-index distance over palm length. Defaults to an open hand. */
  gap?: number
}

export const PINCHED = 0.06
export const OPEN = 1

const FRAME_WIDTH = (4 * 16) / 9
const PALM = 0.8

/** Converts world space back to the mirrored, normalised coordinates MediaPipe returns. */
const landmark = (x: number, y: number) => ({
  x: 0.5 - x / FRAME_WIDTH,
  y: 0.5 - y / 4,
  z: 0,
  visibility: 1,
})

function handLandmarks({ x, y, gap = OPEN }: FakeHand) {
  const points = Array.from({ length: 21 }, () => landmark(x, y - 0.6))
  points[0] = landmark(x, y - 0.2 - PALM)
  points[9] = landmark(x, y - 0.2)
  points[4] = landmark(x - (gap * PALM) / 2, y)
  points[8] = landmark(x + (gap * PALM) / 2, y)
  return points
}

/**
 * Stands in for the webcam and MediaPipe models. Tests set what the camera
 * "sees" in world coordinates, and the app reads it through a normal Tracker.
 */
export class FakeWebcam {
  hands: FakeHand[] = []
  face: { x: number; y: number; jawOpen: number } | null = null
  items: { label: string; x: number; y: number }[] = []

  readonly tracker = {
    video: {
      readyState: 4,
      videoWidth: 1280,
      videoHeight: 720,
      srcObject: null,
      // A new frame 30 times a second, like a real webcam.
      get currentTime() {
        return Math.floor(performance.now() / 33) / 30
      },
    },
    hands: { detectForVideo: () => ({ landmarks: this.hands.map(handLandmarks) }) },
    face: {
      detectForVideo: () => {
        const { face } = this
        if (!face) return { faceLandmarks: [], faceBlendshapes: [] }
        return {
          faceLandmarks: [Array.from({ length: 478 }, () => landmark(face.x, face.y))],
          faceBlendshapes: [{ categories: [{ categoryName: 'jawOpen', score: face.jawOpen }] }],
        }
      },
    },
    objects: {
      detectForVideo: () => ({
        detections: this.items.map(({ label, x, y }) => ({
          categories: [{ categoryName: label, score: 0.8 }],
          boundingBox: {
            originX: (0.5 - x / FRAME_WIDTH) * 1280 - 50,
            originY: (0.5 - y / 4) * 720 - 50,
            width: 100,
            height: 100,
          },
        })),
      }),
    },
    stop: () => {},
  } as unknown as Tracker

  /**
   * Moves the first hand smoothly, since the tracker treats a big jump as a
   * different hand. `releaseAt` opens it mid-movement, as in a real throw.
   */
  async moveHand(
    to: { x: number; y: number },
    duration: number,
    { releaseAt = Infinity }: { releaseAt?: number } = {},
  ) {
    const [{ x, y, gap }] = this.hands
    const start = performance.now()
    let progress = 0
    while (progress < 1) {
      const elapsed = performance.now() - start
      progress = Math.min(elapsed / duration, 1)
      this.hands = [
        { x: x + (to.x - x) * progress, y: y + (to.y - y) * progress, gap: elapsed >= releaseAt ? OPEN : gap },
        ...this.hands.slice(1),
      ]
      await new Promise(requestAnimationFrame)
    }
  }
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
