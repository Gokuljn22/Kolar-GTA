import { Group } from 'three';
import type { VehicleModelDef } from '../core/vehicleTypes';
import { VehicleModel } from './VehicleModel';

export interface Posed {
  x: number;
  z: number;
  h: number;
  bodyColor: string;
}

/** One pre-built model per pooled thing (traffic, cows); update() just moves them. */
export class ModelPool<T extends Posed> {
  readonly group = new Group();
  private readonly models: VehicleModel[] = [];

  constructor(
    private readonly items: readonly T[],
    modelFor: (item: T) => VehicleModelDef,
  ) {
    for (const item of items) {
      const model = new VehicleModel(modelFor(item), { body: item.bodyColor });
      this.models.push(model);
      this.group.add(model.group);
    }
  }

  update(): void {
    this.items.forEach((item, i) => {
      const g = this.models[i]?.group;
      if (!g) return;
      g.position.set(item.x, 0, item.z);
      g.rotation.y = item.h;
    });
  }

  dispose(): void {
    this.models.forEach((m) => m.dispose());
    this.models.length = 0;
    this.group.clear();
  }
}
