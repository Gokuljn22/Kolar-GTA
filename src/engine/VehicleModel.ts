import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import type { VehicleModelDef } from '../core/vehicleTypes';

const AXLE_ROTATION = Math.PI / 2;

/** Low-poly vehicle built from boxes and wheel cylinders. Origin at ground level, front at +z. */
export class VehicleModel {
  readonly group = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials = new Map<string, Material>();

  constructor(def: VehicleModelDef) {
    for (const p of def.parts) {
      const [w = 1, h = 1, d = 1] = p.size;
      const [x = 0, y = 0, z = 0] = p.pos;
      const mesh = new Mesh(this.track(new BoxGeometry(w, h, d)), this.material(p.color));
      mesh.position.set(x, y, z);
      this.group.add(mesh);
    }
    const wheelGeo = this.track(
      new CylinderGeometry(def.wheels.radius, def.wheels.radius, def.wheels.width, 12),
    );
    for (const pos of def.wheels.positions) {
      const [x = 0, y = 0, z = 0] = pos;
      const wheel = new Mesh(wheelGeo, this.material(def.wheels.color));
      wheel.rotation.z = AXLE_ROTATION;
      wheel.position.set(x, y, z);
      this.group.add(wheel);
    }
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.group.clear();
  }

  private track(g: BufferGeometry): BufferGeometry {
    this.geometries.push(g);
    return g;
  }

  private material(color: string): Material {
    let m = this.materials.get(color);
    if (!m) {
      m = new MeshStandardMaterial({ color: new Color(color), flatShading: true });
      this.materials.set(color, m);
    }
    return m;
  }
}
