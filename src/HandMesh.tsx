import { HandLandmarker } from '@mediapipe/tasks-vision'
import { Suspense, useState } from 'react'
import { GrabbableObjects } from './GrabbableObjects'
import { type DisplayOptions, Landmarks } from './Landmarks'
import { HAND_LANDMARKS, PinchTracker } from './PinchTracker'
import { MAX_HANDS, type Tracker } from './useTracker'

interface Props extends DisplayOptions {
  tracker: Tracker
  showObjects: boolean
}

/**
 * Hand depth is relative to the wrist, not the camera, so hands bend in 3D but
 * always sit on the same plane as the face. Objects are dragged on that plane too.
 */
export function HandMesh({ tracker, showObjects, ...display }: Props) {
  const [pinches] = useState(() => new PinchTracker())

  return (
    <>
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
      {/* Suspends while the physics engine loads, without hiding the rest of the scene. */}
      <Suspense fallback={null}>
        {showObjects && <GrabbableObjects pinches={pinches} />}
      </Suspense>
    </>
  )
}
