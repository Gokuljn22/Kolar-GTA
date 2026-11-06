import type { PerspectiveCamera } from 'three';
import { wrapAngle } from '../core/math';
import { dragPitch, dragYaw, relax, type OrbitConfig } from '../core/orbit';
import { ChaseCamera, type ChaseConfig } from './ChaseCamera';

export type RigMode = 'driving' | 'walking';

export interface RigTarget {
  x: number;
  z: number;
  /** Vehicle heading (used in driving mode). */
  heading: number;
  speed: number;
  maxSpeed: number;
}

export interface Drag {
  dx: number;
  dy: number;
  active: boolean;
}

/**
 * Third-person camera for both modes. Dragging the mouse orbits it: behind a vehicle it
 * eases back after release; on foot the view stays where you leave it.
 */
export class CameraRig {
  private readonly chase: ChaseCamera;
  private mode: RigMode = 'driving';
  private yawOffset = 0;
  private footYaw = 0;
  private pitch = 0;
  /** Direction the camera looks (0 = +z). Use for camera-relative movement. */
  yaw = 0;

  constructor(
    camera: PerspectiveCamera,
    private readonly vehicleCfg: ChaseConfig,
    private readonly footCfg: ChaseConfig,
    private readonly orbit: OrbitConfig,
    vehicleMax: number,
  ) {
    this.chase = new ChaseCamera(camera, vehicleCfg, vehicleMax);
  }

  update(dt: number, mode: RigMode, t: RigTarget, drag: Drag): void {
    if (mode !== this.mode) this.switchMode(mode, t.heading);
    if (drag.dx !== 0 || drag.dy !== 0) {
      if (mode === 'walking') this.footYaw = dragYaw(this.footYaw, drag.dx, this.orbit);
      else this.yawOffset = dragYaw(this.yawOffset, drag.dx, this.orbit);
      this.pitch = dragPitch(this.pitch, drag.dy, this.orbit);
    } else if (!drag.active && mode === 'driving') {
      this.yawOffset = relax(this.yawOffset, dt, this.orbit.returnRate);
      this.pitch = relax(this.pitch, dt, this.orbit.returnRate);
    }
    this.yaw = mode === 'walking' ? this.footYaw : t.heading + this.yawOffset;
    this.chase.setProfile(mode === 'walking' ? this.footCfg : this.vehicleCfg, t.maxSpeed);
    this.chase.update(dt, t.x, t.z, this.yaw, t.speed, this.pitch * this.orbit.pitchHeight);
  }

  snap(): void {
    this.chase.snap();
    this.yawOffset = 0;
    this.pitch = 0;
  }

  dispose(): void {
    this.chase.dispose();
  }

  /** Keep the view where it was when switching between modes. */
  private switchMode(mode: RigMode, heading: number): void {
    if (mode === 'walking') this.footYaw = heading + this.yawOffset;
    else this.yawOffset = wrapAngle(this.footYaw - heading);
    this.mode = mode;
  }
}
