// Serve MediaPipe's WASM runtime from our own origin, matching the installed version.
import { cpSync, existsSync } from 'node:fs'

const source = 'node_modules/@mediapipe/tasks-vision/wasm'
if (existsSync(source)) {
  cpSync(source, 'public/mediapipe/wasm', { recursive: true })
}
