import type { RigidBodyAutoCollider } from '@react-three/rapier'
import type { ReactNode } from 'react'

interface Model {
  collider: RigidBodyAutoCollider
  content: ReactNode
}

/** Emissive matches the colour so objects can glow when hovered or held. */
function Paint({ color }: { color: string }) {
  return <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0} />
}

const BANANA_ARC = Math.PI * 0.7
const BANANA_RADIUS = 0.45

export const MODELS = {
  box: {
    collider: 'cuboid',
    content: (
      <mesh>
        <boxGeometry args={[0.55, 0.55, 0.55]} />
        <Paint color="#ff5d8f" />
      </mesh>
    ),
  },
  gem: {
    collider: 'hull',
    content: (
      <mesh>
        <icosahedronGeometry args={[0.4]} />
        <Paint color="#9b5de5" />
      </mesh>
    ),
  },
  ball: {
    collider: 'ball',
    content: (
      <mesh>
        <sphereGeometry args={[0.35, 32, 32]} />
        <Paint color="#00bbf9" />
      </mesh>
    ),
  },
  ring: {
    collider: 'hull',
    content: (
      <mesh>
        <torusGeometry args={[0.3, 0.12, 16, 40]} />
        <Paint color="#fee440" />
      </mesh>
    ),
  },
  banana: {
    collider: 'hull',
    content: (
      // Rotated and lowered so the middle of the arc sits at the body's centre.
      <group position={[0, -0.36, 0]} rotation={[0, 0, (Math.PI - BANANA_ARC) / 2]}>
        <mesh>
          <torusGeometry args={[BANANA_RADIUS, 0.11, 12, 24, BANANA_ARC]} />
          <Paint color="#ffd60a" />
        </mesh>
        {[0, BANANA_ARC].map((angle) => (
          <mesh
            key={angle}
            position={[Math.cos(angle) * BANANA_RADIUS, Math.sin(angle) * BANANA_RADIUS, 0]}
          >
            <sphereGeometry args={[0.11, 12, 12]} />
            <Paint color="#6b4f1d" />
          </mesh>
        ))}
      </group>
    ),
  },
  apple: {
    collider: 'hull',
    content: (
      <>
        <mesh scale={[1, 0.9, 1]}>
          <sphereGeometry args={[0.33, 24, 24]} />
          <Paint color="#e5383b" />
        </mesh>
        <mesh position={[0, 0.36, 0]}>
          <cylinderGeometry args={[0.02, 0.03, 0.16, 8]} />
          <Paint color="#6b4f1d" />
        </mesh>
      </>
    ),
  },
  cup: {
    collider: 'hull',
    content: (
      <>
        <mesh>
          <cylinderGeometry args={[0.27, 0.22, 0.55, 32]} />
          <Paint color="#f1f3f5" />
        </mesh>
        <mesh position={[0, 0.277, 0]}>
          <cylinderGeometry args={[0.23, 0.23, 0.01, 32]} />
          <Paint color="#5c3d2e" />
        </mesh>
        <mesh position={[0.27, 0, 0]}>
          <torusGeometry args={[0.14, 0.04, 12, 24]} />
          <Paint color="#f1f3f5" />
        </mesh>
      </>
    ),
  },
  bottle: {
    collider: 'hull',
    content: (
      <>
        <mesh position={[0, -0.1, 0]}>
          <cylinderGeometry args={[0.18, 0.18, 0.55, 24]} />
          <Paint color="#2ec4b6" />
        </mesh>
        <mesh position={[0, 0.27, 0]}>
          <cylinderGeometry args={[0.07, 0.18, 0.2, 24]} />
          <Paint color="#2ec4b6" />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.08, 0.08, 0.1, 24]} />
          <Paint color="#f1f3f5" />
        </mesh>
      </>
    ),
  },
} satisfies Record<string, Model>

export type ModelName = keyof typeof MODELS

/** Labels the object detector looks for, and the 3D version of each. */
export const DETECTABLE: Record<string, ModelName> = {
  banana: 'banana',
  apple: 'apple',
  cup: 'cup',
  bottle: 'bottle',
}
