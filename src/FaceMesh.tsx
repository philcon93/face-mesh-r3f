import { FaceLandmarker } from '@mediapipe/tasks-vision'
import { useEffect, useRef } from 'react'
import { type DisplayOptions, Landmarks } from './Landmarks'
import { FACE_LANDMARKS, type Mouths } from './Mouths'
import { MAX_FACES, type Tracker } from './useTracker'

interface Props extends DisplayOptions {
  tracker: Tracker
  mouths: Mouths
}

export function FaceMesh({ tracker, mouths, ...display }: Props) {
  const jawOpen = useRef<number[]>([])

  useEffect(() => () => mouths.clear(), [mouths])

  return (
    <Landmarks
      video={tracker.video}
      detect={(video, time) => {
        const { faceLandmarks, faceBlendshapes } = tracker.face.detectForVideo(video, time)
        jawOpen.current = faceLandmarks.map(
          (_, face) =>
            faceBlendshapes[face]?.categories.find((c) => c.categoryName === 'jawOpen')?.score ?? 0,
        )
        return faceLandmarks
      }}
      onDetect={(positions) => mouths.update(positions, jawOpen.current)}
      landmarkCount={FACE_LANDMARKS}
      maxObjects={MAX_FACES}
      connections={FaceLandmarker.FACE_LANDMARKS_TESSELATION}
      pointColor="#7df9e0"
      pointSize={0.03}
      lineColor="#5b8cff"
      lineOpacity={0.35}
      {...display}
    />
  )
}
