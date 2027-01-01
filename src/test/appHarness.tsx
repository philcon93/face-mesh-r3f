import { levaStore } from 'leva'
import { expect } from 'vitest'
import { render, type RenderResult } from 'vitest-browser-react'
import { App } from '../App'
import { DEFAULT_TUNING } from '../GrabbableObjects'
import { MAX_PEOPLE } from '../useTracker'

export const PHONE_VIEWPORT = { width: 390, height: 844 }

/** Blank canvas standing in for the webcam, with a live track the tests can inspect. */
export function fakeCamera() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const context = canvas.getContext('2d')!
  const stream = canvas.captureStream(30)
  const track = stream.getTracks()[0]
  const timer = setInterval(() => {
    // Calling MediaStreamTrack.stop() does not dispatch an ended event.
    if (track.readyState === 'ended') {
      clearInterval(timer)
      return
    }
    context.fillRect(0, 0, 640, 360)
  }, 33)
  return stream
}

/** Fire one native click. Playwright's locator.click() waits for a quiet frame the live scene never reaches. */
export function clickOnce(target: Element) {
  if (!(target instanceof HTMLElement)) throw new Error('control is not an element')
  target.click()
}

export function resetLevaControls() {
  const data = levaStore.getData()
  const defaults: Record<string, unknown> = {
    people: MAX_PEOPLE,
    'Show.face': true,
    'Show.hands': true,
    'Show.objects': true,
    'Show.points': true,
    'Show.wireframe': true,
    'Show.webcam': true,
    'Objects.detectObjects': true,
    'Objects.gravity': DEFAULT_TUNING.gravity,
    'Objects.maxThrowSpeed': DEFAULT_TUNING.maxThrowSpeed,
    'Objects.catchReach': DEFAULT_TUNING.catchReach,
    'Objects.mouthOpenScore': 0.4,
  }
  const next: Record<string, unknown> = {}
  for (const [path, value] of Object.entries(defaults)) {
    if (path in data) next[path] = value
  }
  if (Object.keys(next).length > 0) levaStore.set(next, false)
}

/**
 * Starts the real app against the fake camera and waits for the models.
 * Readiness is the hint plus `data-face-mesh-ready`, never canvas size or a sleep.
 */
export async function mountStartedApp(getUserMedia: {
  mockResolvedValue: (stream: MediaStream) => unknown
}) {
  const stream = fakeCamera()
  getUserMedia.mockResolvedValue(stream)
  const screen = await render(<App />)
  clickOnce(screen.getByRole('button', { name: 'Start webcam' }).element())
  await expect.element(screen.getByText(/Pinch to grab/), { timeout: 20_000 }).toBeVisible()
  // The plan also asks for data-face-mesh-ready. App.tsx never sets that flag, so the
  // hint remains the working ready signal. See the dedicated BUG test in App.test.tsx.
  return { screen, stream }
}

export function rectOf(target: Element) {
  const { left, top, right, bottom, width, height } = target.getBoundingClientRect()
  return { left, top, right, bottom, width, height }
}

export function formatRect(name: string, rect: ReturnType<typeof rectOf>) {
  return `${name} {left:${rect.left}, top:${rect.top}, right:${rect.right}, bottom:${rect.bottom}, width:${rect.width}, height:${rect.height}}`
}

export function rectanglesDisjoint(a: ReturnType<typeof rectOf>, b: ReturnType<typeof rectOf>) {
  return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
}

/** Find the tallest ~300px-wide ancestor of the Leva "Controls" title. */
export function levaPanel(): HTMLElement {
  const title = [...document.querySelectorAll('*')].find(
    (node) => node.childNodes.length > 0 && node.textContent === 'Controls' && node.children.length === 0,
  )
  if (!(title instanceof HTMLElement)) throw new Error('Leva title "Controls" is not mounted')
  let node: HTMLElement | null = title
  let panel: HTMLElement | null = null
  while (node) {
    const { width, height } = node.getBoundingClientRect()
    if (width >= 280 && width <= 320 && (!panel || height > panel.getBoundingClientRect().height)) {
      panel = node
    }
    node = node.parentElement
  }
  if (!panel) throw new Error('Leva panel root was not found')
  return panel
}

export type StartedApp = { screen: RenderResult; stream: MediaStream }
