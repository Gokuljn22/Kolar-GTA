export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Frame-rate independent smoothing factor: 0..1 for rate k (1/s) and dt (s). */
export const smoothFactor = (k: number, dt: number): number => 1 - Math.exp(-k * dt);
export const DEG_TO_RAD = Math.PI / 180;
/** Heading (0 faces +z) that points from the origin toward (dx, dz). */
export const bearing = (dx: number, dz: number): number => Math.atan2(dx, dz);
