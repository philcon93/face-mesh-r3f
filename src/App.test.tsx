import { levaStore } from 'leva'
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

it('loads the models and marks the scene ready', async () => {
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen } = await mountStartedApp(getUserMedia)
  await expect.element(screen.getByText(/Pinch to grab/)).toBeVisible()
  await expect.element(screen.getByText('Controls')).toBeVisible()
})

it('sets data-face-mesh-ready after the models load', async () => {
  // BUG: TEST_PLAN-guardrails.md requires data-face-mesh-ready="true" on #root or a
  // wrapper after state.status === 'ready', and clearing it on stop/unmount.
  // App.tsx never sets that attribute. After the hint appears, the query is still null.
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  await mountStartedApp(getUserMedia)
  expect(
    document.querySelector('[data-face-mesh-ready="true"]'),
    'BUG: missing data-face-mesh-ready="true" after models loaded',
  ).toBeTruthy()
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

it('releases the camera when Stop webcam is clicked', async () => {
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen, stream } = await mountStartedApp(getUserMedia)
  clickOnce(screen.getByRole('button', { name: 'Stop webcam' }).element())
  await expect.element(screen.getByRole('button', { name: 'Start webcam' })).toBeVisible()
  await expect.poll(() => stream.getTracks()[0].readyState).toBe('ended')
})

it('fires Reset objects and the other Show toggles once each', async () => {
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen } = await mountStartedApp(getUserMedia)

  clickOnce(screen.getByText('Reset objects', { exact: true }).element())
  await expect.element(screen.getByText(/Pinch to grab/)).toBeVisible()

  clickOnce(screen.getByText('webcam', { exact: true }).element())
  await expect.poll(() => document.querySelector('.preview')).toBeNull()
  expect(levaStore.get('Show.webcam')).toBe(false)

  clickOnce(screen.getByText('face', { exact: true }).element())
  expect(levaStore.get('Show.face')).toBe(false)

  clickOnce(screen.getByText('hands', { exact: true }).element())
  expect(levaStore.get('Show.hands')).toBe(false)

  clickOnce(screen.getByText('points', { exact: true }).element())
  expect(levaStore.get('Show.points')).toBe(false)

  clickOnce(screen.getByText('wireframe', { exact: true }).element())
  expect(levaStore.get('Show.wireframe')).toBe(false)
})
