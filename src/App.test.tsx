import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { App } from './App'
import './styles.css'

// These tests load the real MediaPipe models, with a blank canvas as the webcam.
function fakeCamera() {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const context = canvas.getContext('2d')!
  const timer = setInterval(() => context.fillRect(0, 0, 640, 360), 33)
  const stream = canvas.captureStream(30)
  stream.getTracks()[0].addEventListener('ended', () => clearInterval(timer))
  return stream
}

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

afterEach(() => {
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

it('loads the models, responds to the controls, and releases the camera', async () => {
  const stream = fakeCamera()
  vi.spyOn(navigator.mediaDevices, 'getUserMedia').mockResolvedValue(stream)
  const screen = await render(<App />)
  await screen.getByRole('button', { name: 'Start webcam' }).click()

  const hint = screen.getByText(/Pinch to grab/)
  await expect.element(hint, { timeout: 20_000 }).toBeVisible()
  await expect.element(screen.getByText('Controls')).toBeVisible()

  // Playwright's click waits for a quiet frame; the live scene never goes idle.
  const objects = screen.getByText('objects', { exact: true }).element()
  if (!(objects instanceof HTMLElement)) throw new Error('objects control is not an element')
  objects.click()
  await expect.element(hint).not.toBeInTheDocument()

  await screen.getByRole('button', { name: 'Stop webcam' }).click()
  await expect.element(screen.getByRole('button', { name: 'Start webcam' })).toBeVisible()
  await expect.poll(() => stream.getTracks()[0].readyState).toBe('ended')
})
