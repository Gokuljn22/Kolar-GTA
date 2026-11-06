import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { CharacterDef } from '../core/characterTypes';
import { clamp } from '../core/math';
import type { PedDef } from '../core/pedTypes';
import type { Ped } from '../systems/PedestrianSystem';

const HALF = 0.5;
const SIDES = [-1, 1] as const;
const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);

/** All pedestrians drawn with four InstancedMeshes: legs, arms, torsos, heads. */
export class PedestrianView {
  readonly group = new Group();
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly material = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly legs: InstancedMesh;
  private readonly arms: InstancedMesh;
  private readonly torsos: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly root = new Matrix4();
  private readonly part = new Matrix4();
  private readonly out = new Matrix4();
  private readonly pos = new Vector3();
  private readonly scale = new Vector3();
  private readonly qa = new Quaternion();
  private readonly qb = new Quaternion();
  private readonly one = new Vector3(1, 1, 1);

  constructor(
    private readonly peds: readonly Ped[],
    private readonly body: CharacterDef['body'],
    private readonly def: Pick<PedDef, 'gait' | 'knock'>,
  ) {
    const n = peds.length;
    const make = (count: number): InstancedMesh => {
      const m = new InstancedMesh(this.geometry, this.material, count);
      m.frustumCulled = false;
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    this.legs = make(n * 2);
    this.arms = make(n * 2);
    this.torsos = make(n);
    this.heads = make(n);
    const c = new Color();
    peds.forEach((p, i) => {
      this.torsos.setColorAt(i, c.set(p.shirt));
      this.heads.setColorAt(i, c.set(p.skin));
      for (let s = 0; s < 2; s++) {
        this.legs.setColorAt(i * 2 + s, c.set(p.pants));
        this.arms.setColorAt(i * 2 + s, c.set(p.skin));
      }
    });
    this.update();
  }

  update(): void {
    const b = this.body;
    const g = this.def.gait;
    this.peds.forEach((p, i) => {
      this.root.compose(
        this.pos.set(p.x, p.fall * this.def.knock.lieLift, p.z),
        this.qa
          .setFromAxisAngle(Y_AXIS, p.h)
          .multiply(this.qb.setFromAxisAngle(X_AXIS, p.fall * Math.PI * HALF)),
        this.one,
      );
      const swing = Math.sin(p.phase) * g.amplitude * clamp(p.speed / g.refSpeed, 0, 1.3);
      this.place(this.torsos, i, 0, b.legH + b.torsoH * HALF, 0, 0, b.torsoW, b.torsoH, b.torsoD);
      this.place(
        this.heads,
        i,
        0,
        b.legH + b.torsoH + b.headS * HALF,
        0,
        0,
        b.headS,
        b.headS,
        b.headS,
      );
      SIDES.forEach((side, s) => {
        this.limb(
          this.legs,
          i * 2 + s,
          side * b.legX,
          b.legH,
          side * swing,
          b.legW,
          b.legH,
          b.legD,
        );
        this.limb(
          this.arms,
          i * 2 + s,
          side * b.armX,
          b.legH + b.torsoH - b.armW * HALF,
          -side * swing,
          b.armW,
          b.armH,
          b.armD,
        );
      });
    });
    for (const m of [this.legs, this.arms, this.torsos, this.heads])
      m.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    [this.legs, this.arms, this.torsos, this.heads].forEach((m) => m.dispose());
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }

  /** A box centred at (x, y, z) in body space. */
  private place(
    mesh: InstancedMesh,
    index: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    w: number,
    h: number,
    d: number,
  ): void {
    this.part.compose(
      this.pos.set(x, y, z),
      this.qa.setFromAxisAngle(X_AXIS, angle),
      this.scale.set(w, h, d),
    );
    mesh.setMatrixAt(index, this.out.multiplyMatrices(this.root, this.part));
  }

  /** A limb hinged at (x, y, z) that hangs down and swings about the x axis. */
  private limb(
    mesh: InstancedMesh,
    index: number,
    x: number,
    y: number,
    angle: number,
    w: number,
    h: number,
    d: number,
  ): void {
    this.qa.setFromAxisAngle(X_AXIS, angle);
    // Centre of the limb sits h/2 below the hinge, rotated with it.
    this.pos
      .set(0, -h * HALF, 0)
      .applyQuaternion(this.qa)
      .add(this.scale.set(x, y, 0));
    this.part.compose(this.pos, this.qa, this.scale.set(w, h, d));
    mesh.setMatrixAt(index, this.out.multiplyMatrices(this.root, this.part));
  }
}
