import { clamp } from './math';

export interface OrbitConfig {
  readonly yawSens: number;
  readonly pitchSens: number;
  readonly pitchMin: number;
  readonly pitchMax: number;
  /** Extra camera height (m) per unit of pitch. */
  readonly pitchHeight: number;
  /** How fast the view eases back behind the vehicle (1/s). */
  readonly returnRate: number;
}

/** Dragging right turns the view right (yaw measured toward +x, so it decreases). */
export const dragYaw = (yaw: number, dx: number, c: OrbitConfig): number => yaw - dx * c.yawSens;

export const dragPitch = (pitch: number, dy: number, c: OrbitConfig): number =>
  clamp(pitch + dy * c.pitchSens, c.pitchMin, c.pitchMax);

/** Ease a value toward zero, frame-rate independent. */
export const relax = (v: number, dt: number, rate: number): number => v * Math.exp(-rate * dt);
