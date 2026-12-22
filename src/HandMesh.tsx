import { HandLandmarker } from '@mediapipe/tasks-vision'
import { useEffect } from 'react'
import { type DisplayOptions, Landmarks } from './Landmarks'
import { HAND_LANDMARKS, type PinchTracker } from './PinchTracker'
import { MAX_HANDS, type Tracker } from './useTracker'

interface Props extends DisplayOptions {
  tracker: Tracker
  pinches: PinchTracker
}

/**
 * Hand depth is relative to the wrist, not the camera, so hands bend in 3D but
 * always sit on the same plane as the face. Objects are dragged on that plane too.
 */
export function HandMesh({ tracker, pinches, ...display }: Props) {
  // Let go of everything when hand tracking is switched off.
  useEffect(() => () => pinches.clear(), [pinches])

  return (
    <Landmarks
      video={tracker.video}
      detect={(video, time) => tracker.hands.detectForVideo(video, time).landmarks}
      onDetect={(positions, count) => pinches.update(positions, count, performance.now())}
      landmarkCount={HAND_LANDMARKS}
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
