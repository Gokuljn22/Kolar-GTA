import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Light, SignalDef, SignalPole } from '../core/signalTypes';

const LAMPS = 3;
const LIGHT_ORDER: readonly Light[] = ['red', 'yellow', 'green'];

/** The red/yellow/green lamps on every signal head. Lit lamp is bright, the others dim. */
export class SignalView {
  readonly group = new Group();
  private readonly geometry: BoxGeometry;
  private readonly material = new MeshBasicMaterial({ color: 0xffffff });
  private readonly mesh: InstancedMesh;
  private readonly lit: Color[];
  private readonly dimmed: Color[];
  private readonly shown: (Light | null)[];

  constructor(
    private readonly poles: readonly SignalPole[],
    private readonly def: SignalDef,
  ) {
    const l = def.lamp;
    this.geometry = new BoxGeometry(l.size, l.size, l.size);
    this.mesh = new InstancedMesh(this.geometry, this.material, poles.length * LAMPS);
    const colors = [l.red, l.yellow, l.green];
    this.lit = colors.map((c) => new Color(c));
    this.dimmed = colors.map((c) => new Color(c).multiplyScalar(l.dim));
    this.shown = poles.map(() => null);

    const m = new Matrix4();
    const q = new Quaternion();
    const one = new Vector3(1, 1, 1);
    poles.forEach((p, i) => {
      // Lamps face oncoming traffic, so they sit on the side opposite to its direction of travel.
      const fx = p.axis === 'x' ? p.dir : 0;
      const fz = p.axis === 'z' ? p.dir : 0;
      for (let k = 0; k < LAMPS; k++) {
        const y = l.ys[k] ?? 0;
        m.compose(new Vector3(p.x - fx * l.inset, y, p.z - fz * l.inset), q, one);
        this.mesh.setMatrixAt(i * LAMPS + k, m);
      }
    });
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  /** `lightFor` gives the current light for a pole's junction and axis. */
  update(lightFor: (junction: number, axis: 'x' | 'z') => Light): void {
    let changed = false;
    this.poles.forEach((p, i) => {
      const light = lightFor(p.junction, p.axis);
      if (this.shown[i] === light) return;
      this.shown[i] = light;
      changed = true;
      LIGHT_ORDER.forEach((name, k) => {
        const colors = name === light ? this.lit : this.dimmed;
        this.mesh.setColorAt(i * LAMPS + k, colors[k] as Color);
      });
    });
    if (changed && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
