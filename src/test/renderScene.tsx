import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import * as THREE from 'three'
import { expect } from 'vitest'
import { render } from 'vitest-browser-react'
import { FaceMesh } from '../FaceMesh'
import { GrabbableObjects } from '../GrabbableObjects'
import { DEFAULT_TUNING, FLOOR_Y, type Tuning } from '../scene-settings'
import { HandMesh } from '../HandMesh'
import type { ModelName } from '../models'
import { Mouths } from '../Mouths'
import { PinchTracker } from '../PinchTracker'
import { FakeWebcam, OPEN, PINCHED, wait } from './FakeWebcam'

/** Renders the real scene and physics, driven by a fake webcam. */
export async function renderScene({ tuning }: { tuning?: Tuning } = {}) {
  const webcam = new FakeWebcam()
  const mouths = new Mouths()
  const pinches = new PinchTracker()
  let scene: THREE.Scene | undefined

  const contents = (hands: boolean) => (
    <div style={{ width: 1200, height: 750 }}>
      <Canvas onCreated={(state) => void (scene = state.scene)}>
        <FaceMesh tracker={webcam.tracker} mouths={mouths} showPoints showWireframe />
        {hands && <HandMesh tracker={webcam.tracker} pinches={pinches} showPoints showWireframe />}
        <Suspense fallback={null}>
          <GrabbableObjects
            tracker={webcam.tracker}
            pinches={pinches}
            mouths={mouths}
            detectObjects
            tuning={tuning}
          />
        </Suspense>
      </Canvas>
    </div>
  )
  const screen = await render(contents(true))

  /** Every object of one kind currently in the scene. */
  const all = (model: ModelName) =>
    (scene?.getObjectsByProperty('name', model) ?? []).map((object) => {
      const { x, y } = object.getWorldPosition(new THREE.Vector3())
      let glow = 0
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) glow = child.material.emissiveIntensity
      })
      return { x, y, held: glow > 0.5, scale: object.scale.x }
    })

  const get = (model: ModelName) => {
    const [object] = all(model)
    if (!object) throw new Error(`No ${model} in the scene`)
    return object
  }

  /** Reaches for an object with an open hand, then pinches it. */
  const pickUp = async (model: ModelName) => {
    const { x, y } = get(model)
    webcam.hands = [{ x, y, gap: OPEN }]
    await wait(150)
    webcam.hands = [{ x, y, gap: PINCHED }]
    await expect.poll(() => get(model).held).toBe(true)
  }

  // Let the starting objects load. With gravity they settle on the floor.
  await expect.poll(() => all('ball').length, { timeout: 10_000 }).toBe(1)
  const gravity = tuning?.gravity ?? DEFAULT_TUNING.gravity
  if (gravity > 0) {
    await expect.poll(() => get('ball').y, { timeout: 5_000 }).toBeLessThan(FLOOR_Y + 0.6)
    await expect.poll(() => get('ball').y).toBeGreaterThan(FLOOR_Y)
  }

  return {
    webcam,
    all,
    get,
    pickUp,
    switchHandsOff: () => screen.rerender(contents(false)),
  }
}
