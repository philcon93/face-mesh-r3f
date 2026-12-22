import { button, useControls } from 'leva'
import { DEFAULT_TUNING } from './GrabbableObjects'
import { MAX_PEOPLE } from './useTracker'

interface Actions {
  onReset: () => void
  onStop: () => void
}

/** The Leva control panel. */
export function useAppControls({ onReset, onStop }: Actions) {
  const { people } = useControls({
    people: { value: MAX_PEOPLE, min: 1, max: MAX_PEOPLE, step: 1 },
  })

  const show = useControls('Show', {
    face: true,
    hands: true,
    objects: true,
    points: true,
    wireframe: true,
    webcam: true,
  })

  const { detectObjects, mouthOpenScore, ...tuning } = useControls('Objects', {
    detectObjects: { value: true, label: 'spawn items' },
    gravity: { value: DEFAULT_TUNING.gravity, min: 0, max: 20, step: 0.1 },
    maxThrowSpeed: {
      value: DEFAULT_TUNING.maxThrowSpeed,
      min: 2,
      max: 20,
      step: 0.5,
      label: 'throw speed',
    },
    catchReach: {
      value: DEFAULT_TUNING.catchReach,
      min: 0,
      max: 0.2,
      step: 0.01,
      label: 'catch reach',
    },
    mouthOpenScore: { value: 0.4, min: 0.1, max: 0.9, step: 0.05, label: 'mouth open at' },
    'Reset objects': button(onReset),
  })

  useControls({ 'Stop webcam': button(onStop) })

  return { people, show, tuning, detectObjects, mouthOpenScore }
}
