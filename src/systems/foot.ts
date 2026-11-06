import type { CharacterDef, FootCommand } from '../core/characterTypes';

const EPSILON = 1e-6;

/** Pure: wanted ground velocity from WASD relative to the camera's look direction (yaw, 0 = +z). */
export function desiredVelocity(
  cmd: FootCommand,
  camYaw: number,
  def: Pick<CharacterDef, 'walkSpeed' | 'runSpeed'>,
): { vx: number; vz: number } {
  const fx = Math.sin(camYaw);
  const fz = Math.cos(camYaw);
  // Screen-right when looking along (fx, fz).
  const rx = -Math.cos(camYaw);
  const rz = Math.sin(camYaw);
  const mx = fx * cmd.fwd + rx * cmd.right;
  const mz = fz * cmd.fwd + rz * cmd.right;
  const len = Math.hypot(mx, mz);
  if (len < EPSILON) return { vx: 0, vz: 0 };
  const speed = cmd.run ? def.runSpeed : def.walkSpeed;
  return { vx: (mx / len) * speed, vz: (mz / len) * speed };
}
