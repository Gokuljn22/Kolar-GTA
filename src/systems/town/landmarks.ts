import { mulberry32, pick } from '../../core/rng';
import type {
  BusStandDef,
  DhabaDef,
  MarketDef,
  ParkDef,
  Part,
  PlazaDef,
  TempleDef,
} from '../../core/townTypes';
import { box, cone, cylinder, flat } from './parts';

const centred = (i: number, count: number): number => i - (count - 1) / 2;

function plaza(x: number, z: number, p: PlazaDef): Part {
  return flat(x, z, p.w, p.d, 0, p.height, p.color);
}

/** Tomato market: ring of stalls around an open centre. */
export function buildMarket(m: MarketDef): Part[] {
  const s = m.stalls;
  const parts: Part[] = [plaza(m.x, m.z, m.plaza)];
  const sides = [
    { dx: 0, dz: -s.inset, swap: false },
    { dx: 0, dz: s.inset, swap: false },
    { dx: -s.inset, dz: 0, swap: true },
    { dx: s.inset, dz: 0, swap: true },
  ];
  let n = 0;
  for (const side of sides) {
    for (let i = 0; i < s.perSide; i++) {
      const along = centred(i, s.perSide) * s.spacing;
      const x = m.x + side.dx + (side.swap ? 0 : along);
      const z = m.z + side.dz + (side.swap ? along : 0);
      const w = side.swap ? s.d : s.w;
      const d = side.swap ? s.w : s.d;
      parts.push(box(x, z, w, s.h, d, s.tableColor));
      parts.push(
        box(
          x,
          z,
          w - s.tomatoMargin,
          s.tomatoHeight,
          d - s.tomatoMargin,
          s.tomatoColor,
          false,
          s.h,
        ),
      );
      parts.push(
        box(
          x,
          z,
          w + s.awningOverhang * 2,
          s.awningThickness,
          d + s.awningOverhang * 2,
          s.awningColors[n % s.awningColors.length] as string,
          false,
          s.awningHeight,
        ),
      );
      n++;
    }
  }
  return parts;
}

/** Bus stand: shelter with four pillars and a row of parked buses. */
export function buildBusStand(b: BusStandDef): Part[] {
  const sh = b.shelter;
  const parts: Part[] = [plaza(b.x, b.z, b.plaza)];
  const sz = b.z + sh.offsetZ;
  for (const sx of [-1, 1]) {
    for (const szOff of [-1, 1]) {
      parts.push(
        box(
          b.x + (sx * (sh.w - sh.pillar)) / 2,
          sz + (szOff * (sh.d - sh.pillar)) / 2,
          sh.pillar,
          sh.h,
          sh.pillar,
          sh.color,
        ),
      );
    }
  }
  parts.push(box(b.x, sz, sh.w, sh.roofThickness, sh.d, sh.roofColor, false, sh.h));

  const bu = b.buses;
  for (let i = 0; i < bu.count; i++) {
    const x = b.x + centred(i, bu.count) * bu.spacing;
    const z = b.z + bu.offsetZ;
    parts.push(box(x, z, bu.w, bu.h, bu.d, bu.colors[i % bu.colors.length] as string));
    // Window band, slightly proud of the body so it reads as glass.
    parts.push(box(x, z, bu.w + 0.1, bu.glassHeight, bu.d + 0.1, bu.glassColor, false, bu.glassY));
  }
  return parts;
}

/** Temple: hall plus a stepped gopuram tower topped with a gold finial. */
export function buildTemple(t: TempleDef): Part[] {
  const parts: Part[] = [plaza(t.x, t.z, t.plaza)];
  const h = t.hall;
  const hz = t.z + h.offsetZ;
  parts.push(box(t.x, hz, h.w, h.h, h.d, h.color));
  parts.push(box(t.x, hz, h.w + 0.6, h.roofThickness, h.d + 0.6, h.roofColor, false, h.h));

  const tw = t.tower;
  const tz = t.z + tw.offsetZ;
  let width = tw.baseW;
  let y = 0;
  for (let i = 0; i < tw.tiers; i++) {
    parts.push(
      box(t.x, tz, width, tw.tierH, width, tw.colors[i % tw.colors.length] as string, i === 0, y),
    );
    y += tw.tierH;
    width *= tw.shrink;
  }
  parts.push(cone(t.x, tz, tw.topD, tw.topH, tw.topColor, false, y));
  return parts;
}

/** Park: lawn, crossing paths and a jittered grid of trees. */
export function buildPark(p: ParkDef, seed: number): Part[] {
  const rng = mulberry32(seed);
  const parts: Part[] = [plaza(p.x, p.z, p.plaza)];
  const y0 = p.plaza.height;
  parts.push(flat(p.x, p.z, p.path.width, p.plaza.d, y0, p.path.thickness, p.path.color));
  parts.push(flat(p.x, p.z, p.plaza.w, p.path.width, y0, p.path.thickness, p.path.color));
  const t = p.trees;
  for (let i = 0; i < t.grid; i++) {
    for (let j = 0; j < t.grid; j++) {
      const x = p.x + centred(i, t.grid) * t.spacing + (rng() - 0.5) * 2 * t.jitter;
      const z = p.z + centred(j, t.grid) * t.spacing + (rng() - 0.5) * 2 * t.jitter;
      parts.push(cylinder(x, z, t.trunkD, t.trunkH, t.trunkColor));
      parts.push(cone(x, z, t.crownD, t.crownH, pick(rng, t.crownColors), false, t.trunkH));
    }
  }
  return parts;
}

/** Dhaba: roadside eatery with charpoy beds and a parked truck. */
export function buildDhaba(d: DhabaDef): Part[] {
  const parts: Part[] = [plaza(d.x, d.z, d.plaza)];
  const b = d.building;
  const bz = d.z + b.offsetZ;
  parts.push(box(d.x, bz, b.w, b.h, b.d, b.color));
  parts.push(box(d.x, bz, b.w + 0.6, b.roofThickness, b.d + 0.6, b.roofColor, false, b.h));

  const c = d.charpoys;
  for (let i = 0; i < c.count; i++) {
    parts.push(box(d.x + centred(i, c.count) * c.spacing, d.z + c.offsetZ, c.w, c.h, c.d, c.color));
  }

  const t = d.truck;
  const tx = d.x + t.offsetX;
  parts.push(box(tx, d.z, t.w, t.h, t.d, t.color));
  parts.push(box(tx, d.z + t.d / 2 - t.cabD / 2, t.w, t.cabH, t.cabD, t.cabColor));
  return parts;
}
