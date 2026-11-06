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
import type { Mesh } from 'three';
import type { Part, Shape, TownLayout } from '../../core/townTypes';
import { createSignMesh, disposeSignMesh } from './signTexture';

const RADIAL_SEGMENTS = 14;
const UNIT = 1;
const UNIT_RADIUS = 0.5;

const UNIT_GEOMETRY: Record<Shape, () => BufferGeometry> = {
  box: () => new BoxGeometry(UNIT, UNIT, UNIT),
  cylinder: () => new CylinderGeometry(UNIT_RADIUS, UNIT_RADIUS, UNIT, RADIAL_SEGMENTS),
  cone: () => new ConeGeometry(UNIT_RADIUS, UNIT, RADIAL_SEGMENTS),
};

/** Draws every town part as one InstancedMesh per shape, plus sign boards. */
export class TownRenderer {
  readonly group = new Group();
  private readonly material = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly instanced: InstancedMesh[] = [];
  private readonly signs: Mesh[] = [];

  constructor(layout: TownLayout) {
    const byShape = new Map<Shape, Part[]>();
    for (const p of layout.parts) {
      const list = byShape.get(p.shape) ?? [];
      list.push(p);
      byShape.set(p.shape, list);
    }
    const matrix = new Matrix4();
    const quat = new Quaternion();
    const color = new Color();
    for (const [shape, parts] of byShape) {
      const mesh = new InstancedMesh(UNIT_GEOMETRY[shape](), this.material, parts.length);
      parts.forEach((p, i) => {
        matrix.compose(new Vector3(p.x, p.y, p.z), quat, new Vector3(p.w, p.h, p.d));
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.set(p.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      this.instanced.push(mesh);
      this.group.add(mesh);
    }
    for (const s of layout.signs) {
      const sign = createSignMesh(s);
      this.signs.push(sign);
      this.group.add(sign);
    }
  }

  dispose(): void {
    this.instanced.forEach((m) => {
      m.geometry.dispose();
      m.dispose();
    });
    this.signs.forEach(disposeSignMesh);
    this.material.dispose();
    this.group.clear();
  }
}
