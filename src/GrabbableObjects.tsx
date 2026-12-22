import {
  CuboidCollider,
  Physics,
  type RapierRigidBody,
  RigidBody,
  useBeforePhysicsStep,
} from '@react-three/rapier'
import { memo, type RefObject, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { MODELS, type ModelName } from './models'
import type { Mouths, Point } from './Mouths'
import { ObjectSpawner } from './ObjectSpawner'
import type { Pinch, PinchTracker } from './PinchTracker'
import type { Tracker } from './useTracker'

export const FLOOR_Y = -1.4

/** How close a pinch must be to an object's centre to grab it. */
const GRAB_RADIUS = 0.6
const MAX_REACH = 1.1
/** A pinch can still catch this long after closing. After that it is just a closed hand. */
const CATCH_WINDOW_MS = 300

/** How close an object must be to an open mouth to be eaten. */
const EAT_RADIUS = 0.6
const EAT_DURATION_MS = 300
/** How far a mouth can move between physics steps and still be the one eating. */
const MOUTH_JUMP = 0.8
/** The starting objects come back this long after being eaten. */
const RESPAWN_AFTER_MS = 3000

/** Oldest spawned objects are removed beyond this, to keep the scene manageable. */
const MAX_SPAWNED = 8

/** Slightly behind the hands, so fingers stay visible in front of the objects. */
const DEPTH = -0.35
/** Spawn within the side walls. */
const MAX_SPAWN_X = 2.7
/** Higher follows the hand more tightly; lower hides more tracking jitter. */
const FOLLOW_SPEED = 18
const MAX_FOLLOW_SPEED = 25

export interface Tuning {
  /** Downward acceleration, in world units per second squared. */
  gravity: number
  /** Fast enough to throw above the view, slow enough to come back down promptly. */
  maxThrowSpeed: number
  /** Extra reach per unit of object speed, so moving objects can be caught. */
  catchReach: number
}

export const DEFAULT_TUNING: Tuning = { gravity: 9.81, maxThrowSpeed: 9, catchReach: 0.06 }

interface Item {
  id: number
  model: ModelName
  x: number
  y: number
  /** Seen on the webcam, rather than one of the starting objects. */
  spawned: boolean
}

const STARTING_ITEMS: Item[] = [
  { id: 0, model: 'box', x: -2.3, y: 0.9, spawned: false },
  { id: 1, model: 'gem', x: -1.4, y: 0.4, spawned: false },
  { id: 2, model: 'ball', x: 2.3, y: 0.9, spawned: false },
  { id: 3, model: 'ring', x: 1.4, y: 0.4, spawned: false },
]

interface Props {
  tracker: Tracker
  pinches: PinchTracker
  mouths: Mouths
  detectObjects: boolean
  tuning?: Tuning
}

export function GrabbableObjects({
  tracker,
  pinches,
  mouths,
  detectObjects,
  tuning = DEFAULT_TUNING,
}: Props) {
  const [items, setItems] = useState(STARTING_ITEMS)
  const nextId = useRef(STARTING_ITEMS.length)

  const add = (item: Omit<Item, 'id'>) => {
    const id = nextId.current++
    setItems((current) => {
      const next = [...current, { ...item, id }]
      const spawned = next.filter((other) => other.spawned)
      return spawned.length > MAX_SPAWNED ? next.filter((other) => other !== spawned[0]) : next
    })
  }

  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 5, 4]} intensity={2} />
      {detectObjects && (
        <ObjectSpawner
          tracker={tracker}
          onSpawn={(model, x, y) =>
            add({
              model,
              x: THREE.MathUtils.clamp(x, -MAX_SPAWN_X, MAX_SPAWN_X),
              y: Math.max(y, FLOOR_Y + 0.6),
              spawned: true,
            })
          }
        />
      )}
      <Physics gravity={[0, -tuning.gravity, 0]}>
        {/* Floor and side walls. The walls are tall so high throws come back down in reach. */}
        <CuboidCollider args={[20, 1, 5]} position={[0, FLOOR_Y - 1, 0]} />
        <CuboidCollider args={[1, 20, 5]} position={[-4.2, 0, 0]} />
        <CuboidCollider args={[1, 20, 5]} position={[4.2, 0, 0]} />
        <Bodies
          items={items}
          pinches={pinches}
          mouths={mouths}
          tuning={tuning}
          onEaten={(id) => setItems((current) => current.filter((item) => item.id !== id))}
          onRespawn={add}
        />
      </Physics>
    </>
  )
}

interface BodiesProps {
  items: Item[]
  pinches: PinchTracker
  mouths: Mouths
  tuning: Tuning
  onEaten: (id: number) => void
  onRespawn: (item: Item) => void
}

