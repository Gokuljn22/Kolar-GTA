import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { LampSpec, StreetlightsDef } from '../../core/townTypes';

const POOL_SEGMENTS = 20;
const POOL_LIFT = 0.07;
const FLAT = -Math.PI / 2;

/** Streetlight lamp heads (glow at night) and soft light pools on the road. */
export class LampView {
  readonly group = new Group();
  private readonly headGeo = new BoxGeometry(1, 1, 1);
  private readonly poolGeo = new CircleGeometry(1, POOL_SEGMENTS);
  private readonly headMat: MeshStandardMaterial;
  private readonly poolMat: MeshBasicMaterial;
  private readonly heads: InstancedMesh;
  private readonly pools: InstancedMesh;

  constructor(
    lamps: readonly LampSpec[],
    private readonly def: StreetlightsDef,
  ) {
    this.headMat = new MeshStandardMaterial({
      color: def.headColor,
      emissive: new Color(def.emissiveColor),
      emissiveIntensity: 0,
    });
    this.poolMat = new MeshBasicMaterial({
      color: def.poolColor,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.heads = new InstancedMesh(this.headGeo, this.headMat, lamps.length);
    this.pools = new InstancedMesh(this.poolGeo, this.poolMat, lamps.length);
    const m = new Matrix4();
    const noTurn = new Quaternion();
    const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), FLAT);
    lamps.forEach((l, i) => {
      const alongX = l.dz !== 0; // road runs along x, so the head is long in x
      const size = alongX
        ? new Vector3(def.headLength, def.headThickness, def.headWidth)
        : new Vector3(def.headWidth, def.headThickness, def.headLength);
      m.compose(
        new Vector3(l.x + l.dx * def.headReach, def.poleHeight, l.z + l.dz * def.headReach),
        noTurn,
        size,
      );
      this.heads.setMatrixAt(i, m);
      m.compose(
        new Vector3(l.x + l.dx * def.poolReach, POOL_LIFT, l.z + l.dz * def.poolReach),
        flat,
        new Vector3(def.poolRadius, def.poolRadius, 1),
      );
      this.pools.setMatrixAt(i, m);
    });
    this.heads.frustumCulled = false;
    this.pools.frustumCulled = false;
    this.group.add(this.heads, this.pools);
  }

  setNight(n: number): void {
    this.headMat.emissiveIntensity = n * this.def.emissive;
    this.poolMat.opacity = n * this.def.poolOpacity;
    this.pools.visible = n > 0.01;
  }

  dispose(): void {
    this.heads.dispose();
    this.pools.dispose();
    this.headGeo.dispose();
    this.poolGeo.dispose();
    this.headMat.dispose();
    this.poolMat.dispose();
    this.group.clear();
  }
}
