import { DEG_TO_RAD } from '../core/math';
import type { Aabb, Placement } from '../core/townTypes';
import type { Obstacle } from '../core/trafficTypes';
import type { DriveInput, FleetDef, VehicleDef } from '../core/vehicleTypes';
import { VehicleSystem } from './VehicleSystem';

/** Parked vehicles hold still with the handbrake on. */
const PARKED: DriveInput = { steer: 0, thr: false, brk: false, hb: true };
/** Where an occupied vehicle's obstacle goes (the player is its own obstacle). */
const FAR_AWAY = 1e9;

export interface FleetItem {
  id: string;
  def: VehicleDef;
  system: VehicleSystem;
}

/** Pure: axis-aligned half extents of a rotated rectangle (length along heading). */
export function rotatedHalf(
  size: VehicleDef['size'],
  heading: number,
): { halfX: number; halfZ: number } {
  const s = Math.abs(Math.sin(heading));
  const c = Math.abs(Math.cos(heading));
  return {
    halfX: (s * size.length + c * size.width) / 2,
    halfZ: (c * size.length + s * size.width) / 2,
  };
}

/** Every drivable vehicle. The one the player sits in is driven; the rest sit as obstacles. */
export class Fleet {
  readonly items: FleetItem[] = [];
  /** One obstacle per item, for traffic. */
  readonly obstacles: Obstacle[] = [];
  /** One box per item, for collisions. */
  readonly boxes: Aabb[] = [];
  private readonly scratch: Aabb[] = [];

  constructor(spec: FleetDef, defs: Readonly<Record<string, VehicleDef>>, start: Placement) {
    for (const v of spec.vehicles) {
      const def = defs[v.id];
      if (!def) continue;
      const at: Placement =
        v.x === undefined || v.z === undefined
          ? start
          : { x: v.x, z: v.z, h: (v.headingDeg ?? 0) * DEG_TO_RAD };
      this.items.push({
        id: v.id,
        def,
        system: new VehicleSystem(def.handling, def.collision, at),
      });
      this.obstacles.push({ x: at.x, z: at.z, halfX: 0, halfZ: 0, kind: 'vehicle' });
      this.boxes.push({ minX: 0, maxX: 0, minZ: 0, maxZ: 0 });
    }
    this.items.forEach((_, i) => this.refresh(i, false));
  }

  indexOf(id: string): number {
    return this.items.findIndex((i) => i.id === id);
  }

  /** Step all vehicles; `active` (or -1) is driven. Returns the active one's hardest impact. */
  update(
    dt: number,
    active: number,
    input: DriveInput,
    statics: readonly Aabb[],
    dynamic: readonly Aabb[],
  ): number {
    let impact = 0;
    this.items.forEach((it, i) => {
      if (i !== active) {
        it.system.update(dt, PARKED, statics);
        return;
      }
      const hit = Math.max(
        it.system.update(dt, input, statics),
        it.system.collide(dynamic),
        it.system.collide(this.othersOf(i)),
      );
      impact = Math.max(impact, hit);
    });
    this.items.forEach((_, i) => this.refresh(i, i === active));
    return impact;
  }

  setRain(raining: boolean): void {
    this.items.forEach((it) => (it.system.rain = raining));
  }

  dispose(): void {
    this.items.forEach((it) => it.system.dispose());
    this.items.length = 0;
    this.obstacles.length = 0;
    this.boxes.length = 0;
  }

  private othersOf(index: number): Aabb[] {
    this.scratch.length = 0;
    this.boxes.forEach((b, i) => i !== index && this.scratch.push(b));
    return this.scratch;
  }

  private refresh(i: number, occupied: boolean): void {
    const it = this.items[i] as FleetItem;
    const o = this.obstacles[i] as Obstacle;
    const b = this.boxes[i] as Aabb;
    const pose = it.system.current();
    const half = occupied ? { halfX: 0, halfZ: 0 } : rotatedHalf(it.def.size, pose.h);
    o.x = occupied ? FAR_AWAY : pose.x;
    o.z = occupied ? FAR_AWAY : pose.z;
    o.halfX = half.halfX;
    o.halfZ = half.halfZ;
    b.minX = o.x - half.halfX;
    b.maxX = o.x + half.halfX;
    b.minZ = o.z - half.halfZ;
    b.maxZ = o.z + half.halfZ;
  }
}
