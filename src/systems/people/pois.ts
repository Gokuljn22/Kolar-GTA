import { mulberry32 } from '../../core/rng';
import type { MarketDef } from '../../core/landmarkTypes';
import type { TownDef, TownLayout } from '../../core/townTypes';
import { chaiSlots } from '../town/props';

export type PoiKind =
  'bench' | 'stallCustomer' | 'stallVendor' | 'temple' | 'busWait' | 'chai' | 'park' | 'pitch';

/** A place people go to. `taken` is the id of the person using it, so two never pick the same spot. */
export interface Poi {
  id: number;
  kind: PoiKind;
  x: number;
  z: number;
  /** Direction to face once there (0 = +z). */
  facing: number;
  /** chai: which stall; pitch: batter 0, bowler 1, fielders 2 and 3. */
  group: number;
  taken: number | null;
}

const HALF = 0.5;
const SIDES = [
  { dx: 0, dz: -1, swap: false },
  { dx: 0, dz: 1, swap: false },
  { dx: -1, dz: 0, swap: true },
  { dx: 1, dz: 0, swap: true },
] as const;

/** Customer facing is toward the stall; vendors face the opposite way. */
export interface StallSpot {
  x: number;
  z: number;
  customer: { x: number; z: number; facing: number };
  vendor: { x: number; z: number; facing: number };
}

/** Pure: where the market stalls are (same maths as the town builder) and where people stand at them. */
export function stallLayout(m: MarketDef): StallSpot[] {
  const s = m.stalls;
  const out: StallSpot[] = [];
  const step = s.spacing;
  for (const side of SIDES) {
    for (let i = 0; i < s.perSide; i++) {
      const along = (i - (s.perSide - 1) * HALF) * step;
      const x = m.x + side.dx * s.inset + (side.swap ? 0 : along);
      const z = m.z + side.dz * s.inset + (side.swap ? along : 0);
      // `side.dz/dx` points from the centre to the stall, so customers stand on the centre side.
      const inx = -side.dx;
      const inz = -side.dz;
      const reach = s.d * HALF + 1.1;
      out.push({
        x,
        z,
        customer: { x: x + inx * reach, z: z + inz * reach, facing: Math.atan2(-inx, -inz) },
        vendor: { x: x - inx * reach, z: z - inz * reach, facing: Math.atan2(inx, inz) },
      });
    }
  }
  return out;
}

/** All the places people can go, built from the town data and its layout. */
export class PoiSet {
  readonly all: Poi[] = [];

  constructor(def: TownDef, layout: TownLayout) {
    const lm = def.landmarks;
    const add = (kind: PoiKind, x: number, z: number, facing: number, group = 0): void => {
      this.all.push({ id: this.all.length, kind, x, z, facing, group, taken: null });
    };

    for (const b of def.props.benches) add('bench', b.x, b.z, b.rot);

    for (const st of stallLayout(lm.market)) {
      add('stallCustomer', st.customer.x, st.customer.z, st.customer.facing);
      add('stallVendor', st.vendor.x, st.vendor.z, st.vendor.facing);
    }

    const t = lm.temple;
    const tower = t.z + t.tower.offsetZ;
    const prayZ = tower + t.tower.baseW * HALF + 2.5;
    for (let i = -2; i <= 2; i++) add('temple', t.x + i * 2.5, prayZ, Math.PI);

    const bus = lm.busStand;
    const shelterZ = bus.z + bus.shelter.offsetZ;
    for (let i = -3; i <= 3; i++) {
      add('busWait', bus.x + i * 2.2, shelterZ - bus.shelter.d * HALF - 1.2, Math.PI);
    }

    def.props.chaiStalls.forEach((stall, g) => {
      for (const s of chaiSlots(stall, def.props.chai, 4)) add('chai', s.x, s.z, s.facing, g);
    });

    const p = def.props.pitch;
    const half = p.length * HALF;
    add('pitch', p.x - half - 0.9, p.z, Math.PI / 2, 0);
    add('pitch', p.x + half + 1.2, p.z, -Math.PI / 2, 1);
    add('pitch', p.x - half - 4, p.z - 3, Math.PI / 2, 2);
    add('pitch', p.x + half + 6, p.z + 2.5, -Math.PI / 2, 3);

    this.addParkSpots(def, layout, add);
  }

  of(kind: PoiKind): Poi[] {
    return this.all.filter((p) => p.kind === kind);
  }

  /** A free spot of this kind (optionally of one group); marks it taken by `owner`. */
  claim(kind: PoiKind, owner: number, rng: () => number, group?: number): Poi | null {
    const free = this.all.filter(
      (p) =>
        p.kind === kind &&
        (p.taken === null || p.taken === owner) &&
        (group === undefined || p.group === group),
    );
    if (free.length === 0) return null;
    const pick = free[Math.floor(rng() * free.length) % free.length] as Poi;
    pick.taken = owner;
    return pick;
  }

  /** The n-th spot of a kind within a group (e.g. slot n at chai stall g), claimed for `owner`. */
  nth(kind: PoiKind, group: number, n: number, owner: number): Poi | null {
    const list = this.all.filter((p) => p.kind === kind && p.group === group);
    const poi = list[n % Math.max(1, list.length)];
    if (!poi) return null;
    poi.taken = owner;
    return poi;
  }

  release(owner: number): void {
    for (const p of this.all) if (p.taken === owner) p.taken = null;
  }

  /** Park lawn points: scattered, never on a tree trunk or a bench. */
  private addParkSpots(
    def: TownDef,
    layout: TownLayout,
    add: (kind: PoiKind, x: number, z: number, facing: number, group?: number) => void,
  ): void {
    const park = def.landmarks.park;
    const rng = mulberry32(def.seed + 7);
    const trunks = layout.parts.filter(
      (q) =>
        q.shape === 'cylinder' &&
        q.color === park.trees.trunkColor &&
        Math.abs(q.x - park.x) < park.plaza.w * HALF &&
        Math.abs(q.z - park.z) < park.plaza.d * HALF,
    );
    const clear = (x: number, z: number): boolean =>
      trunks.every((q) => Math.hypot(q.x - x, q.z - z) > 3) &&
      def.props.benches.every((b) => Math.hypot(b.x - x, b.z - z) > 2.5);
    const reach = park.plaza.w * HALF - 4;
    for (let i = 0, n = 0; i < 400 && n < 14; i++) {
      const x = park.x + (rng() * 2 - 1) * reach;
      const z = park.z + (rng() * 2 - 1) * reach;
      if (!clear(x, z)) continue;
      add('park', x, z, rng() * Math.PI * 2);
      n++;
    }
  }
}
