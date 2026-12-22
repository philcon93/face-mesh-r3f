import { Grid, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense, useState } from 'react'
import { FaceMesh } from './FaceMesh'
import { FLOOR_Y, GrabbableObjects } from './GrabbableObjects'
import { HandMesh } from './HandMesh'
import { Mouth } from './Mouth'
import { PinchTracker } from './PinchTracker'
import { useTracker } from './useTracker'
import { WebcamPreview } from './WebcamPreview'

export function App() {
  const { state, start, stop } = useTracker()
  const [showFace, setShowFace] = useState(true)
  const [showHands, setShowHands] = useState(true)
  const [showObjects, setShowObjects] = useState(true)
  const [detectObjects, setDetectObjects] = useState(true)
  const [showPoints, setShowPoints] = useState(true)
  const [showWireframe, setShowWireframe] = useState(true)
  const [showWebcam, setShowWebcam] = useState(true)
  // Written by the face and hand trackers, read by the objects.
  const [mouth] = useState(() => new Mouth())
  const [pinches] = useState(() => new PinchTracker())
  const tracker = state.status === 'ready' ? state.tracker : null
  const display = { showPoints, showWireframe }

  return (
    <>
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
        {tracker && showFace && <FaceMesh tracker={tracker} mouth={mouth} {...display} />}
        {tracker && showHands && <HandMesh tracker={tracker} pinches={pinches} {...display} />}
        {/* Suspends while the physics engine loads, without hiding the rest of the scene. */}
        <Suspense fallback={null}>
          {tracker && showObjects && (
            <GrabbableObjects
              tracker={tracker}
              pinches={pinches}
              mouth={mouth}
              detectObjects={detectObjects}
            />
          )}
        </Suspense>
        <OrbitControls enableDamping />
      </Canvas>

      {tracker ? (
        <>
          <div className="controls">
            <Toggle label="Face" checked={showFace} onChange={setShowFace} />
            <Toggle label="Hands" checked={showHands} onChange={setShowHands} />
            <Toggle label="Objects" checked={showObjects} onChange={setShowObjects} />
            {showObjects && (
              <Toggle label="Spawn" checked={detectObjects} onChange={setDetectObjects} />
            )}
            <Toggle label="Points" checked={showPoints} onChange={setShowPoints} />
            <Toggle label="Wireframe" checked={showWireframe} onChange={setShowWireframe} />
            <Toggle label="Webcam" checked={showWebcam} onChange={setShowWebcam} />
            <button onClick={stop}>Stop</button>
          </div>
          {showObjects && (
            <p className="hint">
              Pinch to grab, throw and catch. Open your mouth to eat. Hold up a banana, apple, cup or
              bottle to add one.
            </p>
          )}
          {showWebcam && <WebcamPreview source={tracker.video} />}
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
    </>
  )
}

interface ToggleProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <label>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
