import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { blendPose, gait, STANDING } from '../core/gait';
import type { HumanoidDef } from '../core/humanoidTypes';
import type { PedDef } from '../core/pedTypes';
import type { Ped } from '../systems/PedestrianSystem';
import { wears } from './humanoid/bake';
import { HumanoidGeometry, type PartSpec } from './humanoid/geometry';
import { makeSegments, Skeleton } from './humanoid/skeleton';

const HALF_TURN = Math.PI / 2;
const Y_AXIS = new Vector3(0, 1, 0);
const X_AXIS = new Vector3(1, 0, 0);

interface Layer {
  part: PartSpec;
  mesh: InstancedMesh;
  /** Slot of each pedestrian in this layer, or -1 when they do not wear the part. */
  slot: number[];
}

/**
 * All pedestrians in a dozen InstancedMeshes (pelvis, torso, head, face, hair, dress, arms,
 * legs, shoes). Each person has their own skin, hair, clothes, height and build.
 */
export class PedestrianView {
  readonly group = new Group();
  private readonly parts: HumanoidGeometry;
  private readonly skeleton: Skeleton;
  private readonly segments = makeSegments();
  private readonly zoneMat = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly detailMat = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
  private readonly layers: Layer[] = [];
  private readonly root = new Matrix4();
  private readonly lift = new Matrix4();
  private readonly pos = new Vector3();
  private readonly scale = new Vector3();
  private readonly qa = new Quaternion();
  private readonly qb = new Quaternion();

  constructor(
    private readonly peds: readonly Ped[],
    private readonly humanoid: HumanoidDef,
    private readonly knock: PedDef['knock'],
  ) {
    this.parts = new HumanoidGeometry(humanoid.dims);
    this.skeleton = new Skeleton(humanoid.dims);
    const tint = new Color();
    for (const part of this.parts.parts) {
      const slot: number[] = [];
      let members = 0;
      for (const p of peds) {
        slot.push(wears(part, p.look) ? members++ : -1);
      }
      if (members === 0) continue;
      const per = part.segments.length;
      const material = part.zone === 'detail' ? this.detailMat : this.zoneMat;
      const mesh = new InstancedMesh(part.geometry, material, members * per);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      peds.forEach((p, i) => {
        const s = slot[i] as number;
        if (s < 0 || part.zone === 'detail') return;
        tint.set(p.look[part.zone]);
        for (let k = 0; k < per; k++) mesh.setColorAt(s * per + k, tint);
      });
      this.layers.push({ part, mesh, slot });
      this.group.add(mesh);
    }
    this.update();
  }

  update(): void {
    const g = this.humanoid.gait;
    const down = this.humanoid.poses.down ?? STANDING;
    this.peds.forEach((p, i) => {
      this.qa.setFromAxisAngle(Y_AXIS, p.h);
      this.qb.setFromAxisAngle(X_AXIS, p.fall * HALF_TURN);
      this.root.compose(
        this.pos.set(p.x, p.fall * this.knock.lieLift, p.z),
        this.qa.multiply(this.qb),
        this.scale.set(p.look.build * p.look.scale, p.look.scale, p.look.scale),
      );
      const walking = gait(p.phase, p.speed / g.refSpeed, g);
      const joints = p.fall > 0 ? blendPose(walking, down, p.fall) : walking;
      this.root.multiply(this.lift.makeTranslation(0, joints.bob, 0));
      this.skeleton.compute(this.root, joints, this.segments);
      for (const layer of this.layers) {
        const s = layer.slot[i] as number;
        if (s < 0) continue;
        const per = layer.part.segments.length;
        layer.part.segments.forEach((key, k) =>
          layer.mesh.setMatrixAt(s * per + k, this.segments[key]),
        );
      }
    });
    for (const layer of this.layers) layer.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.layers.forEach((l) => l.mesh.dispose());
    this.parts.dispose();
    this.zoneMat.dispose();
    this.detailMat.dispose();
    this.group.clear();
    this.layers.length = 0;
  }
}
