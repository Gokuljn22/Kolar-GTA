import type { Aabb } from '../../core/townTypes';
import type { Obstacle } from '../../core/trafficTypes';

/** Copy obstacles into reusable Aabb objects (no per-frame allocation once sized). */
export function fillAabbs(obstacles: readonly Obstacle[], out: Aabb[]): void {
  out.length = obstacles.length;
  obstacles.forEach((o, i) => {
    const box = out[i] ?? { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
    box.minX = o.x - o.halfX;
    box.maxX = o.x + o.halfX;
    box.minZ = o.z - o.halfZ;
    box.maxZ = o.z + o.halfZ;
    out[i] = box;
  });
}
