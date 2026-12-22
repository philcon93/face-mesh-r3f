import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  ObjectDetector,
} from '@mediapipe/tasks-vision'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DETECTABLE } from './models'

export const MAX_FACES = 1
export const MAX_HANDS = 2

export interface Tracker {
  video: HTMLVideoElement
  face: FaceLandmarker
  hands: HandLandmarker
  objects: ObjectDetector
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
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = stream
  await video.play()
  return { video, stream }
}

const modelOptions = (file: string) => ({
  baseOptions: {
    modelAssetPath: `${import.meta.env.BASE_URL}mediapipe/${file}`,
    delegate: 'GPU' as const,
  },
  runningMode: 'VIDEO' as const,
})

async function createTracker(): Promise<Tracker> {
  const cleanups: (() => void)[] = []
  const stop = () => cleanups.forEach((cleanup) => cleanup())
  try {
    const { video, stream } = await openWebcam()
    cleanups.push(() => stream.getTracks().forEach((track) => track.stop()))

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

    return { video, face, hands, objects, stop }
  } catch (error) {
    stop()
    throw error
  }
}

export function useTracker() {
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
      const tracker = await createTracker()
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
  }, [])

  const stop = useCallback(() => {
    // Unmount the scene before closing the landmarkers it reads from.
    const tracker = active.current
    active.current = null
    setState({ status: 'idle' })
    setTimeout(() => tracker?.stop())
  }, [])

  return { state, start, stop }
}
