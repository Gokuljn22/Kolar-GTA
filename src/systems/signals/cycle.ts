import type { Light, SignalDef } from '../../core/signalTypes';

export interface Phase {
  /** Light for traffic travelling along z. */
  z: Light;
  /** Light for traffic travelling along x. */
  x: Light;
}

export const cycleLength = (c: SignalDef['cycle']): number =>
  c.zGreen + c.yellow + c.xGreen + c.yellow;

/**
 * Pure: lights at time `t` seconds. One cycle = z green, z yellow, x green, x yellow
 * (7 + 2 + 7 + 2 = 18 s with the default data). `offset` shifts a junction in time.
 */
export function phaseAt(c: SignalDef['cycle'], t: number, offset: number): Phase {
  const length = cycleLength(c);
  const m = (((t + offset) % length) + length) % length;
  if (m < c.zGreen) return { z: 'green', x: 'red' };
  if (m < c.zGreen + c.yellow) return { z: 'yellow', x: 'red' };
  if (m < c.zGreen + c.yellow + c.xGreen) return { z: 'red', x: 'green' };
  return { z: 'red', x: 'yellow' };
}

/** Pure: seconds of red left for traffic along `axis` (0 when it is not red). */
export function redLeft(c: SignalDef['cycle'], t: number, offset: number, axis: 'x' | 'z'): number {
  const length = cycleLength(c);
  const m = (((t + offset) % length) + length) % length;
  // Traffic along x is stopped for the first zGreen + yellow seconds, traffic along z for the rest.
  const redStart = c.zGreen + c.yellow;
  if (axis === 'x') return m < redStart ? redStart - m : 0;
  return m >= redStart ? length - m : 0;
}
