import type { PerspectiveCamera } from 'three';
import { wrapAngle } from '../core/math';
import { lookPitch, lookYaw, relax, zoomBy, type OrbitConfig } from '../core/orbit';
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

/** Mouse movement and wheel scroll since the last frame. */
export interface Look {
  dx: number;
  dy: number;
  wheel: number;
}

export interface LookSettings {
  sensitivity: number;
  invertY: boolean;
}

/**
 * Third-person camera for both modes, steered by the mouse. On foot the view stays where you
 * point it. In a vehicle it returns behind the vehicle after the mouse has been still a while.
 * The wheel zooms.
 */
export class CameraRig {
  private readonly chase: ChaseCamera;
  private mode: RigMode = 'driving';
  private yawOffset = 0;
  private footYaw = 0;
  private pitch = 0;
  private zoom = 1;
  private idle = 0;
  /** Direction the camera looks (0 = +z). Use for camera-relative movement. */
  yaw = 0;

  constructor(
    camera: PerspectiveCamera,
    private readonly vehicleCfg: ChaseConfig,
    private readonly footCfg: ChaseConfig,
    private readonly orbit: OrbitConfig,
    vehicleMax: number,
    private readonly settings: LookSettings,
  ) {
    this.chase = new ChaseCamera(camera, vehicleCfg, vehicleMax);
  }

  /** Current view angles and zoom (radians, multiplier). */
  get state(): { yawOffset: number; footYaw: number; pitch: number; zoom: number } {
    return { yawOffset: this.yawOffset, footYaw: this.footYaw, pitch: this.pitch, zoom: this.zoom };
  }

  update(dt: number, mode: RigMode, t: RigTarget, look: Look): void {
    if (mode !== this.mode) this.switchMode(mode, t.heading);
    const o = this.orbit;
    const s = this.settings;
    if (look.dx !== 0 || look.dy !== 0) {
      this.idle = 0;
      if (mode === 'walking') this.footYaw = lookYaw(this.footYaw, look.dx, o, s.sensitivity);
      else this.yawOffset = lookYaw(this.yawOffset, look.dx, o, s.sensitivity);
      this.pitch = lookPitch(this.pitch, look.dy, o, s.sensitivity, s.invertY);
    } else {
      this.idle += dt;
    }
    if (look.wheel !== 0) this.zoom = zoomBy(this.zoom, look.wheel, o);
    if (mode === 'driving' && this.idle > o.idleSeconds) {
      this.yawOffset = relax(this.yawOffset, dt, o.returnRate);
      this.pitch = relax(this.pitch, dt, o.returnRate);
    }
    this.yaw = mode === 'walking' ? this.footYaw : t.heading + this.yawOffset;
    this.chase.setProfile(mode === 'walking' ? this.footCfg : this.vehicleCfg, t.maxSpeed);
    this.chase.update(dt, t.x, t.z, this.yaw, t.speed, this.pitch, this.zoom);
  }

  snap(): void {
    this.chase.snap();
    this.yawOffset = 0;
    this.pitch = 0;
    this.idle = 0;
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
