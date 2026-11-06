import { lerp } from '../core/math';
import type { DriveInput, Handling, VehicleState } from '../core/vehicleTypes';
import { drive } from './drive';

export interface VehiclePose {
  x: number;
  z: number;
  h: number;
  speed: number;
}

/** Owns one drivable vehicle's physics state, with previous state for interpolation. */
export class VehicleSystem {
  private state: VehicleState = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0 };
  private prev = { x: 0, z: 0, h: 0 };
  rain = false;

  constructor(private readonly handling: Handling) {}

  update(dt: number, input: DriveInput): void {
    this.prev = { x: this.state.x, z: this.state.z, h: this.state.h };
    drive(this.state, input, dt, this.handling, this.rain);
  }

  pose(alpha: number): VehiclePose {
    const s = this.state;
    return {
      x: lerp(this.prev.x, s.x, alpha),
      z: lerp(this.prev.z, s.z, alpha),
      h: lerp(this.prev.h, s.h, alpha),
      speed: Math.hypot(s.vx, s.vz),
    };
  }

  dispose(): void {
    this.state = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0 };
  }
}
