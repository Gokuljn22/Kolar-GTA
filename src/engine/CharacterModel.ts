import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Material } from 'three';
import type { CharacterDef } from '../core/characterTypes';
import { clamp } from '../core/math';
import type { FootPose } from '../systems/FootSystem';

const PIVOT_HEIGHT_RATIO = 0.5;

/** Low-poly person: torso, head, and legs/arms hinged at hips/shoulders so they can swing. */
export class CharacterModel {
  readonly group = new Group();
  private readonly geometries: BoxGeometry[] = [];
  private readonly materials: Material[] = [];
  private readonly legs: Group[] = [];
  private readonly arms: Group[] = [];
  private phase = 0;

  constructor(private readonly def: CharacterDef) {
    const b = def.body;
    const shirt = this.material(b.shirt);
    const pants = this.material(b.pants);
    const skin = this.material(b.skin);

    const torsoY = b.legH + b.torsoH / 2;
    this.addBox(b.torsoW, b.torsoH, b.torsoD, shirt, 0, torsoY, 0, this.group);
    this.addBox(b.headS, b.headS, b.headS, skin, 0, b.legH + b.torsoH + b.headS / 2, 0, this.group);

    for (const side of [-1, 1]) {
      const leg = new Group();
      leg.position.set(side * b.legX, b.legH, 0);
      this.addBox(b.legW, b.legH, b.legD, pants, 0, -b.legH * PIVOT_HEIGHT_RATIO, 0, leg);
      this.group.add(leg);
      this.legs.push(leg);

      const arm = new Group();
      arm.position.set(side * b.armX, b.legH + b.torsoH - b.armW / 2, 0);
      this.addBox(b.armW, b.armH, b.armD, shirt, 0, -b.armH * PIVOT_HEIGHT_RATIO, 0, arm);
      this.group.add(arm);
      this.arms.push(arm);
    }
    this.group.visible = false;
  }

  /** Place the model and swing limbs by how fast the person is moving. */
  update(pose: FootPose, dt: number): void {
    const s = this.def.swing;
    this.group.position.set(pose.x, pose.y, pose.z);
    this.group.rotation.y = pose.h;
    this.phase += pose.speed * dt * s.strideRate;
    const amount = pose.grounded ? clamp(pose.speed / this.def.runSpeed, 0, 1) : 0.5;
    const swing = Math.sin(this.phase) * s.amplitude * amount;
    const [legL, legR] = this.legs;
    const [armL, armR] = this.arms;
    if (legL && legR && armL && armR) {
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * s.armFactor;
      armR.rotation.x = swing * s.armFactor;
    }
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.group.clear();
  }

  private material(color: string): Material {
    const m = new MeshStandardMaterial({ color, flatShading: true });
    this.materials.push(m);
    return m;
  }

  private addBox(
    w: number,
    h: number,
    d: number,
    material: Material,
    x: number,
    y: number,
    z: number,
    parent: Group,
  ): void {
    const geo = new BoxGeometry(w, h, d);
    this.geometries.push(geo);
    const mesh = new Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
  }
}
