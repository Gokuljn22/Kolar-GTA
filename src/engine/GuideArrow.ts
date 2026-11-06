import { BoxGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { bearing } from '../core/math';
import type { MissionDef } from '../core/missionTypes';

const SHAFT_RATIO = 0.55;
const HEAD_RATIO = 0.45;
const SHAFT_THICKNESS = 0.4;
const HEAD_SEGMENTS = 4;

/** Flat arrow floating above the auto, pointing at the current target. */
export class GuideArrow {
  readonly group = new Group();
  private readonly material: MeshBasicMaterial;
  private readonly shaftGeo: BoxGeometry;
  private readonly headGeo: ConeGeometry;

  constructor(private readonly cfg: MissionDef['arrow']) {
    this.material = new MeshBasicMaterial({ color: cfg.color });
    const shaftLen = cfg.length * SHAFT_RATIO;
    const headLen = cfg.length * HEAD_RATIO;
    this.shaftGeo = new BoxGeometry(cfg.width * SHAFT_THICKNESS, cfg.width * 0.2, shaftLen);
    this.headGeo = new ConeGeometry(cfg.width / 2, headLen, HEAD_SEGMENTS);
    const shaft = new Mesh(this.shaftGeo, this.material);
    shaft.position.z = -headLen / 2;
    const head = new Mesh(this.headGeo, this.material);
    head.rotation.x = Math.PI / 2; // cone tip toward +z
    head.position.z = shaftLen / 2;
    this.group.add(shaft, head);
    this.group.visible = false;
  }

  update(carX: number, carZ: number, targetX: number, targetZ: number, time: number): void {
    const bob = Math.sin(time * this.cfg.bobSpeed) * this.cfg.bob;
    this.group.position.set(carX, this.cfg.height + bob, carZ);
    this.group.rotation.y = bearing(targetX - carX, targetZ - carZ);
    this.group.visible = true;
  }

  dispose(): void {
    this.shaftGeo.dispose();
    this.headGeo.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
