import type { Aabb } from '../../core/townTypes';
import { loopPoint, makeLoop, nearestOnLoop, type Loop } from '../ped/loop';

/** A point on a walking route. `cross` marks a kerb where people must wait for the signal. */
export interface Waypoint {
  x: number;
  z: number;
  cross?: { junction: number; axis: 'x' | 'z' };
}

export interface NavJunction {
  x: number;
  z: number;
}

interface Endpoint {
  id: number;
  block: number;
  x: number;
  z: number;
  s: number;
  /** The kerb on the other side of the road. */
  mate: number;
  cross: { junction: number; axis: 'x' | 'z' };
}

const SAMPLE_EVERY = 7;
/** Spacing (m) of the sidewalk points tried when looking for a clear way into a block. */
const PROBE_STEP = 3;
/** Clearance (m) kept from solid objects when checking a straight line. */
const CLEARANCE = 0.5;
const ARMS = [
  { ax: 0, az: 1 },
  { ax: 0, az: -1 },
  { ax: 1, az: 0 },
  { ax: -1, az: 0 },
] as const;

/**
 * Where people may walk: each block has a sidewalk loop, and roads can only be crossed on the
 * zebra crossings at the signalled junctions. `route` plans a path as waypoints, with the
 * kerbs where a person must wait for the light marked.
 */
export class PedNav {
  readonly loops: Loop[];
  private readonly endpoints: Endpoint[] = [];
  private readonly byBlock: number[][];
  /** Solid objects inside each block, for line-of-sight checks. */
  private readonly interior: Aabb[][];

  constructor(
    blocks: readonly { x: number; z: number }[],
    loopHalf: number,
    junctions: readonly NavJunction[],
    zebraCenter: number,
    /** Distance from a junction to the middle of the blocks beside it. */
    blockPitch: number,
    solids: readonly Aabb[] = [],
  ) {
    this.loops = blocks.map((b) => makeLoop(b.x, b.z, loopHalf));
    this.interior = blocks.map((b) =>
      solids.filter(
        (s) =>
          !s.round &&
          Math.abs((s.minX + s.maxX) / 2 - b.x) < loopHalf &&
          Math.abs((s.minZ + s.maxZ) / 2 - b.z) < loopHalf,
      ),
    );
    this.byBlock = blocks.map(() => []);
    // How far a kerb is from the junction centre, along the crossing road.
    const gap = blockPitch - loopHalf;
    junctions.forEach((j, junction) => {
      for (const a of ARMS) {
        const along = a.az !== 0;
        // Cross along x over a z-road (traffic along z), or along z over an x-road.
        const axis = along ? 'z' : 'x';
        const ends = along
          ? [
              {
                x: j.x - gap,
                z: j.z + a.az * zebraCenter,
                cx: j.x - blockPitch,
                cz: j.z + a.az * blockPitch,
              },
              {
                x: j.x + gap,
                z: j.z + a.az * zebraCenter,
                cx: j.x + blockPitch,
                cz: j.z + a.az * blockPitch,
              },
            ]
          : [
              {
                x: j.x + a.ax * zebraCenter,
                z: j.z - gap,
                cx: j.x + a.ax * blockPitch,
                cz: j.z - blockPitch,
              },
              {
                x: j.x + a.ax * zebraCenter,
                z: j.z + gap,
                cx: j.x + a.ax * blockPitch,
                cz: j.z + blockPitch,
              },
            ];
        const made = ends.map((e) => {
          const block = this.blockAt(e.cx, e.cz, blocks);
          const id = this.endpoints.length;
          const loop = this.loops[block] as Loop;
          const ep: Endpoint = {
            id,
            block,
            x: e.x,
            z: e.z,
            s: nearestOnLoop(loop, e.x, e.z),
            mate: -1,
            cross: { junction, axis },
          };
          this.endpoints.push(ep);
          (this.byBlock[block] as number[]).push(id);
          return ep;
        });
        (made[0] as Endpoint).mate = (made[1] as Endpoint).id;
        (made[1] as Endpoint).mate = (made[0] as Endpoint).id;
      }
    });
  }

