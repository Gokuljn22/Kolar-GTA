import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { VehicleModelDef } from '../core/vehicleTypes';

const AXLE_ROTATION = Math.PI / 2;
const WHEEL_SEGMENTS = 12;
const PALETTE_PREFIX = '$';

export type Palette = Readonly<Record<string, string>>;

/**
 * Low-poly vehicle merged into ONE mesh (one draw call) with vertex colours.
 * Colours like "$body" are looked up in the palette. Origin at ground level, front at +z.
 */
export class VehicleModel {
  readonly group = new Group();
  private readonly geometry: BufferGeometry;
  private readonly material = new MeshStandardMaterial({ vertexColors: true, flatShading: true });

  constructor(def: VehicleModelDef, palette: Palette = {}) {
    const color = new Color();
    const pieces: BufferGeometry[] = [];
    const add = (geo: BufferGeometry, hex: string): void => {
      const resolved = hex.startsWith(PALETTE_PREFIX)
        ? (palette[hex.slice(PALETTE_PREFIX.length)] ?? '#ffffff')
        : hex;
      color.set(resolved);
      const count = geo.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
      geo.setAttribute('color', new BufferAttribute(colors, 3));
      pieces.push(geo);
    };

    for (const p of def.parts) {
      const [w = 1, h = 1, d = 1] = p.size;
      const [x = 0, y = 0, z = 0] = p.pos;
      add(new BoxGeometry(w, h, d).translate(x, y, z), p.color);
    }
    for (const set of def.wheels) {
      for (const pos of set.positions) {
        const [x = 0, y = 0, z = 0] = pos;
        const wheel = new CylinderGeometry(set.radius, set.radius, set.width, WHEEL_SEGMENTS);
        add(wheel.rotateZ(AXLE_ROTATION).translate(x, y, z), set.color);
      }
    }

    this.geometry = mergeGeometries(pieces, false) ?? new BufferGeometry();
    pieces.forEach((g) => g.dispose());
    const mesh = new Mesh(this.geometry, this.material);
    mesh.castShadow = true;
    this.group.add(mesh);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
