import {
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { EnvironmentDef } from '../core/environmentTypes';
import { lerp } from '../core/math';

type CloudDef = EnvironmentDef['clouds'];

interface Cloud {
  x: number;
  z: number;
  y: number;
  speed: number;
  /** Puffs relative to the cloud centre: x, y, z, radius. */
  puffs: number[][];
}

/** Drifting low-poly clouds: one InstancedMesh of flattened icosahedra. Grey in rain, dim at night. */
export class CloudView {
  readonly group = new Group();
  private readonly geometry = new IcosahedronGeometry(1, 0);
  private readonly material = new MeshStandardMaterial({
    color: 0xffffff,
    flatShading: true,
    fog: true,
  });
  private readonly mesh: InstancedMesh;
  private readonly clouds: Cloud[] = [];
  private readonly day: Color;
  private readonly night: Color;
  private readonly rain: Color;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();

  constructor(
    private readonly def: CloudDef,
    rng: () => number,
  ) {
    this.day = new Color(def.day);
    this.night = new Color(def.night);
    this.rain = new Color(def.rain);
    const between = (r: readonly number[]): number =>
      (r[0] ?? 0) + rng() * ((r[1] ?? 0) - (r[0] ?? 0));
    let total = 0;
    for (let i = 0; i < def.count; i++) {
      const size = between(def.size);
      const puffs: number[][] = [];
      const n = Math.round(between(def.blobs));
      for (let k = 0; k < n; k++) {
        const r = size * (0.5 + rng() * 0.5);
        puffs.push([
          (rng() - 0.5) * size * 1.6,
          (rng() - 0.5) * size * 0.2,
          (rng() - 0.5) * size,
          r,
        ]);
      }
      total += n;
      this.clouds.push({
        x: (rng() * 2 - 1) * def.area,
        z: (rng() * 2 - 1) * def.area,
        y: between(def.height),
        speed: between(def.speed),
        puffs,
      });
    }
    this.mesh = new InstancedMesh(this.geometry, this.material, total);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.update(0, 0, 0);
  }

  /** Drift with the wind and tint by weather: `night` and `rain` are 0..1. */
  update(dt: number, night: number, rain: number): void {
    const c = this.material.color;
    c.copy(this.day)
      .lerp(this.night, night)
      .lerp(this.rain, rain * lerp(1, 0.6, night));
    let i = 0;
    for (const cloud of this.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x > this.def.area) cloud.x -= this.def.area * 2;
      for (const [px = 0, py = 0, pz = 0, r = 1] of cloud.puffs) {
        this.p.set(cloud.x + px, cloud.y + py, cloud.z + pz);
        this.s.set(r, r * this.def.flatten, r);
        this.m.compose(this.p, this.q, this.s);
        this.mesh.setMatrixAt(i++, this.m);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
