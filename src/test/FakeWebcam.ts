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

/** Video element whose clock advances like a 30 fps webcam. */
function fakeVideo(): HTMLVideoElement {
  const video = document.createElement('video')
  Object.defineProperties(video, {
    readyState: { configurable: true, get: () => 4 },
    videoWidth: { configurable: true, get: () => 1280 },
    videoHeight: { configurable: true, get: () => 720 },
    currentTime: {
      configurable: true,
      get: () => Math.floor(performance.now() / 33) / 30,
    },
  })
  return video
}

/**
 * Stands in for the webcam and MediaPipe models. Tests set what the camera
 * "sees" in world coordinates, and the app reads it through a normal Tracker.
 */
export class FakeWebcam {
  hands: FakeHand[] = []
  faces: { x: number; y: number; jawOpen: number }[] = []
  items: { label: string; x: number; y: number }[] = []

  readonly tracker: Tracker = {
    video: fakeVideo(),
    hands: {
      detectForVideo: () => ({
        landmarks: this.hands.map(handLandmarks),
        worldLandmarks: [],
        handednesses: [],
        handedness: [],
      }),
      setOptions: async () => {},
    },
    face: {
      detectForVideo: () => ({
        faceLandmarks: this.faces.map(({ x, y }) =>
          Array.from({ length: 478 }, () => landmark(x, y)),
        ),
        faceBlendshapes: this.faces.map(({ jawOpen }) => ({
          categories: [
            {
              score: jawOpen,
              index: 0,
              categoryName: 'jawOpen',
              displayName: 'jawOpen',
            },
          ],
          headIndex: 0,
          headName: '',
        })),
        facialTransformationMatrixes: [],
      }),
      setOptions: async () => {},
    },
    objects: {
      detectForVideo: () => ({
        detections: this.items.map(({ label, x, y }) => ({
          categories: [
            { score: 0.8, index: 0, categoryName: label, displayName: label },
          ],
          boundingBox: {
            originX: (0.5 - x / FRAME_WIDTH) * 1280 - 50,
            originY: (0.5 - y / 4) * 720 - 50,
            width: 100,
            height: 100,
            angle: 0,
          },
          keypoints: [],
        })),
      }),
    },
    setPeople: async () => {},
    stop: () => {},
  }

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
