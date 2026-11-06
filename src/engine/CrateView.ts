import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { stepBody, type FlyingBody } from '../core/ballistics';
import type { MissionDef } from '../core/missionTypes';

interface Flying {
  mesh: Mesh;
  body: FlyingBody;
  rest: number;
}

/** Crates on the auto's rack, plus crates that fly off after a hard crash. */
export class CrateView {
  /** Add to the scene: holds crates that are in flight or lying on the road. */
  readonly world = new Group();
  private readonly geometry: BoxGeometry;
  private readonly material: MeshStandardMaterial;
  private readonly slots: Mesh[] = [];
  private readonly flying: Flying[] = [];
  private readonly tmp = new Vector3();

  constructor(
    private readonly rack: Object3D,
    private readonly cfg: Pick<MissionDef, 'crate' | 'slots' | 'fly'>,
  ) {
    this.geometry = new BoxGeometry(cfg.crate.size, cfg.crate.size, cfg.crate.size);
    this.material = new MeshStandardMaterial({ color: cfg.crate.color, flatShading: true });
    for (const s of cfg.slots) {
      const [x = 0, y = 0, z = 0] = s;
      const mesh = new Mesh(this.geometry, this.material);
      mesh.position.set(x, y, z);
      mesh.visible = false;
      rack.add(mesh);
      this.slots.push(mesh);
    }
  }

  /** Show the first `n` slots. */
  setCount(n: number): void {
    this.slots.forEach((m, i) => (m.visible = i < n));
  }

  /** Throw the crate in slot `index` off the back/side of the auto. */
  launch(index: number): void {
    const slot = this.slots[index];
    if (!slot) return;
    slot.getWorldPosition(this.tmp);
    const h = this.rack.rotation.y;
    const side = Math.random() < 0.5 ? -1 : 1;
    const f = this.cfg.fly;
    const sideSpeed = f.sideSpeed * (0.5 + Math.random() * 0.5);
    const mesh = new Mesh(this.geometry, this.material);
    mesh.position.copy(this.tmp);
    this.world.add(mesh);
    this.flying.push({
      mesh,
      rest: 0,
      body: {
        x: this.tmp.x,
        y: this.tmp.y,
        z: this.tmp.z,
        vx: -Math.sin(h) * f.backSpeed + Math.cos(h) * side * sideSpeed,
        vy: f.upSpeed,
        vz: -Math.cos(h) * f.backSpeed - Math.sin(h) * side * sideSpeed,
      },
    });
  }

  update(dt: number): void {
    const floor = this.cfg.crate.size / 2;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i] as Flying;
      const landed = stepBody(f.body, dt, this.cfg.fly.gravity, floor);
      f.mesh.position.set(f.body.x, f.body.y, f.body.z);
      if (!landed) {
        f.mesh.rotation.x += this.cfg.fly.spin * dt;
        f.mesh.rotation.z += this.cfg.fly.spin * dt * 0.5;
        continue;
      }
      f.rest += dt;
      if (f.rest > this.cfg.fly.restTime) {
        this.world.remove(f.mesh);
        this.flying.splice(i, 1);
      }
    }
  }

  dispose(): void {
    this.slots.forEach((m) => this.rack.remove(m));
    this.slots.length = 0;
    this.flying.length = 0;
    this.world.clear();
    this.geometry.dispose();
    this.material.dispose();
  }
}