  /** Index of the block a point belongs to (the nearest block centre). */
  blockOf(x: number, z: number): number {
    return this.blockAt(x, z, this.loops);
  }

  /**
   * Waypoints from `from` to `to`. Roads are crossed only on zebras; inside a block people
   * only walk straight lines that are clear of solid objects (via the block centre if needed).
   */
  route(from: { x: number; z: number }, to: { x: number; z: number }): Waypoint[] {
    const a = this.blockOf(from.x, from.z);
    const b = this.blockOf(to.x, to.z);
    const start = this.linkToLoop(a, from, null);
    const out: Waypoint[] = [...start.via, start.pt];
    if (a === b) {
      const end = this.linkToLoop(b, to, start.pt.s);
      out.push(...this.walkLoop(a, start.pt.s, end.pt.s, false), end.pt, ...end.via.reverse(), {
        x: to.x,
        z: to.z,
      });
      return out;
    }
    const goal = this.linkToLoop(b, to, null).pt.s;
    const path = this.shortest(a, start.pt.s, b, goal);
    if (!path) return [...out, { x: to.x, z: to.z }];
    let block = a;
    let s = start.pt.s;
    for (const id of path) {
      const ep = this.endpoints[id] as Endpoint;
      out.push(...this.walkLoop(block, s, ep.s, true));
      out.push({ x: ep.x, z: ep.z, cross: ep.cross });
      const mate = this.endpoints[ep.mate] as Endpoint;
      out.push({ x: mate.x, z: mate.z });
      block = mate.block;
      s = mate.s;
    }
    const end = this.linkToLoop(b, to, s);
    out.push(...this.walkLoop(block, s, end.pt.s, false), end.pt, ...end.via.reverse(), {
      x: to.x,
      z: to.z,
    });
    return out;
  }

  /**
   * The best sidewalk point to join or leave the loop for a point `p` inside a block: one with a
   * clear straight line to `p`, close to `p` and (if given) close along the loop to `preferS`.
   * When no such line exists the way goes through the block centre.
   */
  private linkToLoop(
    block: number,
    p: { x: number; z: number },
    preferS: number | null,
  ): { pt: Waypoint & { s: number }; via: Waypoint[] } {
    const loop = this.loops[block] as Loop;
    const boxes = this.interior[block] as Aabb[];
    const centre = { x: loop.cx, z: loop.cz };
    const search = (
      origin: { x: number; z: number },
      prefer: number | null,
    ): (Waypoint & { s: number }) | null => {
      let best: (Waypoint & { s: number }) | null = null;
      let bestCost = Infinity;
      for (let s = 0; s < loop.length; s += PROBE_STEP) {
        const q = loopPoint(loop, s);
        if (!this.clear(origin, q, boxes)) continue;
        const along = prefer === null ? 0 : this.loopGap(loop, s, prefer);
        const cost = Math.hypot(origin.x - q.x, origin.z - q.z) + along;
        if (cost < bestCost) {
          bestCost = cost;
          best = { ...q, s };
        }
      }
      return best;
    };
    const direct = search(p, preferS);
    if (direct) return { pt: direct, via: [] };
    const viaCentre = this.clear(p, centre, boxes) ? search(centre, preferS) : null;
    if (viaCentre) return { pt: viaCentre, via: [centre] };
    const s = nearestOnLoop(loop, p.x, p.z);
    return { pt: { ...loopPoint(loop, s), s }, via: [] };
  }

  private loopGap(loop: Loop, a: number, b: number): number {
    const d = Math.abs(a - b) % loop.length;
    return Math.min(d, loop.length - d);
  }

