import { lerp } from '../core/math';
import type { Aabb, Placement } from '../core/townTypes';
import type { CollisionShape, DriveInput, Handling, VehicleState } from '../core/vehicleTypes';
import { collideVehicle } from './collision';
import { drive } from './drive';

export interface VehiclePose {
  x: number;
  z: number;
  h: number;
  speed: number;
  /** Steering -1..1 (+1 = left), for leaning. */
  steer: number;
}

/** Owns one drivable vehicle's physics state, with previous state for interpolation. */
export class VehicleSystem {
  private state: VehicleState;
  private prev: { x: number; z: number; h: number };
  rain = false;

  constructor(
    private readonly handling: Handling,
    private readonly shape: CollisionShape,
    private readonly start: Placement,
  ) {
    this.state = this.freshState();
    this.prev = { x: start.x, z: start.z, h: start.h };
  }

  /** Advance one fixed step. Returns the hardest impact speed this step (0 = none). */
  update(dt: number, input: DriveInput, colliders: readonly Aabb[]): number {
    this.prev = { x: this.state.x, z: this.state.z, h: this.state.h };
    drive(this.state, input, dt, this.handling, this.rain);
    return collideVehicle(this.state, this.shape, colliders);
  }

  /** Put the vehicle at rest at a new place. */
  teleport(p: Placement): void {
    this.state = { x: p.x, z: p.z, h: p.h, vx: 0, vz: 0, steer: 0 };
    this.prev = { x: p.x, z: p.z, h: p.h };
  }

  /** Bounce off extra (moving) colliders. Returns the hardest impact speed. */
  collide(colliders: readonly Aabb[]): number {
    return collideVehicle(this.state, this.shape, colliders);
  }

  /** Latest simulated pose (no interpolation). */
  current(): VehiclePose {
    return this.pose(1);
  }

  pose(alpha: number): VehiclePose {
    const s = this.state;
    return {
      x: lerp(this.prev.x, s.x, alpha),
      z: lerp(this.prev.z, s.z, alpha),
      h: lerp(this.prev.h, s.h, alpha),
      speed: Math.hypot(s.vx, s.vz),
      steer: s.steer,
    };
  }

  dispose(): void {
    this.state = this.freshState();
  }

  private freshState(): VehicleState {
    return { x: this.start.x, z: this.start.z, h: this.start.h, vx: 0, vz: 0, steer: 0 };
  }
}
