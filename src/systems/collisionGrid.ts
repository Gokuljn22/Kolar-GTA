import type { Aabb } from '../core/townTypes';

/**
 * Buckets static boxes into square cells so a moving circle only tests boxes near it,
 * instead of every box in the town. Boxes that cover several cells are listed in each.
 */
export class CollisionGrid {
  private readonly cells = new Map<number, Aabb[]>();
  private readonly out: Aabb[] = [];
  private static readonly STRIDE = 4096;

  constructor(
    boxes: readonly Aabb[],
    private readonly cell: number,
  ) {
    for (const b of boxes) {
      const x0 = this.index(b.minX);
      const x1 = this.index(b.maxX);
      const z0 = this.index(b.minZ);
      const z1 = this.index(b.maxZ);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const key = this.key(ix, iz);
          const list = this.cells.get(key);
          if (list) list.push(b);
          else this.cells.set(key, [b]);
        }
      }
    }
  }

  /** Boxes that might touch a circle at (x, z) with radius r. The array is reused: copy it to keep it. */
  near(x: number, z: number, r: number): readonly Aabb[] {
    this.out.length = 0;
    const x0 = this.index(x - r);
    const x1 = this.index(x + r);
    const z0 = this.index(z - r);
    const z1 = this.index(z + r);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = this.cells.get(this.key(ix, iz));
        if (list) this.out.push(...list);
      }
    }
    return this.out;
  }

  private index(v: number): number {
    return Math.floor(v / this.cell);
  }

  private key(ix: number, iz: number): number {
    return ix * CollisionGrid.STRIDE + iz;
  }
}
