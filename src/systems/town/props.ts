import type { Part, PlacedProp, PropsDef } from '../../core/townTypes';
import { box, cylinder } from './parts';

const HALF = 0.5;

/** Unit vector a prop faces (rot 0 = +z, PI/2 = +x). Props face one of the four directions. */
export const facingOf = (rot: number): { x: number; z: number } => ({
  x: Math.round(Math.sin(rot)),
  z: Math.round(Math.cos(rot)),
});

/** A box of `along` (across the facing direction) by `depth` (along it), as axis-aligned width and depth. */
function oriented(rot: number, across: number, depth: number): { w: number; d: number } {
  return facingOf(rot).x !== 0 ? { w: depth, d: across } : { w: across, d: depth };
}

function bench(p: PlacedProp, b: PropsDef['bench']): Part[] {
  const f = facingOf(p.rot);
  const seat = oriented(p.rot, b.w, b.d);
  const back = oriented(p.rot, b.w, 0.08);
  const leg = oriented(p.rot, 0.08, b.d * 0.8);
  const behind = { x: -f.x * (b.d * HALF), z: -f.z * (b.d * HALF) };
  const along = { x: f.z, z: f.x }; // direction across the facing
  const parts: Part[] = [
    box(p.x, p.z, seat.w, b.seatT, seat.d, b.color, false, b.seatH - b.seatT),
    box(p.x + behind.x, p.z + behind.z, back.w, b.backH, back.d, b.color, false, b.seatH),
  ];
  for (const s of [-1, 1]) {
    const o = (b.w * HALF - 0.12) * s;
    parts.push(
      box(p.x + along.x * o, p.z + along.z * o, leg.w, b.seatH - b.seatT, leg.d, b.legColor, false),
    );
  }
  return parts;
}

function chaiStall(p: PlacedProp, c: PropsDef['chai']): Part[] {
  const f = facingOf(p.rot);
  const counter = oriented(p.rot, c.counter.d, c.counter.w);
  const canopy = oriented(p.rot, c.canopy.d, c.canopy.w);
  return [
    box(p.x, p.z, counter.w, c.counter.h, counter.d, c.counter.color),
    cylinder(p.x, p.z, c.kettle.d, c.kettle.h, c.kettle.color, false, c.counter.h),
    box(
      p.x + f.x * 0.6,
      p.z + f.z * 0.6,
      canopy.w,
      c.canopy.h,
      canopy.d,
      c.canopy.color,
      false,
      c.canopy.y,
    ),
  ];
}

function pitch(pt: PropsDef['pitch']): Part[] {
  const parts: Part[] = [];
  for (const end of [-1, 1]) {
    for (let k = -1; k <= 1; k++) {
      parts.push(
        cylinder(
          pt.x + end * pt.length * HALF,
          pt.z + k * pt.stump.gap,
          pt.stump.d,
          pt.stump.h,
          pt.stump.color,
          false,
        ),
      );
    }
  }
  return parts;
}

/** Benches, chai stalls and the cricket pitch. Only the chai counters are solid. */
export function buildProps(props: PropsDef): Part[] {
  return [
    ...props.benches.flatMap((b) => bench(b, props.bench)),
    ...props.chaiStalls.flatMap((c) => chaiStall(c, props.chai)),
    ...pitch(props.pitch),
  ];
}

/** Where `count` people line up in front of a chai stall (side by side, facing the counter). */
export function chaiSlots(
  stall: PlacedProp,
  c: PropsDef['chai'],
  count: number,
): { x: number; z: number; facing: number }[] {
  const f = facingOf(stall.rot);
  const across = { x: f.z, z: f.x };
  const reach = c.counter.w * HALF + c.standOff;
  return Array.from({ length: count }, (_, i) => {
    const offset = (i - (count - 1) * HALF) * c.spacing;
    return {
      x: stall.x + f.x * reach + across.x * offset,
      z: stall.z + f.z * reach + across.z * offset,
      facing: stall.rot + Math.PI,
    };
  });
}
