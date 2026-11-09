import { DEG_TO_RAD } from '../../core/math';
import { mulberry32, pick } from '../../core/rng';
import type {
  Aabb,
  BlocksDef,
  Part,
  RoadsDef,
  SignSpec,
  TownDef,
  TownLayout,
} from '../../core/townTypes';
import { buildBusStand, buildDhaba, buildMarket, buildPark, buildTemple } from './landmarks';
import { box, cylinder, flat, toAabb } from './parts';
import { buildProps } from './props';
import { buildOutskirts, buildStreetlights } from './scenery';
import { buildSignals } from './signals';
import type { SignalDef } from '../../core/signalTypes';

export function buildRoads(r: RoadsDef): Part[] {
  const parts: Part[] = [];
  const length = r.extent * 2;
  for (const c of r.lines) {
    parts.push(flat(c, 0, r.width, length, 0, r.thickness, r.color));
    parts.push(flat(0, c, length, r.width, 0, r.thickness, r.color));
  }
  const h = r.highway;
  parts.push(flat(0, h.z, h.halfLength * 2, h.width, 0, r.thickness, h.color));
  // Centre line sits just above the road surface.
  parts.push(
    flat(0, h.z, h.halfLength * 2, h.lineWidth, r.thickness, r.thickness / 2, h.lineColor),
  );
  return parts;
}

/** Centres of the blocks between neighbouring road lines. */
export function blockCenters(lines: readonly number[]): { x: number; z: number }[] {
  const mids = lines.slice(1).map((v, i) => ((lines[i] as number) + v) / 2);
  return mids.flatMap((x) => mids.map((z) => ({ x, z })));
}

export function buildHouses(
  b: BlocksDef,
  roadWidth: number,
  blocks: { x: number; z: number }[],
  rng: () => number,
): Part[] {
  const parts: Part[] = [];
  const half = (b.size - roadWidth) / 2 - b.setback;
  const cell = (half * 2) / b.cells;
  const maxFoot = Math.min(b.maxSize, cell - b.gap);
  for (const blk of blocks) {
    for (let gx = 0; gx < b.cells; gx++) {
      for (let gz = 0; gz < b.cells; gz++) {
        if (rng() < b.skipChance) continue;
        const w = b.minSize + rng() * (maxFoot - b.minSize);
        const d = b.minSize + rng() * (maxFoot - b.minSize);
        const x = blk.x - half + cell * (gx + 0.5) + (rng() - 0.5) * (cell - b.gap - w);
        const z = blk.z - half + cell * (gz + 0.5) + (rng() - 0.5) * (cell - b.gap - d);
        const floors = b.minFloors + Math.floor(rng() * (b.maxFloors - b.minFloors + 1));
        const h = floors * b.floorHeight;
        parts.push({ ...box(x, z, w, h, d, pick(rng, b.pastels)), windows: true });
        parts.push(
          box(
            x,
            z,
            w + b.roofOverhang,
            b.roofThickness,
            d + b.roofOverhang,
            pick(rng, b.roofColors),
            false,
            h,
          ),
        );
        if (rng() < b.tankChance) {
          const room = (size: number): number => (rng() - 0.5) * (size - b.tank.diameter);
          parts.push(
            cylinder(
              x + room(w),
              z + room(d),
              b.tank.diameter,
              b.tank.height,
              pick(rng, b.tank.colors),
              false,
              h + b.roofThickness,
            ),
          );
        }
      }
    }
  }
  return parts;
}

/** Two poles under a sign board, mirrored about its centre. */
function signPoles(s: SignSpec, def: TownDef): Part[] {
  const bottom = s.y - s.h / 2;
  const reach = s.w / 2 - def.signPoleInset;
  return [-1, 1].map((side) =>
    box(
      s.x + Math.cos(s.rotY) * reach * side,
      s.z - Math.sin(s.rotY) * reach * side,
      def.signPoleWidth,
      bottom,
      def.signPoleWidth,
      def.signPoleColor,
      false,
    ),
  );
}

/** The lake and its stone wall are one round collider. */
function lakeCollider(lake: TownDef['lake']): Aabb {
  const r = lake.bundOuter;
  return { minX: lake.x - r, maxX: lake.x + r, minZ: lake.z - r, maxZ: lake.z + r, round: true };
}

/** Centres of the blocks that are filled with houses (not the four landmark blocks). */
export function housedBlocks(def: TownDef): { x: number; z: number }[] {
  const lm = def.landmarks;
  const half = def.blocks.size / 2;
  return blockCenters(def.roads.lines).filter(
    (c) =>
      ![lm.market, lm.busStand, lm.temple, lm.park].some(
        (l) => Math.abs(l.x - c.x) < half && Math.abs(l.z - c.z) < half,
      ),
  );
}

export function generateTown(def: TownDef, signalDef?: SignalDef): TownLayout {
  const rng = mulberry32(def.seed);
  const lm = def.landmarks;
  const landmarkCentres = [lm.market, lm.busStand, lm.temple, lm.park];
  const reserved = (c: { x: number; z: number }): boolean =>
    landmarkCentres.some(
      (l) => Math.abs(l.x - c.x) < def.blocks.size / 2 && Math.abs(l.z - c.z) < def.blocks.size / 2,
    );
  const blocks = blockCenters(def.roads.lines).filter((c) => !reserved(c));

  const houses = buildHouses(def.blocks, def.roads.width, blocks, rng);
  const lights = buildStreetlights(def.roads, def.streetlights);
  const outskirts = buildOutskirts(def.outskirts, rng);
  const signals = signalDef ? buildSignals(signalDef) : { parts: [], poles: [] };

  const parts: Part[] = [
    ...buildRoads(def.roads),
    ...houses,
    ...lights.poles,
    ...outskirts.trunks,
    ...buildProps(def.props),
    ...signals.parts,
    ...buildMarket(lm.market),
    ...buildBusStand(lm.busStand),
    ...buildTemple(lm.temple),
    ...buildPark(lm.park, def.seed + 1),
    ...buildDhaba(lm.dhaba),
    ...def.signs.flatMap((s) => signPoles(s, def)),
  ];

  return {
    parts,
    signalPoles: signals.poles,
    lamps: lights.lamps,
    trees: outskirts.trees,
    signs: def.signs,
    colliders: [...parts.filter((p) => p.solid).map(toAabb), lakeCollider(def.lake)],
    start: { x: def.start.x, z: def.start.z, h: def.start.headingDeg * DEG_TO_RAD },
  };
}
