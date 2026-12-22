import { HandLandmarker } from '@mediapipe/tasks-vision'
import { type DisplayOptions, Landmarks } from './Landmarks'
import { MAX_HANDS, type Tracker } from './useTracker'

/**
 * Hand depth is relative to the wrist, not the camera, so hands bend in 3D but
 * always sit on the same plane as the face.
 */
export function HandMesh({ tracker, ...display }: { tracker: Tracker } & DisplayOptions) {
  return (
    <Landmarks
      video={tracker.video}
      detect={(video, time) => tracker.hands.detectForVideo(video, time).landmarks}
      landmarkCount={21}
      maxObjects={MAX_HANDS}
      connections={HandLandmarker.HAND_CONNECTIONS}
      pointColor="#ffd166"
      pointSize={0.07}
      lineColor="#ff8a5b"
      lineOpacity={0.9}
      {...display}
    />
  )
}
