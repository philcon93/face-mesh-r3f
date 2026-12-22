const UPPER_LIP = 13
const LOWER_LIP = 14

/** `jawOpen` score, from 0 to 1, that counts as an open mouth. Talking mostly stays below it. */
const OPEN_SCORE = 0.4

/** Where the mouth is in world space, and whether it is open. Updated by the face tracker. */
export class Mouth {
  x = 0
  y = 0
  open = false

  update(positions: Float32Array, jawOpen: number) {
    this.x = (positions[UPPER_LIP * 3] + positions[LOWER_LIP * 3]) / 2
    this.y = (positions[UPPER_LIP * 3 + 1] + positions[LOWER_LIP * 3 + 1]) / 2
    this.open = jawOpen > OPEN_SCORE
  }

  lose() {
    this.open = false
  }
}
