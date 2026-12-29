import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import { App } from './App'
import {
  formatRect,
  levaPanel,
  mountStartedApp,
  PHONE_VIEWPORT,
  rectOf,
  rectanglesDisjoint,
  resetLevaControls,
} from './test/appHarness'
import './styles.css'

beforeEach(async () => {
  const realFetch = window.fetch
  vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href)
    if (url.protocol.startsWith('http') && url.origin !== location.origin) {
      return Promise.reject(new Error(`Blocked request to ${url.origin}`))
    }
    return realFetch(input, init)
  })
  // Set the phone size before the first render so Leva and the overlays do not keep 1200×750.
  await page.viewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height)
})

afterEach(async () => {
  await cleanup()
  resetLevaControls()
  vi.restoreAllMocks()
  await page.viewport(1200, 750)
})

function assertInsidePhone(name: string, target: Element) {
  const rect = rectOf(target)
  expect(rect.left, `${formatRect(name, rect)} left`).toBeGreaterThanOrEqual(0)
  expect(rect.top, `${formatRect(name, rect)} top`).toBeGreaterThanOrEqual(0)
  expect(rect.right, `${formatRect(name, rect)} right`).toBeLessThanOrEqual(PHONE_VIEWPORT.width)
  expect(rect.bottom, `${formatRect(name, rect)} bottom`).toBeLessThanOrEqual(PHONE_VIEWPORT.height)
  return rect
}

it('keeps the intro heading, privacy sentence, and Start webcam inside 390×844', async () => {
  const screen = await render(<App />)
  const heading = screen.getByRole('heading', { name: 'Face and hand mesh' }).element()
  const privacy = screen.getByText('Your webcam video is processed in this browser and never uploaded.').element()
  const start = screen.getByRole('button', { name: 'Start webcam' }).element()

  await expect.element(screen.getByRole('heading', { name: 'Face and hand mesh' })).toBeVisible()
  await expect
    .element(screen.getByText('Your webcam video is processed in this browser and never uploaded.'))
    .toBeVisible()
  await expect.element(screen.getByRole('button', { name: 'Start webcam' })).toBeVisible()

  const headingRect = assertInsidePhone('heading', heading)
  assertInsidePhone('privacy', privacy)
  const startRect = assertInsidePhone('Start webcam', start)
  expect(
    rectanglesDisjoint(headingRect, startRect),
    `${formatRect('heading', headingRect)} overlaps ${formatRect('Start webcam', startRect)}`,
  ).toBe(true)
})

it('keeps the started scene overlays disjoint from the Leva panel at 390×844', async () => {
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia')
  const { screen } = await mountStartedApp(getUserMedia)

  const preview = document.querySelector('.preview')
  const hint = document.querySelector('.hint')
  const stop = screen.getByRole('button', { name: 'Stop webcam' }).element()
  const panel = levaPanel()

  expect(preview, '.preview').toBeTruthy()
  expect(hint, '.hint').toBeTruthy()
  await expect.element(screen.getByText('Controls')).toBeVisible()
  await expect.element(screen.getByRole('button', { name: 'Stop webcam' })).toBeVisible()
  if (!(preview instanceof HTMLElement) || !(hint instanceof HTMLElement)) {
    throw new Error('started scene overlays are missing')
  }

  const previewRect = rectOf(preview)
  const hintRect = rectOf(hint)
  const panelRect = rectOf(panel)
  const stopRect = rectOf(stop)
  const measured = [
    formatRect('.preview', previewRect),
    formatRect('.hint', hintRect),
    formatRect('Leva', panelRect),
    formatRect('Stop webcam', stopRect),
  ].join('; ')

  expect(previewRect.left, `${measured} — .preview stays top-left`).toBeGreaterThanOrEqual(0)
  expect(previewRect.top, `${measured} — .preview stays top-left`).toBeGreaterThanOrEqual(0)
  expect(previewRect.left, `${measured} — .preview stays top-left`).toBeLessThan(PHONE_VIEWPORT.width / 2)
  expect(previewRect.top, `${measured} — .preview stays top-left`).toBeLessThan(PHONE_VIEWPORT.height / 2)

  expect(hintRect.left, `${measured} — .hint stays on screen`).toBeGreaterThanOrEqual(0)
  expect(hintRect.bottom, `${measured} — .hint stays on screen`).toBeLessThanOrEqual(PHONE_VIEWPORT.height)

  // BUG: 390×844 overlap is asserted as specified. Do not weaken this if the layout collides.
  expect(rectanglesDisjoint(previewRect, panelRect), `BUG: ${measured}`).toBe(true)
  expect(rectanglesDisjoint(hintRect, panelRect), `BUG: ${measured}`).toBe(true)
})
