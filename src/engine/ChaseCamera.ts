import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, lerp, smoothFactor } from '../core/math';

export interface ChaseConfig {
  readonly baseFov: number;
  readonly maxFov: number;
  readonly distance: number;
  readonly height: number;
  readonly lookHeight: number;
  readonly followRate: number;
}

/** Pure: FOV widens with speed. */
export const fovForSpeed = (speed: number, maxSpeed: number, base: number, max: number): number =>
  lerp(base, max, clamp(speed / maxSpeed, 0, 1));

/** The camera never goes below this height (m), so it stays above the ground. */
const MIN_CAMERA_HEIGHT = 0.6;

export class ChaseCamera {
  private readonly target = new Vector3();
  private readonly look = new Vector3();
  private initialised = false;

  constructor(
    private readonly camera: PerspectiveCamera,
    private config: ChaseConfig,
    private maxSpeed: number,
  ) {}

  /** Swap camera distances/FOV, e.g. between vehicle and on-foot views. */
  setProfile(config: ChaseConfig, maxSpeed: number): void {
    this.config = config;
    this.maxSpeed = maxSpeed;
  }

  /**
   * `yaw` is the direction the camera looks (0 = +z). `pitch` (radians) swings the camera up
   * over the target, and `zoom` scales how far it sits from it.
   */
  update(dt: number, x: number, z: number, yaw: number, speed: number, pitch = 0, zoom = 1): void {
    const c = this.config;
    const distance = c.distance * zoom;
    const flat = distance * Math.cos(pitch);
    this.target.set(
      x - Math.sin(yaw) * flat,
      Math.max(MIN_CAMERA_HEIGHT, c.height * zoom + distance * Math.sin(pitch)),
      z - Math.cos(yaw) * flat,
    );
    if (this.initialised) this.camera.position.lerp(this.target, smoothFactor(c.followRate, dt));
    else {
      this.camera.position.copy(this.target);
      this.initialised = true;
    }
    this.look.set(x, c.lookHeight, z);
    this.camera.lookAt(this.look);
    const fov = fovForSpeed(speed, this.maxSpeed, c.baseFov, c.maxFov);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Jump straight to the follow position on the next update. */
  snap(): void {
    this.initialised = false;
  }

  dispose(): void {
    this.initialised = false;
  }
}
