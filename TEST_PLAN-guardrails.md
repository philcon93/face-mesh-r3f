# Guardrails test plan

This plan is for the next engineer. Implement these browser-test changes on a
branch from `chore/guardrails`. Do not change tracking, physics, or the
MediaPipe models.

The current suite waits on the hint text, uses Playwright clicks that hang
while the live scene is running, settles physics with a fixed 1.5 s sleep, and
never checks a phone viewport. Those shortcuts make the browser project flake
and miss layout bugs. The changes below wait for a real ready signal, fire
each control once, start from a known state, and assert a 390×844 layout.

## Readiness signal

`src/App.test.tsx` already treats the hint `Pinch to grab` as the signal that
the models loaded. Keep that wait, and add an explicit ready flag so later
tests do not invent a second one.

In `src/App.tsx`, set `data-face-mesh-ready="true"` on `#root` or a wrapper
after `state.status === 'ready'`, and clear it on stop/unmount. Mirror the
same boolean in a small exported `faceMeshReady` object if a unit helper needs
it.

`mountStartedApp()` in `src/App.test.tsx` should:

1. Install the existing `fakeCamera()` and `getUserMedia` mock.
2. `render(<App />)`.
3. Click **Start webcam** once.
4. `await expect.element(screen.getByText(/Pinch to grab/), { timeout: 20_000 }).toBeVisible()`.
5. `await expect.poll(() => document.querySelector('[data-face-mesh-ready="true"]')).toBeTruthy()`.
6. Return `screen`.

Do not treat canvas size or a fixed sleep as readiness. The models can take
several seconds on a cold CPU.

The denied-camera test does not start the scene. Leave it as it is.

## Control clicks

Playwright's `locator.click()` waits for a quiet frame. After the models load,
the canvas and detectors keep the page busy, so
`screen.getByText('objects', { exact: true }).click()` times out even though
the label is visible. The current test works around that with
`HTMLElement.click()`.

Change every Leva or scene control interaction to this sequence:

1. Wait until `mountStartedApp()` reports ready.
2. Resolve the control once.
3. Fire a single DOM click on the visible label or button.
4. Assert the result. Do not click again inside `expect.poll`.

Apply that to **objects**, **Stop webcam**, **Reset objects**, and the other
Show toggles. `Stop webcam` is a real `<button>` and may keep Playwright's
click if it stays reliable; if it flakes, use the same DOM click.

Keep `src/App.test.tsx` covering: denied camera, models load, objects toggle
hides the hint, stop releases the camera track.

## Scene settle

`renderScene()` in `src/test/renderScene.tsx` waits
`await wait(1500)` after the ball appears. Replace that sleep with a poll:

```ts
await expect.poll(() => all('ball').length, { timeout: 10_000 }).toBe(1)
await expect.poll(() => get('ball').y, { timeout: 5_000 }).toBeLessThan(FLOOR_Y + 0.6)
await expect.poll(() => get('ball').y).toBeGreaterThan(FLOOR_Y)
```

Use the same floor bounds already asserted in
`rests objects on the floor, within view`. Do not lengthen the sleep.

Physics tests that call `wait(400)` or `wait(600)` after a grab should poll
the held flag or position instead, with a timeout. Keep `wait` only for the
short open-then-pinch gap in `pickUp` (150 ms), because that gap is the
gesture, not a readiness hack.

## Reset between tests

`App.test.tsx` restores `fetch` in `afterEach`. Also:

- Unmount the previous tree (`cleanup()` from `vitest-browser-react`) so the
  camera tracks and MediaPipe graphs stop.
- Reset Leva with its store API if a toggle from the previous test can leak.
  The objects test currently leaves `objects` off only if the click landed.
- Recreate `Mouths` and `PinchTracker` per `renderScene()` call. That helper
  already does this; do not share them across tests.

`FakeWebcam.tracker.video.currentTime` is derived from `performance.now()`.
That is fine. Do not freeze the clock unless a test starts depending on exact
frame counts.

## Phone layout

Browser tests currently run at 1200×750 (`vite.config.ts`). Add a dedicated
test file or cases that set the viewport to **390×844** before `render`.

Intro screen, before the camera starts:

- Heading `Face and hand mesh`, the privacy sentence, and **Start webcam**
  are visible.
- Each of those three boxes is fully inside the 390×844 viewport
  (`getBoundingClientRect()` left ≥ 0, top ≥ 0, right ≤ 390, bottom ≤ 844).
- The heading and the button rectangles are disjoint.

Started scene, after `mountStartedApp()` at 390×844:

- `.preview`, `.hint`, the Leva panel (`Controls`), and **Stop webcam** are
  mounted.
- Compare `getBoundingClientRect()` for `.preview` and the Leva panel and
  assert the rectangles are disjoint.
- Compare `.hint` and the Leva panel and assert those rectangles are disjoint.
- `.preview` stays in the top-left; `.hint` stays on screen
  (`bottom ≤ 844`, `left ≥ 0`).

Leva is configured with `rootWidth: '300px'` in `src/App.tsx`. On a 390 px
wide phone that panel covers most of the top-right. The preview width is
`min(240px, 35vw)` and the hint `max-width` is `50vw` (`src/styles.css`). If
the overlap assertions fail, fix the layout; do not weaken the test to allow
overlap.

Set the viewport before the first render. A resize after mount can leave Leva
and the absolutely positioned overlays at the old size.

Keep the existing 1200×750 browser project for the physics tests. Put the
phone cases in `src/App.phone.test.tsx` (or a second browser project) so the
physics suite does not pay for the extra viewport.

## Repeat script

`package.json` already has:

```json
"test:repeat": "guardrails repeat"
```

That defaults to five runs of `pnpm test`. Point the flake check at the
browser project:

```json
"test:repeat": "guardrails repeat 5 test:browser"
```

Then run:

```bash
pnpm test:repeat
pnpm test:repeat 5 test:browser
```

The browser suite must run five times. The script must exit non-zero on the
first failure. Do not fold `pnpm screenshots` into this script or into
`pnpm check`.

After the readiness, click, settle, and phone-layout changes, run
`pnpm test:repeat` once and confirm all five browser runs pass.

## Screenshots

`pnpm screenshots` captures `/` at 1280×800 and 390×844 into
`screenshots-out/` using `scripts/screenshots.config.json`. That is the intro
screen only; it does not start the webcam. Use it to confirm the intro layout
at both widths. Do not add screenshot capture to the Vitest browser project,
and do not assert exact pixel colours.

## Out of scope

- Do not add a TypeScript 6 alias or `typescript-eslint`.
- Do not weaken ESLint or Stylelint rules.
- `pnpm check` should keep running lint, typecheck, tests and build. After
  these test changes it should still pass.

## Shared tooling

Author checks, hooks, lint fixtures and lint-guardrail tests live in
[philcon93/dev-config](https://github.com/philcon93/dev-config). This repo
keeps `commit-authors.json` and the face-mesh browser tests above.
