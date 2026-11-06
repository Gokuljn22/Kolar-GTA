import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Material, Mesh } from 'three';
import type { Part, Shape, TownDef, TownLayout } from '../../core/townTypes';
import { createSignMesh, disposeSignMesh } from './signTexture';
import { WindowMaterial } from './windowMaterial';

const RADIAL_SEGMENTS = 14;
const UNIT = 1;
const UNIT_RADIUS = 0.5;

const UNIT_GEOMETRY: Record<Shape, () => BufferGeometry> = {
  box: () => new BoxGeometry(UNIT, UNIT, UNIT),
  cylinder: () => new CylinderGeometry(UNIT_RADIUS, UNIT_RADIUS, UNIT, RADIAL_SEGMENTS),
  cone: () => new ConeGeometry(UNIT_RADIUS, UNIT, RADIAL_SEGMENTS),
};

/** Draws every town part as one InstancedMesh per shape (houses get a window material). */
export class TownRenderer {
  readonly group = new Group();
  private readonly material = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly windows: WindowMaterial;
  private readonly instanced: InstancedMesh[] = [];
  private readonly signs: Mesh[] = [];

  constructor(layout: TownLayout, def: Pick<TownDef, 'windows' | 'blocks'>) {
    this.windows = new WindowMaterial(def.windows, def.blocks.floorHeight);
    const groups = new Map<string, Part[]>();
    for (const p of layout.parts) {
      const key = p.windows ? 'windows' : p.shape;
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    for (const [key, parts] of groups) {
      const shape: Shape = key === 'windows' ? 'box' : (key as Shape);
      const material: Material = key === 'windows' ? this.windows.material : this.material;
      this.addInstanced(shape, material, parts);
    }
    for (const s of layout.signs) {
      const sign = createSignMesh(s);
      this.signs.push(sign);
      this.group.add(sign);
    }
  }

  /** 0 = day, 1 = night: lights up house windows. */
  setNight(n: number): void {
    this.windows.setNight(n);
  }

  dispose(): void {
    this.instanced.forEach((m) => {
      m.geometry.dispose();
      m.dispose();
    });
    this.signs.forEach(disposeSignMesh);
    this.material.dispose();
    this.windows.dispose();
    this.group.clear();
  }

  private addInstanced(shape: Shape, material: Material, parts: Part[]): void {
    const mesh = new InstancedMesh(UNIT_GEOMETRY[shape](), material, parts.length);
    const matrix = new Matrix4();
    const quat = new Quaternion();
    const color = new Color();
    parts.forEach((p, i) => {
      matrix.compose(new Vector3(p.x, p.y, p.z), quat, new Vector3(p.w, p.h, p.d));
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(p.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.instanced.push(mesh);
    this.group.add(mesh);
  }
}
