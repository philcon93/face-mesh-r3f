import { levaStore } from 'leva'
import { LineSegments, Points, Scene } from 'three'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { App } from './App'
import { clickOnce, fakeCamera, mountStartedApp, resetLevaControls } from './test/appHarness'
import './styles.css'

// These tests load the real MediaPipe models, with a blank canvas as the webcam.

beforeEach(() => {
  // index.html blocks MediaPipe's usage metrics, but tests don't load that page.
  const realFetch = window.fetch
  vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href)
    if (url.protocol.startsWith('http') && url.origin !== location.origin) {
      return Promise.reject(new Error(`Blocked request to ${url.origin}`))
    }
    return realFetch(input, init)
  })
})

afterEach(async () => {
  await cleanup()
  resetLevaControls()
  vi.restoreAllMocks()
})

it('explains a denied camera and allows a retry', async () => {
  vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockRejectedValue(new Error('Permission denied'))
  const screen = await render(<App />)
  const start = screen.getByRole('button', { name: 'Start webcam' })
  await start.click()
  await expect.element(screen.getByRole('alert')).toHaveTextContent('Permission denied')
  await expect.element(start).toBeEnabled()
})

it('releases the synthetic camera if video playback fails after permission', async () => {
  const stream = fakeCamera()
  vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockResolvedValue(stream)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('Video cannot play'))
  try {
    const screen = await render(<App />)
    const start = screen.getByRole('button', { name: 'Start webcam' })
    await start.click()
    await expect.element(screen.getByRole('alert')).toHaveTextContent('Video cannot play')
    await expect.element(start).toBeEnabled()
    expect(stream.getTracks()[0].readyState).toBe('ended')
  } finally {
    stream.getTracks().forEach((track) => track.stop())
  }
})

it('clears the synthetic camera frame timer after an explicit track stop', async () => {
  const intervals = vi.spyOn(window, 'setInterval')
  const cleared = vi.spyOn(window, 'clearInterval')
  const stream = fakeCamera()
  const timer = intervals.mock.results.at(-1)?.value
  expect(timer).toBeDefined()
  try {
    stream.getTracks()[0].stop()
    await expect.poll(() => cleared.mock.calls.some(([id]) => id === timer)).toBe(true)
  } finally {
    if (timer !== undefined) clearInterval(timer)
  }
})

it('hides the hint when objects is toggled off', async () => {
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen } = await mountStartedApp(getUserMedia)
  const hint = screen.getByText(/Pinch to grab/)
  const objects = screen.getByText('objects', { exact: true }).element()
  clickOnce(objects)
  await expect.element(hint).not.toBeInTheDocument()
  expect(levaStore.get('Show.objects')).toBe(false)
})

it('marks the scene ready and releases the camera on Stop webcam', async () => {
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen, stream } = await mountStartedApp(getUserMedia)
  await expect.element(screen.getByText(/Pinch to grab/)).toBeVisible()
  await expect.element(screen.getByText('Controls')).toBeVisible()
  expect(document.querySelector('[data-face-mesh-ready="true"]')).toBeTruthy()
  clickOnce(screen.getByRole('button', { name: 'Stop webcam' }).element())
  await expect.element(screen.getByRole('button', { name: 'Start webcam' })).toBeVisible()
  await expect.poll(() => stream.getTracks()[0].readyState).toBe('ended')
  await expect.poll(() => document.querySelector('[data-face-mesh-ready="true"]')).toBeNull()
})

it('resets the objects and applies Show controls to the scene', async () => {
  // Observe the public Three.js scene graph without changing render behavior.
  const sceneAdds = vi.spyOn(Scene.prototype, 'add')
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen } = await mountStartedApp(getUserMedia)
  const sceneWithBall = () =>
    sceneAdds.mock.contexts.find(
      (scene): scene is Scene => scene instanceof Scene && Boolean(scene.getObjectByName('ball')),
    )
  await expect.poll(sceneWithBall, { timeout: 10_000 }).toBeTruthy()
  const scene = sceneWithBall()!
  const startingNames = ['box', 'gem', 'ball', 'ring']
  const originalObjects = startingNames.map((name) => scene.getObjectByName(name))
  expect(originalObjects.every(Boolean)).toBe(true)

  clickOnce(screen.getByText('Reset objects', { exact: true }).element())
  await expect.poll(
    () => startingNames.every((name, index) => {
      const object = scene.getObjectByName(name)
      return Boolean(object && object !== originalObjects[index])
    }),
    { timeout: 10_000 },
  ).toBe(true)
  await expect.element(screen.getByText(/Pinch to grab/)).toBeVisible()

  clickOnce(screen.getByText('webcam', { exact: true }).element())
  await expect.poll(() => document.querySelector('.preview')).toBeNull()
  expect(levaStore.get('Show.webcam')).toBe(false)

  const points = () => scene.children.filter((child) => child instanceof Points)
  const lines = () => scene.children.filter((child) => child instanceof LineSegments)
  await expect.poll(() => points().length).toBe(2)
  await expect.poll(() => lines().length).toBe(2)
  expect(points().every((child) => child.visible)).toBe(true)
  expect(lines().every((child) => child.visible)).toBe(true)

  clickOnce(screen.getByText('points', { exact: true }).element())
  await expect.poll(() => points().length === 2 && points().every((child) => !child.visible)).toBe(true)
  expect(levaStore.get('Show.points')).toBe(false)

  clickOnce(screen.getByText('wireframe', { exact: true }).element())
  await expect.poll(() => lines().length === 2 && lines().every((child) => !child.visible)).toBe(true)
  expect(levaStore.get('Show.wireframe')).toBe(false)

  clickOnce(screen.getByText('face', { exact: true }).element())
  await expect.poll(() => points().length).toBe(1)
  await expect.poll(() => lines().length).toBe(1)
  expect(levaStore.get('Show.face')).toBe(false)

  clickOnce(screen.getByText('hands', { exact: true }).element())
  await expect.poll(() => points().length).toBe(0)
  await expect.poll(() => lines().length).toBe(0)
  expect(levaStore.get('Show.hands')).toBe(false)
})
