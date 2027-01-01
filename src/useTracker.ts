import type { FaceLandmarker, HandLandmarker, ObjectDetector } from '@mediapipe/tasks-vision'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DETECTABLE } from './models'

/** The most people tracked at once. Each one adds work to every webcam frame. */
export const MAX_PEOPLE = 2
export const MAX_FACES = MAX_PEOPLE
export const MAX_HANDS = MAX_PEOPLE * 2

export interface Tracker {
  video: HTMLVideoElement
  face: Pick<FaceLandmarker, 'detectForVideo' | 'setOptions'>
  hands: Pick<HandLandmarker, 'detectForVideo' | 'setOptions'>
  objects: Pick<ObjectDetector, 'detectForVideo'>
  /** Tracks fewer people, up to MAX_PEOPLE, to save work. */
  setPeople: (people: number) => Promise<void>
  stop: () => void
}

type State =
  | { status: 'idle' | 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; tracker: Tracker }

async function openWebcam() {
  if (!navigator.mediaDevices) {
    throw new Error('Webcam access needs HTTPS or localhost.')
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
    audio: false,
  })
  try {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    await video.play()
    return { video, stream }
  } catch (error) {
    // The tracker owns the stream only after playback succeeds.
    stream.getTracks().forEach((track) => track.stop())
    throw error
  }
}

const modelOptions = (file: string) => ({
  baseOptions: {
    modelAssetPath: `${import.meta.env.BASE_URL}mediapipe/${file}`,
    delegate: 'GPU' as const,
  },
  runningMode: 'VIDEO' as const,
})

async function createTracker(prepareScene: () => Promise<unknown>): Promise<Tracker> {
  const cleanups: (() => void)[] = []
  const stop = () => cleanups.forEach((cleanup) => cleanup())
  try {
    // While the user responds to the camera prompt, load the code. Keep a settled
    // result so an import rejection cannot go unhandled while permission is pending.
    const preparation = Promise.all([
      import('@mediapipe/tasks-vision'),
      Promise.resolve().then(prepareScene),
    ]).then(
      ([vision]) => ({ ok: true as const, vision }),
      (error: unknown) => ({ ok: false as const, error }),
    )
    const { video, stream } = await openWebcam()
    cleanups.push(() => stream.getTracks().forEach((track) => track.stop()))

    const prepared = await preparation
    if (!prepared.ok) throw prepared.error
    const { FaceLandmarker, FilesetResolver, HandLandmarker, ObjectDetector } = prepared.vision
    const fileset = await FilesetResolver.forVisionTasks(
      `${import.meta.env.BASE_URL}mediapipe/wasm`,
    )
    const face = await FaceLandmarker.createFromOptions(fileset, {
      ...modelOptions('face_landmarker.task'),
      numFaces: MAX_FACES,
      outputFaceBlendshapes: true,
    })
    cleanups.push(() => face.close())

    const hands = await HandLandmarker.createFromOptions(fileset, {
      ...modelOptions('hand_landmarker.task'),
      numHands: MAX_HANDS,
    })
    cleanups.push(() => hands.close())

    const objects = await ObjectDetector.createFromOptions(fileset, {
      ...modelOptions('efficientdet_lite0.tflite'),
      categoryAllowlist: Object.keys(DETECTABLE),
      scoreThreshold: 0.4,
    })
    cleanups.push(() => objects.close())

    const setPeople = async (people: number) => {
      await face.setOptions({ numFaces: people })
      await hands.setOptions({ numHands: people * 2 })
    }

    return { video, face, hands, objects, setPeople, stop }
  } catch (error) {
    stop()
    throw error
  }
}

export function useTracker(prepareScene: () => Promise<unknown>) {
  const [state, setState] = useState<State>({ status: 'idle' })
  const mounted = useRef(false)
  const active = useRef<Tracker | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      active.current?.stop()
      active.current = null
    }
  }, [])

  const start = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const tracker = await createTracker(prepareScene)
      if (!mounted.current) {
        tracker.stop()
        return
      }
      active.current = tracker
      setState({ status: 'ready', tracker })
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }, [prepareScene])

  const stop = useCallback(() => {
    // Unmount the scene before closing the landmarkers it reads from.
    const tracker = active.current
    active.current = null
    setState({ status: 'idle' })
    setTimeout(() => tracker?.stop())
  }, [])

  return { state, start, stop }
}
