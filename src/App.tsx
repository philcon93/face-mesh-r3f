import { Grid, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useState } from 'react'
import { FaceMesh } from './FaceMesh'
import { FLOOR_Y } from './GrabbableObjects'
import { HandMesh } from './HandMesh'
import { useTracker } from './useTracker'
import { WebcamPreview } from './WebcamPreview'

export function App() {
  const { state, start, stop } = useTracker()
  const [showFace, setShowFace] = useState(true)
  const [showHands, setShowHands] = useState(true)
  const [showObjects, setShowObjects] = useState(true)
  const [showPoints, setShowPoints] = useState(true)
  const [showWireframe, setShowWireframe] = useState(true)
  const [showWebcam, setShowWebcam] = useState(true)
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
        {tracker && showFace && <FaceMesh tracker={tracker} {...display} />}
        {tracker && showHands && (
          <HandMesh tracker={tracker} showObjects={showObjects} {...display} />
        )}
        <OrbitControls enableDamping />
      </Canvas>

      {tracker ? (
        <>
          <div className="controls">
            <Toggle label="Face" checked={showFace} onChange={setShowFace} />
            <Toggle label="Hands" checked={showHands} onChange={setShowHands} />
            {showHands && (
              <Toggle label="Objects" checked={showObjects} onChange={setShowObjects} />
            )}
            <Toggle label="Points" checked={showPoints} onChange={setShowPoints} />
            <Toggle label="Wireframe" checked={showWireframe} onChange={setShowWireframe} />
            <Toggle label="Webcam" checked={showWebcam} onChange={setShowWebcam} />
            <button onClick={stop}>Stop</button>
          </div>
          {showHands && showObjects && (
            <p className="hint">Pinch an object to pick it up. Let go mid-swing to throw it, and pinch again to catch it.</p>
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
