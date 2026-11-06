import type { RiderDef } from './humanoidTypes';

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

/** Vehicle collision: circles along the heading axis. */
export interface CollisionShape {
  readonly radius: number;
  /** Circle centres, metres along the heading from the vehicle origin. */
  readonly offsets: readonly number[];
  /** 0 = dead stop, 1 = perfect bounce. */
  readonly restitution: number;
}

export interface ModelPart {
  readonly size: readonly number[];
  readonly pos: readonly number[];
  readonly color: string;
}

export interface WheelSet {
  readonly radius: number;
  readonly width: number;
  readonly color: string;
  readonly positions: readonly (readonly number[])[];
}

export interface VehicleModelDef {
  readonly parts: readonly ModelPart[];
  readonly wheels: readonly WheelSet[];
}

export interface VehicleDef {
  readonly id: string;
  readonly name: string;
  /** Footprint used for parked-vehicle obstacles. */
  readonly size: { readonly length: number; readonly width: number };
  /** Distance (m) to the side where the character appears when getting out. */
  readonly exitOffset: number;
  /** Only vehicles with a crate rack can load tomatoes. */
  readonly carriesCrates: boolean;
  /** Lean into turns (mopeds). */
  readonly lean?: { readonly max: number; readonly rate: number };
  /** A person drawn on the vehicle while it is driven. */
  readonly rider?: RiderDef;
  readonly handling: Handling;
  readonly collision: CollisionShape;
  readonly model: VehicleModelDef;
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

export interface FleetDef {
  readonly vehicles: readonly {
    readonly id: string;
    readonly x?: number;
    readonly z?: number;
    readonly headingDeg?: number;
  }[];
}
