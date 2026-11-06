import {
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  PerspectiveCamera,
} from 'three';
import type { EnvironmentDef } from '../core/environmentTypes';

const FLOATS_PER_DROP = 6;
const VISIBLE_ABOVE = 0.01;

/** Rain streaks in a box that follows the camera. */
export class RainView {
  readonly group = new Group();
  private readonly geometry = new BufferGeometry();
  private readonly material: LineBasicMaterial;
  private readonly lines: LineSegments;
  private readonly positions: Float32Array;
  /** Per-drop head position (x, y, z) relative to the camera. */
  private readonly heads: Float32Array;

  constructor(
    private readonly cfg: EnvironmentDef['particles'],
    rng: () => number,
  ) {
    this.positions = new Float32Array(cfg.count * FLOATS_PER_DROP);
    this.heads = new Float32Array(cfg.count * 3);
    for (let i = 0; i < cfg.count; i++) {
      this.heads[i * 3] = (rng() * 2 - 1) * cfg.halfWidth;
      this.heads[i * 3 + 1] = rng() * cfg.height;
      this.heads[i * 3 + 2] = (rng() * 2 - 1) * cfg.halfWidth;
    }
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.material = new LineBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.lines = new LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
    this.group.visible = false;
  }

  /** `amount` 0..1 fades the rain in and out. */
  update(dt: number, amount: number, camera: PerspectiveCamera): void {
    this.group.visible = amount > VISIBLE_ABOVE;
    if (!this.group.visible) return;
    this.material.opacity = this.cfg.opacity * amount;
    this.group.position.copy(camera.position);
    const c = this.cfg;
    const tilt = (c.wind / c.speed) * c.length;
    for (let i = 0; i < c.count; i++) {
      const o = i * 3;
      let y = (this.heads[o + 1] as number) - c.speed * dt;
      if (y < -c.height * 0.2) y += c.height;
      this.heads[o + 1] = y;
      const x = this.heads[o] as number;
      const z = this.heads[o + 2] as number;
      const p = i * FLOATS_PER_DROP;
      this.positions[p] = x;
      this.positions[p + 1] = y;
      this.positions[p + 2] = z;
      this.positions[p + 3] = x - tilt;
      this.positions[p + 4] = y + c.length;
      this.positions[p + 5] = z;
    }
    this.geometry.attributes.position!.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
