import type { SignalDef, SignalPole } from '../../core/signalTypes';
import type { Part } from '../../core/townTypes';
import { junctionsOf } from '../SignalSystem';
import { box, cylinder, flat } from './parts';

/** Arms of a junction: direction away from the centre. */
const ARMS = [
  { ax: 0, az: 1 },
  { ax: 0, az: -1 },
  { ax: 1, az: 0 },
  { ax: -1, az: 0 },
] as const;

/**
 * Where each signal head stands and which way its traffic travels. Keep-left rules: a head
 * stands on the left of its approach, just before the junction.
 */
const HEADS = [
  { axis: 'z', dir: 1, sx: 1, sz: -1 },
  { axis: 'z', dir: -1, sx: -1, sz: 1 },
  { axis: 'x', dir: 1, sx: -1, sz: -1 },
  { axis: 'x', dir: -1, sx: 1, sz: 1 },
] as const;

/** Poles, housings and zebra crossings for every signalled junction. */
export function buildSignals(def: SignalDef): { parts: Part[]; poles: SignalPole[] } {
  const parts: Part[] = [];
  const poles: SignalPole[] = [];
  junctionsOf(def).forEach((j, index) => {
    for (const h of HEADS) {
      const x = j.x + h.sx * def.poleOffset;
      const z = j.z + h.sz * def.poleOffset;
      parts.push(cylinder(x, z, def.pole.width, def.pole.height, def.pole.color));
      const hs = def.housing;
      parts.push(box(x, z, hs.w, hs.h, hs.d, hs.color, false, hs.y - hs.h / 2));
      poles.push({ junction: index, axis: h.axis, dir: h.dir, x, z });
    }
    parts.push(...zebras(def, j.x, j.z));
  });
  return { parts, poles };
}

function zebras(def: SignalDef, jx: number, jz: number): Part[] {
  const zb = def.zebra;
  const parts: Part[] = [];
  const pitch = zb.stripeWidth + zb.stripeGap;
  for (const a of ARMS) {
    const cx = jx + a.ax * zb.center;
    const cz = jz + a.az * zb.center;
    for (let k = 0; k < zb.stripes; k++) {
      const across = (k - (zb.stripes - 1) / 2) * pitch;
      const alongZ = a.az !== 0;
      parts.push(
        flat(
          alongZ ? cx + across : cx,
          alongZ ? cz : cz + across,
          alongZ ? zb.stripeWidth : zb.depth,
          alongZ ? zb.depth : zb.stripeWidth,
          zb.lift,
          zb.thickness,
          zb.color,
        ),
      );
    }
  }
  return parts;
}
