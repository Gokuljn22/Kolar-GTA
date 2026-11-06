import { clamp, DEG_TO_RAD } from './math';

export interface OrbitConfig {
  /** Radians of turn per mouse pixel, before the sensitivity setting. */
  readonly yawSens: number;
  readonly pitchSens: number;
  readonly pitchMinDeg: number;
  readonly pitchMaxDeg: number;
  /** How fast the view eases back behind a vehicle (1/s). */
  readonly returnRate: number;
  /** Seconds the mouse must be still before the vehicle camera returns. */
  readonly idleSeconds: number;
  readonly zoomMin: number;
  readonly zoomMax: number;
  /** Zoom change per wheel delta unit. */
  readonly zoomPerWheel: number;
}

/** Moving the mouse right turns the view right (yaw is measured toward +x, so it decreases). */
export const lookYaw = (yaw: number, dx: number, c: OrbitConfig, sensitivity: number): number =>
  yaw - dx * c.yawSens * sensitivity;

/**
 * Pitch is the camera's elevation angle. Mouse up lowers the camera (you look up), mouse down
 * raises it; `invertY` flips that. Clamped to the configured range.
 */
export const lookPitch = (
  pitch: number,
  dy: number,
  c: OrbitConfig,
  sensitivity: number,
  invertY: boolean,
): number =>
  clamp(
    pitch + (invertY ? -dy : dy) * c.pitchSens * sensitivity,
    c.pitchMinDeg * DEG_TO_RAD,
    c.pitchMaxDeg * DEG_TO_RAD,
  );

/** Scrolling down zooms out, up zooms in. */
export const zoomBy = (zoom: number, wheel: number, c: OrbitConfig): number =>
  clamp(zoom + wheel * c.zoomPerWheel, c.zoomMin, c.zoomMax);

/** Ease a value toward zero, frame-rate independent. */
export const relax = (v: number, dt: number, rate: number): number => v * Math.exp(-rate * dt);
