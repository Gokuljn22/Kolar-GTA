import {
  Color,
  ConeGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { EnvironmentDef } from '../../core/environmentTypes';
import type { OutskirtsDef, TreeSpec } from '../../core/townTypes';

const CROWN_SEGMENTS = 8;

/** Outskirt tree crowns that sway about their trunks. Trunks are static town parts. */
export class TreeSway {
  readonly group = new Group();
  private readonly geometry = new ConeGeometry(0.5, 1, CROWN_SEGMENTS);
  private readonly material = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly mesh: InstancedMesh;
  private readonly phases: number[];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly euler = new Euler();
  private readonly offset = new Vector3();
  private readonly pos = new Vector3();
  private readonly scale: Vector3;

  constructor(
    private readonly trees: readonly TreeSpec[],
    private readonly tree: Pick<OutskirtsDef, 'trunkH' | 'crownD' | 'crownH'>,
    private readonly wind: EnvironmentDef['wind'],
  ) {
    this.mesh = new InstancedMesh(this.geometry, this.material, trees.length);
    const c = new Color();
    this.phases = trees.map((_, i) => ((i * 2.399963) % 1) * wind.phaseSpread);
    trees.forEach((t, i) => this.mesh.setColorAt(i, c.set(t.crownColor)));
    this.scale = new Vector3(tree.crownD, tree.crownH, tree.crownD);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);
    this.update(0, 0);
  }

  /** `rain` is 0..1; wind strength rises toward `rainFactor` times normal. */
  update(time: number, rain: number): void {
    const strength = 1 + (this.wind.rainFactor - 1) * rain;
    const lift = this.tree.trunkH + this.tree.crownH / 2;
    this.trees.forEach((t, i) => {
      const a =
        this.wind.amplitude * strength * Math.sin(time * this.wind.speed + (this.phases[i] ?? 0));
      this.euler.set(a, 0, a * 0.6);
      this.q.setFromEuler(this.euler);
      this.offset.set(0, lift, 0).applyQuaternion(this.q);
      this.pos.set(t.x + this.offset.x, this.offset.y, t.z + this.offset.z);
      this.m.compose(this.pos, this.q, this.scale);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
