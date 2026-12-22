import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

/** World-space height of the full video frame. */
export const FRAME_HEIGHT = 4

export interface DisplayOptions {
  showPoints: boolean
  showWireframe: boolean
}

interface Props extends DisplayOptions {
  video: HTMLVideoElement
  /** Returns one landmark list per detected object. */
  detect: (video: HTMLVideoElement, timestamp: number) => NormalizedLandmark[][]
  /** Called after each detection with world-space positions, including when nothing is found. */
  onDetect?: (positions: Float32Array, objectCount: number) => void
  landmarkCount: number
  maxObjects: number
  /** Landmark pairs joined by lines. Must be a stable reference. */
  connections: { start: number; end: number }[]
  pointColor: string
  pointSize: number
  lineColor: string
  lineOpacity: number
}

/**
 * Landmarks are normalised to the video frame: origin top-left, y down, and z
 * (negative towards the camera) on roughly the same scale as x. Three.js wants
 * a centred origin, y up and +z towards the viewer. x is flipped to act as a mirror.
 */
function writePositions(
  landmarks: NormalizedLandmark[],
  aspect: number,
  out: Float32Array,
  offset: number,
) {
  const width = FRAME_HEIGHT * aspect
  landmarks.forEach(({ x, y, z }, i) => {
    const o = (offset + i) * 3
    out[o] = (0.5 - x) * width
    out[o + 1] = (0.5 - y) * FRAME_HEIGHT
    out[o + 2] = -z * width
  })
}

/** Runs a detector on each new webcam frame and draws the result as points and lines. */
export function Landmarks({
  video,
  detect,
  onDetect,
  landmarkCount,
  maxObjects,
  connections,
  pointColor,
  pointSize,
  lineColor,
  lineOpacity,
  showPoints,
  showWireframe,
}: Props) {
  const lastVideoTime = useRef(-1)

  // Both geometries share one position buffer with room for every object.
  // The draw range then limits rendering to the objects actually detected.
  const { positions, points, lines } = useMemo(() => {
    const positions = new THREE.BufferAttribute(
      new Float32Array(landmarkCount * maxObjects * 3),
      3,
    )
    positions.setUsage(THREE.DynamicDrawUsage)
    const points = new THREE.BufferGeometry().setAttribute('position', positions)
    const lines = new THREE.BufferGeometry().setAttribute('position', positions)
    lines.setIndex(
      Array.from({ length: maxObjects }, (_, object) =>
        connections.flatMap(({ start, end }) => [
          object * landmarkCount + start,
          object * landmarkCount + end,
        ]),
      ).flat(),
    )
    points.setDrawRange(0, 0)
    lines.setDrawRange(0, 0)
    return { positions, points, lines }
  }, [landmarkCount, maxObjects, connections])

  useEffect(
    () => () => {
      points.dispose()
      lines.dispose()
    },
    [points, lines],
  )

  useFrame(() => {
    // The display usually refreshes faster than the webcam; skip repeated frames.
    if (video.readyState < 2 || video.currentTime === lastVideoTime.current) return
    lastVideoTime.current = video.currentTime

    const objects = detect(video, performance.now())
    points.setDrawRange(0, objects.length * landmarkCount)
    lines.setDrawRange(0, objects.length * connections.length * 2)

    const aspect = video.videoWidth / video.videoHeight
    objects.forEach((landmarks, i) =>
      writePositions(landmarks, aspect, positions.array as Float32Array, i * landmarkCount),
    )
    if (objects.length > 0) positions.needsUpdate = true
    onDetect?.(positions.array as Float32Array, objects.length)
  })

  // Culling is off because the bounding spheres are never recomputed.
  return (
    <>
      <points geometry={points} visible={showPoints} frustumCulled={false}>
        <pointsMaterial color={pointColor} size={pointSize} sizeAttenuation />
      </points>
      <lineSegments geometry={lines} visible={showWireframe} frustumCulled={false}>
        <lineBasicMaterial color={lineColor} transparent opacity={lineOpacity} />
      </lineSegments>
    </>
  )
}
