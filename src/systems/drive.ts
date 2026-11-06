import { clamp } from '../core/math';
import type { DriveInput, Handling, VehicleState } from '../core/vehicleTypes';

/** Advance one vehicle by dt seconds. Pure: mutates only `v`. */
export function drive(
  v: VehicleState,
  inp: DriveInput,
  dt: number,
  H: Handling,
  rain: boolean,
): void {
  v.steer += (inp.steer - v.steer) * Math.min(1, H.steerResponse * dt);

  let dx = Math.sin(v.h);
  let dz = Math.cos(v.h);
  let f = v.vx * dx + v.vz * dz;
  const sf =
    clamp(Math.abs(f) / H.steerFullSpeed, 0, 1) *
    (1 - H.steerSpeedFade * (Math.abs(f) / H.maxSpeed));
  v.h += v.steer * H.steerRate * sf * Math.sign(f || 1) * (inp.hb ? H.handbrakeTurnBoost : 1) * dt;

  dx = Math.sin(v.h);
  dz = Math.cos(v.h);
  const lx = Math.cos(v.h);
  const lz = -Math.sin(v.h);
  f = v.vx * dx + v.vz * dz;
  let lat = v.vx * lx + v.vz * lz;

  if (inp.thr) f += H.accel * dt * (f < 0 ? 2 : 1);
  else if (inp.brk) f -= f > 0.5 ? H.brake * dt : H.accel * 0.6 * dt;
  else f -= Math.sign(f) * Math.min(Math.abs(f), H.coastDrag * dt);
  if (inp.hb) f -= Math.sign(f) * Math.min(Math.abs(f), H.handbrakeDecel * dt);
  f -= f * Math.abs(f) * H.airDrag * dt;
  f = clamp(f, -H.reverseMax, H.maxSpeed);

  const grip = inp.hb ? H.handbrakeGrip : H.grip * (rain ? H.rainGripFactor : 1);
  lat *= Math.exp(-grip * dt);

  v.vx = f * dx + lat * lx;
  v.vz = f * dz + lat * lz;
  v.x += v.vx * dt;
  v.z += v.vz * dt;
}
