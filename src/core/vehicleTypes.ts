export interface Handling {
  readonly maxSpeed: number;
  readonly reverseMax: number;
  readonly accel: number;
  readonly brake: number;
  readonly steerRate: number;
  readonly grip: number;
  readonly coastDrag: number;
  readonly airDrag: number;
  readonly handbrakeTurnBoost: number;
  readonly handbrakeDecel: number;
  readonly handbrakeGrip: number;
  readonly rainGripFactor: number;
  /** Speed (m/s) at which steering reaches full effect. */
  readonly steerFullSpeed: number;
  /** How much steering fades toward top speed (0..1). */
  readonly steerSpeedFade: number;
  /** How fast the steering input eases in (1/s). */
  readonly steerResponse: number;
}

export interface VehicleBody {
  readonly size: readonly number[];
  readonly color: number;
}

export interface VehicleDef {
  readonly handling: Handling;
  readonly body: VehicleBody;
}

export interface DriveInput {
  /** -1..1, +1 = left. */
  readonly steer: number;
  readonly thr: boolean;
  readonly brk: boolean;
  readonly hb: boolean;
}

export interface VehicleState {
  x: number;
  z: number;
  /** Heading in radians; 0 faces +z. */
  h: number;
  vx: number;
  vz: number;
  steer: number;
}
