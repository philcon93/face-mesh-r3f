const UPPER_LIP = 13
const LOWER_LIP = 14

/** Where the mouth is in world space, and whether it is open. Updated by the face tracker. */
export class Mouth {
  x = 0
  y = 0
  open = false
  /** `jawOpen` score, from 0 to 1, that counts as open. Talking mostly stays below 0.4. */
  openScore = 0.4

  update(positions: Float32Array, jawOpen: number) {
    this.x = (positions[UPPER_LIP * 3] + positions[LOWER_LIP * 3]) / 2
    this.y = (positions[UPPER_LIP * 3 + 1] + positions[LOWER_LIP * 3 + 1]) / 2
    this.open = jawOpen > this.openScore
  }

  lose() {
    this.open = false
  }
}
