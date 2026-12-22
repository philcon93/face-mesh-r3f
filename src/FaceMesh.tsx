import { FaceLandmarker } from '@mediapipe/tasks-vision'
import { useEffect, useRef } from 'react'
import { type DisplayOptions, Landmarks } from './Landmarks'
import type { Mouth } from './Mouth'
import { MAX_FACES, type Tracker } from './useTracker'

interface Props extends DisplayOptions {
  tracker: Tracker
  mouth: Mouth
}

export function FaceMesh({ tracker, mouth, ...display }: Props) {
  const jawOpen = useRef(0)

  useEffect(() => () => mouth.lose(), [mouth])

  return (
    <Landmarks
      video={tracker.video}
      detect={(video, time) => {
        const { faceLandmarks, faceBlendshapes } = tracker.face.detectForVideo(video, time)
        jawOpen.current =
          faceBlendshapes[0]?.categories.find((c) => c.categoryName === 'jawOpen')?.score ?? 0
        return faceLandmarks
      }}
      onDetect={(positions, count) => {
        if (count > 0) mouth.update(positions, jawOpen.current)
        else mouth.lose()
      }}
      landmarkCount={478}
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
