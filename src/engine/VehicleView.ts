import { BufferGeometry, Group, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { STANDING } from '../core/gait';
import type { HumanoidDef } from '../core/humanoidTypes';
import { smoothFactor } from '../core/math';
import type { VehicleDef } from '../core/vehicleTypes';
import type { VehiclePose } from '../systems/VehicleSystem';
import { bakeHumanoid } from './humanoid/bake';
import { HumanoidGeometry } from './humanoid/geometry';
import { Skeleton } from './humanoid/skeleton';
import { VehicleModel } from './VehicleModel';

/** A vehicle's mesh: placed by pose, leans into turns (moped) and shows its driver while driven. */
export class VehicleView {
  /** Position + heading. Attach things that should ride along (crates, lights) here. */
  readonly group = new Group();
  private readonly body = new Group();
  private readonly model: VehicleModel;
  private readonly rider: Mesh | null;
  private readonly riderGeometry: BufferGeometry | null;
  private readonly riderMaterial: MeshStandardMaterial | null;
  private lean = 0;

  constructor(
    private readonly def: VehicleDef,
    humanoid: HumanoidDef,
  ) {
    this.model = new VehicleModel(def.model);
    this.body.add(this.model.group);
    const r = def.rider;
    if (r) {
      const parts = new HumanoidGeometry(humanoid.dims);
      const [x = 0, y = 0, z = 0] = r.offset;
      this.riderGeometry = bakeHumanoid(
        parts,
        new Skeleton(humanoid.dims),
        r.look,
        humanoid.poses[r.pose] ?? STANDING,
        new Matrix4().makeTranslation(x, y, z),
      );
      parts.dispose();
      this.riderMaterial = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
      this.rider = new Mesh(this.riderGeometry, this.riderMaterial);
      this.rider.castShadow = true;
      this.rider.visible = false;
      this.body.add(this.rider);
    } else {
      this.rider = null;
      this.riderGeometry = null;
      this.riderMaterial = null;
    }
    this.group.add(this.body);
  }

  update(pose: VehiclePose, occupied: boolean, dt: number): void {
    this.group.position.set(pose.x, 0, pose.z);
    this.group.rotation.y = pose.h;
    if (this.rider) this.rider.visible = occupied;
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
    this.riderGeometry?.dispose();
    this.riderMaterial?.dispose();
    this.body.clear();
    this.group.clear();
  }
}
