import type { CharacterDef, FootCommand } from '../core/characterTypes';
import { clamp, turnToward } from '../core/math';
import type { Aabb, Placement } from '../core/townTypes';
import { pushOutCircle } from './collision';
import { desiredVelocity } from './foot';

const MOVING = 0.01;

export interface FootPose {
  x: number;
  y: number;
  z: number;
  h: number;
  speed: number;
  grounded: boolean;
}

/** The player on foot: camera-relative movement, turning, jumping and wall collisions. */
export class FootSystem {
  x = 0;
  y = 0;
  z = 0;
  /** Facing (0 = +z). */
  h = 0;
  speed = 0;
  private vx = 0;
  private vz = 0;
  private vy = 0;

  constructor(private readonly def: CharacterDef) {}

  place(p: Placement): void {
    this.x = p.x;
    this.z = p.z;
    this.h = p.h;
    this.y = 0;
    this.vx = this.vz = this.vy = 0;
    this.speed = 0;
  }

  update(dt: number, cmd: FootCommand, camYaw: number, boxes: readonly (readonly Aabb[])[]): void {
    const d = this.def;
    const want = desiredVelocity(cmd, camYaw, d);
    const ease = clamp(d.acceleration * dt, 0, 1);
    this.vx += (want.vx - this.vx) * ease;
    this.vz += (want.vz - this.vz) * ease;
    this.speed = Math.hypot(this.vx, this.vz);
    if (Math.hypot(want.vx, want.vz) > MOVING) {
      this.h = turnToward(this.h, Math.atan2(want.vx, want.vz), d.turnRate * dt);
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    if (this.y <= 0 && cmd.jump) this.vy = d.jumpSpeed;
    this.vy -= d.gravity * dt;
    this.y += this.vy * dt;
    if (this.y <= 0) {
      this.y = 0;
      this.vy = 0;
    }
    pushOutCircle(this, d.radius, boxes);
  }

  pose(): FootPose {
    return { x: this.x, y: this.y, z: this.z, h: this.h, speed: this.speed, grounded: this.y <= 0 };
  }

  dispose(): void {
    this.speed = 0;
  }
}