  /** True when the straight line a -> b stays clear of every box (with some clearance). */
  private clear(
    a: { x: number; z: number },
    b: { x: number; z: number },
    boxes: readonly Aabb[],
  ): boolean {
    for (const box of boxes) {
      let t0 = 0;
      let t1 = 1;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lo = [box.minX - CLEARANCE, box.minZ - CLEARANCE];
      const hi = [box.maxX + CLEARANCE, box.maxZ + CLEARANCE];
      const origin = [a.x, a.z];
      const dir = [dx, dz];
      let hit = true;
      for (let i = 0; i < 2; i++) {
        const o = origin[i] as number;
        const d = dir[i] as number;
        if (Math.abs(d) < 1e-9) {
          if (o < (lo[i] as number) || o > (hi[i] as number)) {
            hit = false;
            break;
          }
        } else {
          let ta = ((lo[i] as number) - o) / d;
          let tb = ((hi[i] as number) - o) / d;
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta);
          t1 = Math.min(t1, tb);
          if (t0 > t1) {
            hit = false;
            break;
          }
        }
      }
      if (hit) return false;
    }
    return true;
  }

  /** Sampled points along a block's loop from `s0` to `s1`, the short way round. */
  private walkLoop(block: number, s0: number, s1: number, keepEnd: boolean): Waypoint[] {
    const loop = this.loops[block] as Loop;
    const len = loop.length;
    let delta = (((s1 - s0) % len) + len) % len;
    if (delta > len / 2) delta -= len;
    const steps = Math.max(1, Math.round(Math.abs(delta) / SAMPLE_EVERY));
    const pts: Waypoint[] = [];
    for (let i = 1; i <= steps; i++) pts.push(loopPoint(loop, s0 + (delta * i) / steps));
    return keepEnd ? pts.slice(0, -1) : pts;
  }

  /**
   * Dijkstra over kerbs. dist[k] = cost of standing at kerb k about to cross (including the
   * walk to it). Crossing lands on the mate kerb, from where we walk the loop to any other
   * kerb of that block. Returns the kerbs to cross at, in order, or null if unreachable.
   */
  private shortest(from: number, s0: number, to: number, s1: number): number[] | null {
    const n = this.endpoints.length;
    const dist = new Array<number>(n).fill(Infinity);
    const prev = new Array<number>(n).fill(-1);
    const done = new Array<boolean>(n).fill(false);
    const loopDist = (block: number, p: number, q: number): number => {
      const len = (this.loops[block] as Loop).length;
      const d = Math.abs(p - q) % len;
      return Math.min(d, len - d);
    };
    for (const id of this.byBlock[from] as number[]) {
      dist[id] = loopDist(from, s0, (this.endpoints[id] as Endpoint).s);
    }
    let best = -1;
    let bestCost = Infinity;
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i++) {
        if (
          !done[i] &&
          (dist[i] as number) < Infinity &&
          (u < 0 || (dist[i] as number) < (dist[u] as number))
        ) {
          u = i;
        }
      }
      if (u < 0) break;
      done[u] = true;
      const ep = this.endpoints[u] as Endpoint;
      const mate = this.endpoints[ep.mate] as Endpoint;
      const across = (dist[u] as number) + Math.hypot(ep.x - mate.x, ep.z - mate.z);
      if (mate.block === to) {
        const total = across + loopDist(to, mate.s, s1);
        if (total < bestCost) {
          bestCost = total;
          best = u;
        }
      }
      for (const v of this.byBlock[mate.block] as number[]) {
        if (v === mate.id) continue;
        const cost = across + loopDist(mate.block, mate.s, (this.endpoints[v] as Endpoint).s);
        if (cost < (dist[v] as number)) {
          dist[v] = cost;
          prev[v] = u;
        }
      }
    }
    if (best < 0) return null;
    const path: number[] = [];
    for (let k = best; k >= 0; k = prev[k] as number) path.unshift(k);
    return path;
  }

  private blockAt(
    x: number,
    z: number,
    blocks: readonly { x: number; z: number }[] | readonly Loop[],
  ): number {
    let best = 0;
    let bestDist = Infinity;
    blocks.forEach((b, i) => {
      const cx = 'cx' in b ? b.cx : b.x;
      const cz = 'cz' in b ? b.cz : b.z;
      const d = Math.hypot(cx - x, cz - z);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    return best;
  }
}
