import { useFrame } from '@react-three/fiber'
import { type ReactNode, useRef } from 'react'
import * as THREE from 'three'
import type { Pinch, PinchTracker } from './PinchTracker'

/** How close a pinch must be to an object's centre to grab it. */
const GRAB_RADIUS = 0.6
/** Slightly behind the hands, so fingers stay visible in front of the objects. */
const DEPTH = -0.35
/** Higher follows the hand more tightly; lower hides more tracking jitter. */
const FOLLOW_SPEED = 18

const OBJECTS: { position: [number, number]; color: string; geometry: ReactNode }[] = [
  { position: [-2.3, 0.9], color: '#ff5d8f', geometry: <boxGeometry args={[0.55, 0.55, 0.55]} /> },
  { position: [-2.3, -0.6], color: '#9b5de5', geometry: <icosahedronGeometry args={[0.4]} /> },
  { position: [2.3, 0.9], color: '#00bbf9', geometry: <sphereGeometry args={[0.35, 32, 32]} /> },
  { position: [2.3, -0.4], color: '#fee440', geometry: <torusGeometry args={[0.3, 0.12, 16, 40]} /> },
]

interface Grab {
  mesh: THREE.Mesh
  offsetX: number
  offsetY: number
}

export function GrabbableObjects({ pinches }: { pinches: PinchTracker }) {
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  // An entry lasts as long as the pinch. It is null if the pinch started on
  // empty space, so sweeping a closed pinch across an object doesn't grab it.
  const grabs = useRef(new Map<Pinch, Grab | null>())

  useFrame((_, delta) => {
    const all = meshes.current.filter((mesh) => mesh !== null)
    const held = new Set<THREE.Mesh>()
    for (const [pinch, grab] of grabs.current) {
      if (!pinch.active || !pinches.hands.includes(pinch)) grabs.current.delete(pinch)
      else if (grab) held.add(grab.mesh)
    }

    const hovered = new Set<THREE.Mesh>()
    for (const pinch of pinches.hands) {
      let grab = grabs.current.get(pinch)
      if (grab === undefined) {
        const nearest = nearestInReach(pinch, all.filter((mesh) => !held.has(mesh)))
        if (!pinch.active) {
          if (nearest) hovered.add(nearest)
          continue
        }
        grab = nearest && {
          mesh: nearest,
          offsetX: nearest.position.x - pinch.x,
          offsetY: nearest.position.y - pinch.y,
        }
        grabs.current.set(pinch, grab)
        if (grab) held.add(grab.mesh)
      }
      if (grab) {
        const { position } = grab.mesh
        position.x = THREE.MathUtils.damp(position.x, pinch.x + grab.offsetX, FOLLOW_SPEED, delta)
        position.y = THREE.MathUtils.damp(position.y, pinch.y + grab.offsetY, FOLLOW_SPEED, delta)
      }
    }

    for (const mesh of all) {
      const isHeld = held.has(mesh)
      const scale = THREE.MathUtils.damp(mesh.scale.x, isHeld ? 1.2 : 1, 12, delta)
      mesh.scale.setScalar(scale)
      const material = mesh.material as THREE.MeshStandardMaterial
      material.emissiveIntensity = isHeld ? 0.6 : hovered.has(mesh) ? 0.3 : 0
      if (!isHeld) mesh.rotation.y += delta * 0.4
    }
  })

  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 5, 4]} intensity={2} />
      {OBJECTS.map(({ position, color, geometry }, i) => (
        <mesh
          key={color}
          ref={(mesh) => {
            meshes.current[i] = mesh
          }}
          position={[...position, DEPTH]}
        >
          {geometry}
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0} />
        </mesh>
      ))}
    </>
  )
}

function nearestInReach(pinch: Pinch, meshes: THREE.Mesh[]) {
  let nearest: THREE.Mesh | null = null
  let nearestDistance = GRAB_RADIUS
  for (const mesh of meshes) {
    const distance = Math.hypot(mesh.position.x - pinch.x, mesh.position.y - pinch.y)
    if (distance < nearestDistance) {
      nearest = mesh
      nearestDistance = distance
    }
  }
  return nearest
}
