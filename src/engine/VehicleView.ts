import { Group } from 'three';
import { smoothFactor } from '../core/math';
import type { VehicleDef } from '../core/vehicleTypes';
import type { VehiclePose } from '../systems/VehicleSystem';
import { VehicleModel } from './VehicleModel';

/** A vehicle's mesh: placed by pose, leans into turns (moped) and shows a rider while driven. */
export class VehicleView {
  /** Position + heading. Attach things that should ride along (crates, lights) here. */
  readonly group = new Group();
  private readonly body = new Group();
  private readonly model: VehicleModel;
  private readonly rider: VehicleModel | null;
  private lean = 0;

  constructor(private readonly def: VehicleDef) {
    this.model = new VehicleModel(def.model);
    this.rider = def.rider ? new VehicleModel(def.rider) : null;
    this.body.add(this.model.group);
    if (this.rider) {
      this.rider.group.visible = false;
      this.body.add(this.rider.group);
    }
    this.group.add(this.body);
  }

  update(pose: VehiclePose, occupied: boolean, dt: number): void {
    this.group.position.set(pose.x, 0, pose.z);
    this.group.rotation.y = pose.h;
    if (this.rider) this.rider.group.visible = occupied;
    const lean = this.def.lean;
    if (lean) {
      const speedShare = Math.min(1, pose.speed / this.def.handling.maxSpeed);
      // Positive rotation.z tips the top toward -x (right), so a left turn (+steer) needs a negative angle.
      const target = occupied ? -pose.steer * speedShare * lean.max : 0;
      this.lean += (target - this.lean) * smoothFactor(lean.rate, dt);
      this.body.rotation.z = this.lean;
    }
  }

  dispose(): void {
    this.model.dispose();
    this.rider?.dispose();
    this.body.clear();
    this.group.clear();
  }
}
