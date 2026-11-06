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
  swing: { amplitude: number; strideRate: number; armFactor: number };
  camera: {
    baseFov: number;
    maxFov: number;
    distance: number;
    height: number;
    lookHeight: number;
    followRate: number;
  };
  body: {
    legH: number;
    legW: number;
    legD: number;
    legX: number;
    torsoH: number;
    torsoW: number;
    torsoD: number;
    armH: number;
    armW: number;
    armD: number;
    armX: number;
    headS: number;
    skin: string;
    shirt: string;
    pants: string;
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