function Bodies({ items, pinches, mouths, tuning, onEaten, onRespawn }: BodiesProps) {
  const bodies = useRef(new Map<number, RapierRigidBody>())
  const visuals = useRef(new Map<number, THREE.Group>())
  const grabs = useRef(new Map<Pinch, RapierRigidBody>())
  /** Objects being eaten: when they were bitten, and where that mouth is now. */
  const bites = useRef(new Map<number, { startedAt: number; mouth: Point }>())
  const respawns = useRef<{ item: Item; at: number }[]>([])

  useBeforePhysicsStep(() => {
    const now = performance.now()
    eat(now)
    grab(now)

    const due = respawns.current.filter(({ at }) => at <= now)
    if (due.length > 0) {
      respawns.current = respawns.current.filter(({ at }) => at > now)
      due.forEach(({ item }) => onRespawn(item))
    }
  })

  function eat(now: number) {
    for (const item of items) {
      const body = bodies.current.get(item.id)
      if (!body) continue
      const { x, y } = body.translation()

      let bite = bites.current.get(item.id)
      if (!bite) {
        const mouth = mouths.nearest({ x, y }, EAT_RADIUS, { openOnly: true })
        if (!mouth) continue
        bite = { startedAt: now, mouth }
        bites.current.set(item.id, bite)
        // Take it from the hand holding it, and stop it bumping into things.
        for (const [pinch, held] of grabs.current) {
          if (held === body) grabs.current.delete(pinch)
        }
        for (let i = 0; i < body.numColliders(); i++) body.collider(i).setSensor(true)
        body.setGravityScale(0, true)
      }

      const progress = (now - bite.startedAt) / EAT_DURATION_MS
      if (progress >= 1) {
        bodies.current.delete(item.id)
        bites.current.delete(item.id)
        onEaten(item.id)
        if (!item.spawned) respawns.current.push({ item, at: now + RESPAWN_AFTER_MS })
        continue
      }
      // Faces can change order between frames, so follow the mouth by position.
      bite.mouth = mouths.nearest(bite.mouth, MOUTH_JUMP) ?? bite.mouth
      body.setLinvel(
        limit((bite.mouth.x - x) * 15, (bite.mouth.y - y) * 15, MAX_FOLLOW_SPEED),
        true,
      )
      visuals.current.get(item.id)?.scale.setScalar(1 - progress)
    }
  }

  function grab(now: number) {
    const available = [...bodies.current]
      .filter(([id]) => !bites.current.has(id))
      .map(([, body]) => body)

    for (const [pinch, body] of grabs.current) {
      if (!available.includes(body)) {
        // Removed from the scene while held.
        grabs.current.delete(pinch)
        continue
      }
      const lost = !pinches.hands.includes(pinch)
      if (pinch.active && !lost) continue
      grabs.current.delete(pinch)
      body.setGravityScale(1, true)
      // A lost hand was probably moving too fast to see, so let the object fly on.
      if (!lost) throwBody(body, pinch, tuning.maxThrowSpeed)
    }

    const held = new Set(grabs.current.values())
    const hovered = new Set<RapierRigidBody>()

    for (const pinch of pinches.hands) {
      let body = grabs.current.get(pinch)
      if (!body) {
        const nearest = nearestInReach(
          pinch,
          available.filter((candidate) => !held.has(candidate)),
          tuning.catchReach,
        )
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

    for (const [id, body] of bodies.current) {
      setGlow(visuals.current.get(id), held.has(body) ? 0.6 : hovered.has(body) ? 0.3 : 0)
    }
  }

  return items.map((item) => (
    <Body key={item.id} item={item} bodies={bodies} visuals={visuals} />
  ))
}

interface BodyProps {
  item: Item
  bodies: RefObject<Map<number, RapierRigidBody>>
  visuals: RefObject<Map<number, THREE.Group>>
}

/**
 * Memoised so adding or removing one object leaves the others' physics alone.
 * Registers in an effect because RigidBody never clears a callback ref, and
 * touching a removed body crashes the physics engine.
 */
const Body = memo(function Body({ item, bodies, visuals }: BodyProps) {
  const body = useRef<RapierRigidBody>(null)
  const visual = useRef<THREE.Group>(null)
  const { id, model, x, y } = item

  useEffect(() => {
    const allBodies = bodies.current
    const allVisuals = visuals.current
    if (body.current) allBodies.set(id, body.current)
    if (visual.current) allVisuals.set(id, visual.current)
    return () => {
      allBodies.delete(id)
      allVisuals.delete(id)
    }
  }, [id, bodies, visuals])

  return (
    <RigidBody
      ref={body}
      position={[x, y, DEPTH]}
      colliders={MODELS[model].collider}
      restitution={0.6}
      friction={0.8}
      angularDamping={0.5}
      // Hands have no usable depth, so objects stay on the plane they can reach.
      enabledTranslations={[true, true, false]}
      canSleep={false}
      ccd
    >
      <group ref={visual} name={model}>{MODELS[model].content}</group>
    </RigidBody>
  )
})

function setGlow(visual: THREE.Group | undefined, intensity: number) {
  visual?.traverse((child) => {
    if (child instanceof THREE.Mesh) child.material.emissiveIntensity = intensity
  })
}

function throwBody(body: RapierRigidBody, pinch: Pinch, maxSpeed: number) {
  const velocity = limit(pinch.vx, pinch.vy, maxSpeed)
  body.setLinvel(velocity, true)
  body.setAngvel({ x: -velocity.y * 0.4, y: 0, z: -velocity.x * 0.4 }, true)
}

function limit(x: number, y: number, max: number) {
  const scale = Math.min(1, max / (Math.hypot(x, y) || 1))
  return { x: x * scale, y: y * scale, z: 0 }
}

function nearestInReach(pinch: Pinch, bodies: RapierRigidBody[], catchReach: number) {
  let nearest: RapierRigidBody | null = null
  let nearestDistance = Infinity
  for (const body of bodies) {
    const position = body.translation()
    const velocity = body.linvel()
    const speed = Math.hypot(velocity.x, velocity.y)
    const reach = Math.min(GRAB_RADIUS + speed * catchReach, MAX_REACH)
    const distance = Math.hypot(position.x - pinch.x, position.y - pinch.y)
    if (distance < reach && distance < nearestDistance) {
      nearest = body
      nearestDistance = distance
    }
  }
  return nearest
}
