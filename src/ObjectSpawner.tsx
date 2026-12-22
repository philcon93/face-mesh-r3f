import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { FRAME_HEIGHT } from './Landmarks'
import { DETECTABLE, type ModelName } from './models'
import type { Tracker } from './useTracker'

/** Things you hold up don't move fast, so a few checks a second is plenty. */
const DETECT_INTERVAL_MS = 250
/** Detections in a row needed before spawning, to ignore one-off mistakes. */
const CONFIRMATIONS = 3
/** How long something must be out of sight before showing it spawns another. */
const REARM_AFTER_MS = 1500

interface Sighting {
  count: number
  lastSeen: number
}

interface Props {
  tracker: Tracker
  onSpawn: (model: ModelName, x: number, y: number) => void
}

/** Watches the webcam for real objects and reports each one once when it appears. */
export function ObjectSpawner({ tracker, onSpawn }: Props) {
  const nextCheck = useRef(0)
  const sightings = useRef(new Map<string, Sighting>())

  useFrame(() => {
    const { video, objects } = tracker
    const now = performance.now()
    if (now < nextCheck.current || video.readyState < 2) return
    nextCheck.current = now + DETECT_INTERVAL_MS

    const seen = new Set<string>()
    for (const { categories, boundingBox } of objects.detectForVideo(video, now).detections) {
      const label = categories[0]?.categoryName
      const model = label && DETECTABLE[label]
      if (!model || !boundingBox || seen.has(label)) continue
      seen.add(label)

      const sighting = sightings.current.get(label) ?? { count: 0, lastSeen: now }
      sighting.count++
      sighting.lastSeen = now
      sightings.current.set(label, sighting)
      if (sighting.count !== CONFIRMATIONS) continue

      // The box is in video pixels. Mirror and centre it to match the landmarks.
      const scale = FRAME_HEIGHT / video.videoHeight
      const centerX = boundingBox.originX + boundingBox.width / 2
      const centerY = boundingBox.originY + boundingBox.height / 2
      onSpawn(
        model,
        (video.videoWidth / 2 - centerX) * scale,
        (video.videoHeight / 2 - centerY) * scale,
      )
    }

    for (const [label, sighting] of sightings.current) {
      const unconfirmed = sighting.count < CONFIRMATIONS && !seen.has(label)
      if (unconfirmed || now - sighting.lastSeen > REARM_AFTER_MS) sightings.current.delete(label)
    }
  })

  return null
}
