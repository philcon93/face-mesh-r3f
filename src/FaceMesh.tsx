import { FaceLandmarker } from '@mediapipe/tasks-vision'
import { type DisplayOptions, Landmarks } from './Landmarks'
import { MAX_FACES, type Tracker } from './useTracker'

export function FaceMesh({ tracker, ...display }: { tracker: Tracker } & DisplayOptions) {
  return (
    <Landmarks
      video={tracker.video}
      detect={(video, time) => tracker.face.detectForVideo(video, time).faceLandmarks}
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
