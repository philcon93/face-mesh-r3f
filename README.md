# Face and hand mesh

Play with 3D objects using your webcam. The app tracks your face and hands in the browser, draws them as a live 3D mesh, and lets you grab, throw, catch and eat the objects around you.

![A face mesh surrounded by 3D objects, with the control panel open](docs/screenshot.png)

It started as a React Three Fiber take on [this article about face meshes in Three.js](https://medium.com/@meplafi/using-ai-in-the-browser-to-visualize-a-face-mesh-webcam-tensorflow-three-js-124773ad5f93).

## What it can do

- **Track faces and hands:** 478 points on each face and 21 on each hand, for up to two people, mirrored like a selfie camera.
- **Grab and throw:** pinch your thumb and index finger over an object to pick it up. Let go mid-swing to throw it, and pinch again to catch it with any hand, including someone else's.
- **Eat:** open your mouth near an object to eat it. The four starting objects come back after three seconds.
- **Copy real things:** hold up a banana, apple, cup or bottle for about a second to drop a 3D version into the scene. Take it out of view and show it again for another.

## Getting started

You need Node.js 22.12 or newer and a webcam.

```sh
npm install
npm run dev
```

Open http://localhost:5173, select **Start webcam** and allow camera access. Browsers only allow webcam access on `localhost` or over HTTPS.

## Controls

Drag to orbit the scene and scroll to zoom. The panel in the top right has the rest:

| Control | What it does |
| --- | --- |
| **people** | How many people to track. Choose 1 when playing alone to save work. |
| **face**, **hands** | Turn tracking on or off. Off also stops that model running. |
| **objects** | Show or hide the 3D objects |
| **points**, **wireframe** | Choose how the meshes are drawn |
| **webcam** | Show or hide the camera preview |
| **spawn items** | Turn object detection on or off |
| **gravity** | How fast objects fall |
| **throw speed** | The fastest an object can leave your hand |
| **catch reach** | How much further away you can catch faster objects |
| **mouth open at** | How wide your mouth must open to eat. Raise it if talking triggers it. |
| **Reset objects** | Return to the four starting objects |
| **Stop webcam** | Turn the camera off |

## Privacy

Webcam video is processed in your browser and never uploaded. The models are served with the app rather than from a CDN.

MediaPipe sends usage metrics to Google by default. A Content Security Policy in `index.html` blocks this, so blocked requests to `odml.pa.googleapis.com` in the console are expected. The same policy blocks any other external request, so add the address to `connect-src` if you need one.

## Tests

```sh
npm test            # everything, about 90 seconds
npm run test:unit   # only the fast unit tests
npm run test:watch  # rerun as you edit
```

The tests use [Vitest](https://vitest.dev) and come in two kinds:

- **Unit tests** (`*.test.ts`) cover pinch and mouth detection.
- **Browser tests** (`*.test.tsx`) run in headless Google Chrome, which must be installed. Most play through the real scene and physics using a scripted webcam (`src/test/FakeWebcam.ts`). Physics runs in real time, which is why they take a while. `App.test.tsx` also loads the real models.

They don't check how well MediaPipe recognises real faces, hands or objects, so try changes to those settings on a webcam.

## How it works

The webcam feeds three [MediaPipe](https://developers.google.com/mediapipe/solutions/vision) models. Their results go straight into GPU buffers and two small shared objects, skipping React state so the page doesn't re-render on every frame.

| File | Role |
| --- | --- |
| `src/useTracker.ts` | Opens the webcam and loads the models |
| `src/Landmarks.tsx` | Runs a detector on each new frame and draws its points and lines |
| `src/FaceMesh.tsx`, `src/HandMesh.tsx` | Set up `Landmarks` for faces and hands |
| `src/PinchTracker.ts` | Follows each hand between frames and works out pinches and speed |
| `src/Mouths.ts` | Tracks where each mouth is and whether it is open |
| `src/ObjectSpawner.tsx` | Looks for real objects four times a second |
| `src/GrabbableObjects.tsx` | Physics, grabbing, throwing and eating |
| `src/models.tsx` | The 3D objects, and which real items create them |
| `src/useAppControls.ts` | The control panel |

Built with [React Three Fiber](https://r3f.docs.pmnd.rs), [react-three-rapier](https://github.com/pmndrs/react-three-rapier), [Leva](https://pmndrs.github.io/leva/) and [Vite](https://vite.dev).

## Known limits

- Objects only move up, down and sideways, because a webcam can't tell how far away your hand is.
- A closed fist counts as a pinch.
- Items partly hidden by your hand are harder to recognise.
- All three models run on the main thread, so object detection can cause brief stutters.
