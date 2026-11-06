import type { Aabb, Part } from '../../core/townTypes';

/** Box with its base on the ground, centred at (x, z). */
export function box(
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
  solid = true,
  y0 = 0,
): Part {
  return { shape: 'box', x, y: y0 + h / 2, z, w, h, d, color, solid };
}

/** Thin slab lying on the ground (roads, plazas, paths). Never solid. */
export function flat(
  x: number,
  z: number,
  w: number,
  d: number,
  y0: number,
  thickness: number,
  color: string,
): Part {
  return box(x, z, w, thickness, d, color, false, y0);
}

export function cylinder(
  x: number,
  z: number,
  diameter: number,
  h: number,
  color: string,
  solid = true,
  y0 = 0,
): Part {
  return { shape: 'cylinder', x, y: y0 + h / 2, z, w: diameter, h, d: diameter, color, solid };
}

export function cone(
  x: number,
  z: number,
  diameter: number,
  h: number,
  color: string,
  solid = false,
  y0 = 0,
): Part {
  return { shape: 'cone', x, y: y0 + h / 2, z, w: diameter, h, d: diameter, color, solid };
}

export function toAabb(p: Part): Aabb {
  return {
    minX: p.x - p.w / 2,
    maxX: p.x + p.w / 2,
    minZ: p.z - p.d / 2,
    maxZ: p.z + p.d / 2,
  };
}
