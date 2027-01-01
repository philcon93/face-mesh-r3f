import { Grid, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Leva } from 'leva'
import { lazy, Suspense, useEffect, useState } from 'react'
import { FLOOR_Y } from './scene-settings'
import { Mouths } from './Mouths'
import { PinchTracker } from './PinchTracker'
import { useAppControls } from './useAppControls'
import { useTracker } from './useTracker'
import { WebcamPreview } from './WebcamPreview'

// These modules are only needed after the user chooses Start webcam.
const loadFaceMesh = () => import('./FaceMesh')
const loadHandMesh = () => import('./HandMesh')
const loadObjects = () => import('./GrabbableObjects')
const FaceMesh = lazy(async () => ({ default: (await loadFaceMesh()).FaceMesh }))
const HandMesh = lazy(async () => ({ default: (await loadHandMesh()).HandMesh }))
const GrabbableObjects = lazy(async () => ({ default: (await loadObjects()).GrabbableObjects }))
const prepareScene = () => Promise.all([loadFaceMesh(), loadHandMesh(), loadObjects()])

export function App() {
  const { state, start, stop } = useTracker(prepareScene)
  // Written by the face and hand trackers, read by the objects.
  const [mouths] = useState(() => new Mouths())
  const [pinches] = useState(() => new PinchTracker())
  const tracker = state.status === 'ready' ? state.tracker : null
  // Changing the key rebuilds the objects from scratch.
  const [resets, setResets] = useState(0)
  const { people, show, tuning, detectObjects, mouthOpenScore } = useAppControls({
    onReset: () => setResets((count) => count + 1),
    onStop: stop,
  })
  const display = { showPoints: show.points, showWireframe: show.wireframe }
  const narrow = useNarrowViewport()

  useEffect(() => {
    mouths.openScore = mouthOpenScore
  }, [mouths, mouthOpenScore])

  useEffect(() => {
    const root = document.getElementById('root')
    if (!root) return
    if (tracker) root.setAttribute('data-face-mesh-ready', 'true')
    else root.removeAttribute('data-face-mesh-ready')
    return () => root.removeAttribute('data-face-mesh-ready')
  }, [tracker])

  useEffect(() => {
    void tracker?.setPeople(people)
  }, [tracker, people])

  return (
    <div className="app" data-face-mesh-ready={tracker ? 'true' : undefined}>
      <Canvas camera={{ position: [0, 0.5, 4.5], fov: 50 }}>
        <color attach="background" args={['#0b0d12']} />
        <Grid
          position={[0, FLOOR_Y, 0]}
          infiniteGrid
          cellColor="#1d2330"
          sectionColor="#2f3a52"
          fadeDistance={25}
        />
        {/* Unmounting a mesh also stops its detector running. */}
        <Suspense fallback={null}>
          {tracker && show.face && <FaceMesh tracker={tracker} mouths={mouths} {...display} />}
          {tracker && show.hands && <HandMesh tracker={tracker} pinches={pinches} {...display} />}
        </Suspense>
        {/* Suspends while the physics engine loads, without hiding the rest of the scene. */}
        <Suspense fallback={null}>
          {tracker && show.objects && (
            <GrabbableObjects
              key={resets}
              tracker={tracker}
              pinches={pinches}
              mouths={mouths}
              detectObjects={detectObjects}
              tuning={tuning}
            />
          )}
        </Suspense>
        <OrbitControls enableDamping />
      </Canvas>

      <Leva
        hidden={!tracker}
        titleBar={{
          title: 'Controls',
          filter: false,
          // Default top is 10px. On a phone the preview occupies the top-left, so
          // shift the expanded panel below it. Desktop stays at the origin.
          position: narrow ? { x: 0, y: 182 } : { x: 0, y: 0 },
        }}
        theme={{ sizes: { rootWidth: '300px', controlWidth: '150px' } }}
      />
      {tracker ? (
        <>
          {show.objects && (
            <p className="hint">
              Pinch to grab, throw and catch. Open your mouth to eat. Hold up a banana, apple, cup or
              bottle to add one.
            </p>
          )}
          {show.webcam && <WebcamPreview source={tracker.video} />}
        </>
      ) : (
        <div className="intro">
          <h1>Face and hand mesh</h1>
          <p>Your webcam video is processed in this browser and never uploaded.</p>
          <button onClick={start} disabled={state.status === 'loading'}>
            {state.status === 'loading' ? 'Starting…' : 'Start webcam'}
          </button>
          {state.status === 'error' && <p role="alert">{state.message}</p>}
        </div>
      )}
    </div>
  )
}

/** Phone layouts cannot fit the 300px Leva panel beside the webcam preview. */
function useNarrowViewport() {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(NARROW_VIEWPORT).matches,
  )

  useEffect(() => {
    const query = window.matchMedia(NARROW_VIEWPORT)
    const update = () => setNarrow(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return narrow
}

const NARROW_VIEWPORT = '(max-width: 520px)'
