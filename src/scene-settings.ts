export const FLOOR_Y = -1.4

export interface Tuning {
  /** Downward acceleration, in world units per second squared. */
  gravity: number
  /** Fast enough to throw above the view, slow enough to come back down promptly. */
  maxThrowSpeed: number
  /** Extra reach per unit of object speed, so moving objects can be caught. */
  catchReach: number
}

export const DEFAULT_TUNING: Tuning = { gravity: 9.81, maxThrowSpeed: 9, catchReach: 0.06 }
