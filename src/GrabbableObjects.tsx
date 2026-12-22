import {
  CuboidCollider,
  Physics,
  type RapierRigidBody,
  RigidBody,
  type RigidBodyAutoCollider,
  useBeforePhysicsStep,
} from '@react-three/rapier'
import { type ReactNode, useRef } from 'react'
import type * as THREE from 'three'
import type { Pinch, PinchTracker } from './PinchTracker'

export const FLOOR_Y = -1.4

/** How close a pinch must be to an object's centre to grab it. */
const GRAB_RADIUS = 0.6
/** Extra reach per unit of object speed, so moving objects can be caught. */
const CATCH_REACH = 0.06
const MAX_REACH = 1.1
/** A pinch can still catch this long after closing. After that it is just a closed hand. */
const CATCH_WINDOW_MS = 300

/** Slightly behind the hands, so fingers stay visible in front of the objects. */
const DEPTH = -0.35
/** Higher follows the hand more tightly; lower hides more tracking jitter. */
const FOLLOW_SPEED = 18
const MAX_FOLLOW_SPEED = 25
/** Fast enough to throw above the view, slow enough to come back down promptly. */
const MAX_THROW_SPEED = 9

interface ObjectConfig {
  position: [number, number]
  color: string
  collider: RigidBodyAutoCollider
  geometry: ReactNode
}

const OBJECTS: ObjectConfig[] = [
  {
    position: [-2.3, 0.9],
    color: '#ff5d8f',
    collider: 'cuboid',
    geometry: <boxGeometry args={[0.55, 0.55, 0.55]} />,
  },
  {
    position: [-1.4, 0.4],
    color: '#9b5de5',
    collider: 'hull',
    geometry: <icosahedronGeometry args={[0.4]} />,
  },
  {
    position: [2.3, 0.9],
    color: '#00bbf9',
    collider: 'ball',
    geometry: <sphereGeometry args={[0.35, 32, 32]} />,
  },
  {
    position: [1.4, 0.4],
    color: '#fee440',
    collider: 'hull',
    geometry: <torusGeometry args={[0.3, 0.12, 16, 40]} />,
  },
]

export function GrabbableObjects({ pinches }: { pinches: PinchTracker }) {
  return (
    <Physics>
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 5, 4]} intensity={2} />
      {/* Floor and side walls. The walls are tall so high throws come back down in reach. */}
      <CuboidCollider args={[20, 1, 5]} position={[0, FLOOR_Y - 1, 0]} />
      <CuboidCollider args={[1, 20, 5]} position={[-4.2, 0, 0]} />
      <CuboidCollider args={[1, 20, 5]} position={[4.2, 0, 0]} />
      <Bodies pinches={pinches} />
    </Physics>
  )
}

function Bodies({ pinches }: { pinches: PinchTracker }) {
  const bodies = useRef<(RapierRigidBody | null)[]>([])
  const materials = useRef<(THREE.MeshStandardMaterial | null)[]>([])
  const grabs = useRef(new Map<Pinch, RapierRigidBody>())

  useBeforePhysicsStep(() => {
    const now = performance.now()
    const all = bodies.current.filter((body) => body !== null)

    for (const [pinch, body] of grabs.current) {
      const lost = !pinches.hands.includes(pinch)
      if (pinch.active && !lost) continue
      grabs.current.delete(pinch)
      body.setGravityScale(1, true)
      // A lost hand was probably moving too fast to see, so let the object fly on.
      if (!lost) throwBody(body, pinch)
    }

    const held = new Set(grabs.current.values())
    const hovered = new Set<RapierRigidBody>()

    for (const pinch of pinches.hands) {
      let body = grabs.current.get(pinch)
      if (!body) {
        const nearest = nearestInReach(pinch, all.filter((candidate) => !held.has(candidate)))
        if (!nearest) continue
        if (!pinch.active) {
          hovered.add(nearest)
          continue
        }
        // Sweeping an already closed hand across an object doesn't grab it.
        if (now - pinch.activeSince > CATCH_WINDOW_MS) continue
        body = nearest
        body.setGravityScale(0, true)
        grabs.current.set(pinch, body)
        held.add(body)
      }

      // While the hand is briefly unseen, the object coasts at its last velocity.
      if (pinch.lastSeen !== pinches.lastUpdate) continue
      const { x, y } = body.translation()
      body.setLinvel(
        limit((pinch.x - x) * FOLLOW_SPEED, (pinch.y - y) * FOLLOW_SPEED, MAX_FOLLOW_SPEED),
        true,
      )
    }

    bodies.current.forEach((body, i) => {
      const material = materials.current[i]
      if (!body || !material) return
      material.emissiveIntensity = held.has(body) ? 0.6 : hovered.has(body) ? 0.3 : 0
    })
  })

  return OBJECTS.map(({ position, color, collider, geometry }, i) => (
    <RigidBody
      key={color}
      ref={(body) => {
        bodies.current[i] = body
      }}
      position={[...position, DEPTH]}
      colliders={collider}
      restitution={0.6}
      friction={0.8}
      angularDamping={0.5}
      // Hands have no usable depth, so objects stay on the plane they can reach.
      enabledTranslations={[true, true, false]}
      canSleep={false}
      ccd
    >
      <mesh>
        {geometry}
        <meshStandardMaterial
          ref={(material) => {
            materials.current[i] = material
          }}
          color={color}
          emissive={color}
          emissiveIntensity={0}
        />
      </mesh>
    </RigidBody>
  ))
}

function throwBody(body: RapierRigidBody, pinch: Pinch) {
  const velocity = limit(pinch.vx, pinch.vy, MAX_THROW_SPEED)
  body.setLinvel(velocity, true)
  body.setAngvel({ x: -velocity.y * 0.4, y: 0, z: -velocity.x * 0.4 }, true)
}

function limit(x: number, y: number, max: number) {
  const scale = Math.min(1, max / (Math.hypot(x, y) || 1))
  return { x: x * scale, y: y * scale, z: 0 }
}

function nearestInReach(pinch: Pinch, bodies: RapierRigidBody[]) {
  let nearest: RapierRigidBody | null = null
  let nearestDistance = Infinity
  for (const body of bodies) {
    const position = body.translation()
    const velocity = body.linvel()
    const speed = Math.hypot(velocity.x, velocity.y)
    const reach = Math.min(GRAB_RADIUS + speed * CATCH_REACH, MAX_REACH)
    const distance = Math.hypot(position.x - pinch.x, position.y - pinch.y)
    if (distance < reach && distance < nearestDistance) {
      nearest = body
      nearestDistance = distance
    }
  }
  return nearest
}
