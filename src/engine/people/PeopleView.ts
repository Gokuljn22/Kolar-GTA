import {
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { AnimBlender } from '../../core/anim';
import { phaseRate } from '../../core/gait';
import type { HumanoidDef, JointAngles, PersonFrame, PersonSpec } from '../../core/humanoidTypes';
import { wears } from '../humanoid/bake';
import { HumanoidGeometry, type PartSpec } from '../humanoid/geometry';
import { makeSegments, Skeleton } from '../humanoid/skeleton';
import type { PeopleRenderer } from './CharacterFactory';

const Y_AXIS = new Vector3(0, 1, 0);
const X_AXIS = new Vector3(1, 0, 0);
/** Reduced-detail people refresh their animation every this many frames. */
const REDUCED_EVERY = 3;
/** A person is drawn with the lower legs/torso etc. in about this many instanced layers. */
const HALF = 0.5;

interface Layer {
  part: PartSpec;
  mesh: InstancedMesh;
  /** Slot of each person in this layer, or -1 when they do not wear the part. */
  slot: number[];
}

interface Walker {
  blender: AnimBlender;
  phase: number;
  /** Time not yet animated because this person was skipped for a few frames. */
  pending: number;
  hidden: boolean;
}

/**
 * Draws any number of people with a dozen InstancedMeshes (body parts shared by everyone,
 * tinted per person). Animation is procedural: AnimBlender picks the pose for each state and
 * crossfades between states. Far people are drawn at a reduced rate or not at all.
 */
export class PeopleView implements PeopleRenderer {
  readonly group = new Group();
  private readonly parts: HumanoidGeometry;
  private readonly skeleton: Skeleton;
  private readonly segments = makeSegments();
  private readonly zoneMat = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly detailMat = new MeshStandardMaterial({ vertexColors: true, flatShading: true });
  private readonly layers: Layer[] = [];
  private readonly walkers: Walker[];
  private readonly root = new Matrix4();
  private readonly hiddenMatrix = new Matrix4().makeScale(0, 0, 0);
  private readonly pos = new Vector3();
  private readonly scale = new Vector3();
  private readonly qa = new Quaternion();
  private readonly qb = new Quaternion();
  private tick = 0;

  constructor(
    private readonly specs: readonly PersonSpec[],
    private readonly humanoid: HumanoidDef,
  ) {
    this.parts = new HumanoidGeometry(humanoid.dims);
    this.skeleton = new Skeleton(humanoid.dims);
    this.walkers = specs.map(() => ({
      blender: new AnimBlender(humanoid),
      phase: 0,
      pending: 0,
      hidden: false,
    }));
    const tint = new Color();
    for (const part of this.parts.parts) {
      const slot: number[] = [];
      let members = 0;
      for (const s of specs) slot.push(wears(part, s.look) ? members++ : -1);
      if (members === 0) continue;
      const per = part.segments.length;
      const material = part.zone === 'detail' ? this.detailMat : this.zoneMat;
      const mesh = new InstancedMesh(part.geometry, material, members * per);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      specs.forEach((s, i) => {
        const at = slot[i] as number;
        if (at < 0 || part.zone === 'detail') return;
        tint.set(s.look[part.zone]);
        for (let k = 0; k < per; k++) mesh.setColorAt(at * per + k, tint);
      });
      this.layers.push({ part, mesh, slot });
      this.group.add(mesh);
    }
  }

  update(frames: readonly PersonFrame[], dt: number): void {
    this.tick++;
    frames.forEach((f, i) => {
      const w = this.walkers[i];
      const spec = this.specs[i];
      if (!w || !spec) return;
      if (f.detail === 0) {
        if (!w.hidden) this.writeAll(i, this.hiddenMatrix);
        w.hidden = true;
        return;
      }
      w.pending += dt;
      if (f.detail === 1 && w.hidden === false && (this.tick + i) % REDUCED_EVERY !== 0) return;
      this.pose(i, w, spec, f, w.pending);
      w.pending = 0;
      w.hidden = false;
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

  private pose(i: number, w: Walker, spec: PersonSpec, f: PersonFrame, dt: number): void {
    const g = this.humanoid.gait;
    const dims = this.humanoid.dims;
    // Cadence follows ground speed and leg length, so planted feet do not slide.
    w.phase += phaseRate(f.speed, g, dims.hipY, spec.height, spec.posture.gaitScale) * dt;
    const out = w.blender.step(dt, f.state, w.phase, f.speed / g.refSpeed, spec.posture.gaitScale);
    const joints = this.posture(out.joints, spec);

    this.qa.setFromAxisAngle(Y_AXIS, f.heading);
    this.qb.setFromAxisAngle(X_AXIS, out.pitch);
    this.root.compose(
      this.pos.set(
        f.x,
        (f.lift ?? 0) + (out.sink + this.kneeSink(spec) + joints.bob) * spec.height,
        f.z,
      ),
      this.qa.multiply(this.qb),
      this.scale.setScalar(spec.height),
    );
    this.skeleton.compute(this.root, joints, spec.shape, f.lookYaw, this.segments);
    this.write(i);
  }

  /** Stooped, bent-knee standing habits (elderly) on top of whatever the animation asks for. */
  private posture(j: JointAngles, spec: PersonSpec): JointAngles {
    const p = spec.posture;
    if (p.stoop === 0 && p.kneeBend === 0) return j;
    return {
      ...j,
      lean: j.lean + p.stoop,
      kneeL: j.kneeL + p.kneeBend,
      kneeR: j.kneeR + p.kneeBend,
      hipL: j.hipL + p.kneeBend * HALF,
      hipR: j.hipR + p.kneeBend * HALF,
    };
  }

  /** Bent knees lower the hips a little; keep the feet on the ground. */
  private kneeSink(spec: PersonSpec): number {
    const k = spec.posture.kneeBend * HALF;
    return -(this.humanoid.dims.thigh + this.humanoid.dims.shin) * (1 - Math.cos(k));
  }

  private write(person: number): void {
    for (const layer of this.layers) {
      const s = layer.slot[person] as number;
      if (s < 0) continue;
      const per = layer.part.segments.length;
      layer.part.segments.forEach((key, k) =>
        layer.mesh.setMatrixAt(s * per + k, this.segments[key]),
      );
    }
  }

  private writeAll(person: number, m: Matrix4): void {
    for (const layer of this.layers) {
      const s = layer.slot[person] as number;
      if (s < 0) continue;
      const per = layer.part.segments.length;
      for (let k = 0; k < per; k++) layer.mesh.setMatrixAt(s * per + k, m);
    }
  }
}
