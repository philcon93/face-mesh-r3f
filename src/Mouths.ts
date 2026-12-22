export const FACE_LANDMARKS = 478

const UPPER_LIP = 13
const LOWER_LIP = 14

export interface Point {
  x: number
  y: number
}

export interface Mouth extends Point {
  open: boolean
}

/** Where each mouth is in world space, and whether it is open. Updated by the face tracker. */
export class Mouths {
  all: Mouth[] = []
  /** `jawOpen` score, from 0 to 1, that counts as open. Talking mostly stays below 0.4. */
  openScore = 0.4

  /** Takes the landmarks of every face in one array, and a `jawOpen` score for each. */
  update(positions: Float32Array, jawOpen: number[]) {
    this.all = jawOpen.map((score, face) => {
      const upper = (face * FACE_LANDMARKS + UPPER_LIP) * 3
      const lower = (face * FACE_LANDMARKS + LOWER_LIP) * 3
      return {
        x: (positions[upper] + positions[lower]) / 2,
        y: (positions[upper + 1] + positions[lower + 1]) / 2,
        open: score > this.openScore,
      }
    })
  }

  clear() {
    this.all = []
  }

  nearest(to: Point, within: number, { openOnly = false } = {}) {
    let nearest: Mouth | null = null
    let nearestDistance = within
    for (const mouth of this.all) {
      const distance = Math.hypot(mouth.x - to.x, mouth.y - to.y)
      if (distance > nearestDistance || (openOnly && !mouth.open)) continue
      nearest = mouth
      nearestDistance = distance
    }
    return nearest
  }
}
