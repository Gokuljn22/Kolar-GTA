import type { Look } from './humanoidTypes';

export interface CharacterDef {
  walkSpeed: number;
  runSpeed: number;
  /** How fast velocity eases toward the wanted velocity (1/s). */
  acceleration: number;
  /** Max turn rate toward the movement direction (rad/s). */
  turnRate: number;
  jumpSpeed: number;
  gravity: number;
  radius: number;
  /** Max distance (m) to a vehicle to get in. */
  enterRange: number;
  /** Must be slower than this (m/s) to get out. */
  exitMaxSpeed: number;
  camera: {
    baseFov: number;
    maxFov: number;
    distance: number;
    height: number;
    lookHeight: number;
    followRate: number;
  };
  look: Look;
  anim: {
    /** Slower than this (m/s) the character stands. */
    idleBelow: number;
    /** Faster than this (m/s) the character runs instead of walking. */
    runAbove: number;
    /** Most the head turns toward the camera (radians), and how much of the camera angle it follows. */
    headTurnMax: number;
    headTurnShare: number;
  };
}

export interface FootCommand {
  /** -1 back, 0, +1 forward. */
  fwd: number;
  /** -1 left, 0, +1 right. */
  right: number;
  run: boolean;
  jump: boolean;
}
