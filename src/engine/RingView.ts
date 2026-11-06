import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
} from 'three';
import type { MissionDef, RingDef } from '../core/missionTypes';

const TORUS_RADIAL = 8;
const TORUS_TUBULAR = 48;
const BEAM_SEGMENTS = 32;

/** One glowing ring + light beam, moved and recoloured to mark the current target. */
export class RingView {
  readonly group = new Group();
  private readonly torusMat = new MeshBasicMaterial({ blending: AdditiveBlending });
  private readonly beamMat = new MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
  });
  private readonly torus: Mesh;
  private readonly beam: Mesh;
  private radius = 1;

  constructor(private readonly cfg: MissionDef['ring']) {
    // Unit-radius geometry, scaled to the ring's real radius in show().
    this.torus = new Mesh(
      new TorusGeometry(1, cfg.tube, TORUS_RADIAL, TORUS_TUBULAR),
      this.torusMat,
    );
    this.torus.rotation.x = Math.PI / 2;
    this.beam = new Mesh(
      new CylinderGeometry(1, 1, cfg.beamHeight, BEAM_SEGMENTS, 1, true),
      this.beamMat,
    );
    this.beam.position.y = cfg.beamHeight / 2;
    this.group.add(this.torus, this.beam);
    this.group.visible = false;
  }

  show(ring: RingDef): void {
    this.radius = ring.radius;
    this.group.position.set(ring.x, this.cfg.lift, ring.z);
    this.torusMat.color.set(new Color(ring.color));
    this.beamMat.color.set(new Color(ring.color));
    this.group.visible = true;
  }

  update(timeSeconds: number): void {
    const pulse = 1 + Math.sin(timeSeconds * this.cfg.pulseSpeed) * this.cfg.pulseAmount;
    this.torus.scale.set(this.radius * pulse, this.radius * pulse, 1);
    this.beam.scale.set(this.radius, 1, this.radius);
    this.beamMat.opacity = this.cfg.beamOpacity * pulse;
  }

  dispose(): void {
    this.torus.geometry.dispose();
    this.beam.geometry.dispose();
    this.torusMat.dispose();
    this.beamMat.dispose();
    this.group.clear();
  }
}
