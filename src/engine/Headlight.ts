import { Object3D, SpotLight } from 'three';
import { clamp } from '../core/math';
import type { EnvironmentDef } from '../core/environmentTypes';

/** Spotlight on the front of a vehicle. Fades in as night falls. */
export class Headlight {
  private readonly light: SpotLight;

  constructor(
    private parent: Object3D,
    private readonly cfg: EnvironmentDef['headlight'],
  ) {
    this.light = new SpotLight(cfg.color, 0, cfg.distance, cfg.angle, cfg.penumbra, cfg.decay);
    const [ox = 0, oy = 0, oz = 0] = cfg.offset;
    const [ax = 0, ay = 0, az = 0] = cfg.aim;
    this.light.position.set(ox, oy, oz);
    this.light.target.position.set(ax, ay, az);
    parent.add(this.light, this.light.target);
  }

  /** Move the light to another vehicle. */
  attach(parent: Object3D): void {
    if (parent === this.parent) return;
    this.parent.remove(this.light, this.light.target);
    this.parent = parent;
    parent.add(this.light, this.light.target);
  }

  setNight(n: number): void {
    this.light.intensity = this.cfg.intensity * clamp(n / this.cfg.fullAtNight, 0, 1);
    this.light.visible = this.light.intensity > 0;
  }

  dispose(): void {
    this.parent.remove(this.light, this.light.target);
    this.light.dispose();
  }
}
