import { Group, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import type { CharacterDef } from '../core/characterTypes';
import { gait, STANDING } from '../core/gait';
import type { HumanoidDef, JointAngles } from '../core/humanoidTypes';
import type { FootPose } from '../systems/FootSystem';
import { wears } from './humanoid/bake';
import { HumanoidGeometry, type SegmentKey, type Zone } from './humanoid/geometry';
import { makeSegments, NEUTRAL_SHAPE, Skeleton } from './humanoid/skeleton';

interface Piece {
  mesh: Mesh;
  key: SegmentKey;
}

/** The player on foot: a jointed low-poly person with a face, hair, hands and shoes. */
export class CharacterModel {
  readonly group = new Group();
  private readonly geometry: HumanoidGeometry;
  private readonly skeleton: Skeleton;
  private readonly segments = makeSegments();
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly pieces: Piece[] = [];
  private readonly body = new Matrix4();
  private phase = 0;

  constructor(
    def: CharacterDef,
    private readonly humanoid: HumanoidDef,
  ) {
    this.geometry = new HumanoidGeometry(humanoid.dims);
    this.skeleton = new Skeleton(humanoid.dims);
    const mats = new Map<Zone, MeshStandardMaterial>();
    const materialFor = (zone: Zone): MeshStandardMaterial => {
      let m = mats.get(zone);
      if (!m) {
        m =
          zone === 'detail'
            ? new MeshStandardMaterial({ vertexColors: true, flatShading: true })
            : new MeshStandardMaterial({ color: def.look[zone], flatShading: true });
        mats.set(zone, m);
        this.materials.push(m);
      }
      return m;
    };
    for (const part of this.geometry.parts) {
      if (!wears(part, def.look)) continue;
      for (const key of part.segments) {
        const mesh = new Mesh(part.geometry, materialFor(part.zone));
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        this.pieces.push({ mesh, key });
        this.group.add(mesh);
      }
    }
    this.group.visible = false;
  }

  /** Place the person and animate walking, running or jumping by how fast they move. */
  update(pose: FootPose, dt: number): void {
    const g = this.humanoid.gait;
    this.phase += pose.speed * dt * g.stride;
    const joints: JointAngles = pose.grounded
      ? gait(this.phase, pose.speed / g.refSpeed, g)
      : (this.humanoid.poses.air ?? STANDING);
    this.body.makeRotationY(pose.h).setPosition(pose.x, pose.y + joints.bob, pose.z);
    this.skeleton.compute(this.body, joints, NEUTRAL_SHAPE, 0, this.segments);
    for (const { mesh, key } of this.pieces) {
      mesh.matrix.copy(this.segments[key]);
      mesh.matrixWorldNeedsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.materials.forEach((m) => m.dispose());
    this.group.clear();
    this.pieces.length = 0;
  }
}
