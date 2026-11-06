import { pick } from '../../core/rng';
import type {
  LampSpec,
  OutskirtsDef,
  Part,
  RoadsDef,
  StreetlightsDef,
  TreeSpec,
} from '../../core/townTypes';
import { cylinder } from './parts';

const SIDES = [-1, 1] as const;

/** Streetlight poles (solid parts) and lamp specs for the glowing heads. */
export function buildStreetlights(
  roads: RoadsDef,
  s: StreetlightsDef,
): { poles: Part[]; lamps: LampSpec[] } {
  const poles: Part[] = [];
  const lamps: LampSpec[] = [];
  const along: number[] = [];
  for (let p = s.first; p <= -s.first; p += s.spacing) along.push(p);
  const add = (x: number, z: number, dx: number, dz: number): void => {
    poles.push(cylinder(x, z, s.poleWidth, s.poleHeight, s.poleColor));
    lamps.push({ x, z, dx, dz });
  };
  for (const c of roads.lines) {
    for (const p of along) {
      for (const side of SIDES) {
        add(c + side * s.edge, p, -side, 0); // beside a road running along z
        add(p, c + side * s.edge, 0, -side); // beside a road running along x
      }
    }
  }
  return { poles, lamps };
}

function blocked(x: number, z: number, d: OutskirtsDef): boolean {
  return d.exclude.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
}

/** Trees scattered around the town edge: solid trunks plus crown specs for swaying. */
export function buildOutskirts(
  d: OutskirtsDef,
  rng: () => number,
): { trunks: Part[]; trees: TreeSpec[] } {
  const trunks: Part[] = [];
  const trees: TreeSpec[] = [];
  for (let i = 0; i < d.attempts && trees.length < d.count; i++) {
    const x = (rng() * 2 - 1) * d.maxHalf;
    const z = (rng() * 2 - 1) * d.maxHalf;
    if (Math.max(Math.abs(x), Math.abs(z)) < d.minHalf || blocked(x, z, d)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < d.spacing)) continue;
    trees.push({ x, z, crownColor: pick(rng, d.crownColors) });
    trunks.push(cylinder(x, z, d.trunkD, d.trunkH, d.trunkColor));
  }
  return { trunks, trees };
}
