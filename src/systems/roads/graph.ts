/** The road network as a grid of junctions: node (i, j) is at x = lines[i], z = lines[j]. */
export interface RoadGraph {
  lines: readonly number[];
}

export const nodeCount = (g: RoadGraph): number => g.lines.length * g.lines.length;
export const nodeId = (g: RoadGraph, i: number, j: number): number => i * g.lines.length + j;

export function nodePos(g: RoadGraph, id: number): { x: number; z: number } {
  const n = g.lines.length;
  return { x: g.lines[Math.floor(id / n)] as number, z: g.lines[id % n] as number };
}

export function nearestNode(g: RoadGraph, x: number, z: number): number {
  const pick = (v: number): number =>
    g.lines.reduce(
      (best, line, i) => (Math.abs(line - v) < Math.abs((g.lines[best] as number) - v) ? i : best),
      0,
    );
  return nodeId(g, pick(x), pick(z));
}

export function neighbours(g: RoadGraph, id: number): number[] {
  const n = g.lines.length;
  const i = Math.floor(id / n);
  const j = id % n;
  const out: number[] = [];
  if (i > 0) out.push(nodeId(g, i - 1, j));
  if (i < n - 1) out.push(nodeId(g, i + 1, j));
  if (j > 0) out.push(nodeId(g, i, j - 1));
  if (j < n - 1) out.push(nodeId(g, i, j + 1));
  return out;
}

/** Shortest path (fewest road segments) from `from` to `to`, both included. */
export function bfs(g: RoadGraph, from: number, to: number): number[] {
  const prev = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (let head = 0; head < queue.length && !prev.has(to); head++) {
    const cur = queue[head] as number;
    for (const next of neighbours(g, cur)) {
      if (prev.has(next)) continue;
      prev.set(next, cur);
      queue.push(next);
    }
  }
  if (!prev.has(to)) return [from];
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0] as number) as number);
  return path;
}

/** The point on the left-hand lane of segment a -> b, at junction b (keep-left driving). */
export function laneWaypoint(
  g: RoadGraph,
  a: number,
  b: number,
  offset: number,
): { x: number; z: number } {
  const pa = nodePos(g, a);
  const pb = nodePos(g, b);
  const len = Math.hypot(pb.x - pa.x, pb.z - pa.z) || 1;
  const dx = (pb.x - pa.x) / len;
  const dz = (pb.z - pa.z) / len;
  // Left of travel direction (dx, dz) is (dz, -dx).
  return { x: pb.x + dz * offset, z: pb.z - dx * offset };
}
