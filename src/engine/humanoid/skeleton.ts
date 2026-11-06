import { Matrix4 } from 'three';
import type { BodyShape, HumanoidDims, JointAngles } from '../../core/humanoidTypes';
import type { SegmentKey } from './geometry';

export type SegmentMatrices = Record<SegmentKey, Matrix4>;

const SEGMENT_KEYS: readonly SegmentKey[] = [
  'lower',
  'torso',
  'upper',
  'head',
  'thighL',
  'thighR',
  'shinL',
  'shinR',
  'shoeL',
  'shoeR',
  'upperArmL',
  'upperArmR',
  'forearmL',
  'forearmR',
];

/** An average adult. */
export const NEUTRAL_SHAPE: BodyShape = {
  torsoW: 1,
  torsoD: 1,
  hipW: 1,
  legThick: 1,
  armThick: 1,
  headScale: 1,
};

export function makeSegments(): SegmentMatrices {
  const out = {} as SegmentMatrices;
  for (const k of SEGMENT_KEYS) out[k] = new Matrix4();
  return out;
}

/**
 * Turns joint angles into one matrix per body segment. Sign rules: a positive hip or shoulder
 * swings the limb forward, a positive knee or elbow bends it (shin back, forearm forward), a
 * positive lean tips the upper body forward about the hips. The body shape widens the torso
 * and hips, thickens the limbs and enlarges the head WITHOUT changing the joint chain, so a
 * heavy person walks with the same cycle as a lean one.
 */
export class Skeleton {
  private readonly step = new Matrix4();
  private readonly spin = new Matrix4();
  private readonly size = new Matrix4();
  private readonly joint = {
    thighL: new Matrix4(),
    thighR: new Matrix4(),
    shinL: new Matrix4(),
    shinR: new Matrix4(),
    upperArmL: new Matrix4(),
    upperArmR: new Matrix4(),
  };

  constructor(private readonly d: HumanoidDims) {}

  /**
   * `body` is the body's world matrix (origin between the feet). `headYaw` turns the head
   * left/right of the body. Results go into `out`.
   */
  compute(
    body: Matrix4,
    p: JointAngles,
    shape: BodyShape,
    headYaw: number,
    out: SegmentMatrices,
  ): void {
    const d = this.d;
    out.lower.copy(body).multiply(this.scale(shape.hipW, 1, shape.hipW));
    // The upper body leans about the hips.
    out.upper
      .copy(body)
      .multiply(this.move(0, d.hipY, 0))
      .multiply(this.turn(p.lean))
      .multiply(this.move(0, -d.hipY, 0));
    out.torso.copy(out.upper).multiply(this.scale(shape.torsoW, 1, shape.torsoD));

    // Head: enlarged and turned about the neck.
    const neckY = d.torso.y + d.torso.h;
    out.head
      .copy(out.upper)
      .multiply(this.move(0, neckY, 0))
      .multiply(this.spin.makeRotationY(headYaw))
      .multiply(this.scale(shape.headScale, shape.headScale, shape.headScale))
      .multiply(this.move(0, -neckY, 0));

    this.leg(out, 'L', -1, p.hipL, p.kneeL, shape);
    this.leg(out, 'R', 1, p.hipR, p.kneeR, shape);
    this.arm(out, 'L', -1, p.shoulderL, p.elbowL, shape);
    this.arm(out, 'R', 1, p.shoulderR, p.elbowR, shape);
  }

  private leg(
    out: SegmentMatrices,
    side: 'L' | 'R',
    sign: number,
    hip: number,
    knee: number,
    shape: BodyShape,
  ): void {
    const d = this.d;
    const thigh = this.joint[`thigh${side}`];
    const shin = this.joint[`shin${side}`];
    thigh
      .copy(out.lower)
      .multiply(this.scale(1 / shape.hipW, 1, 1 / shape.hipW))
      .multiply(this.move(sign * d.hipX * shape.hipW, d.hipY, 0))
      .multiply(this.turn(-hip));
    shin
      .copy(thigh)
      .multiply(this.move(0, -d.thigh, 0))
      .multiply(this.turn(knee));
    out[`shoe${side}`].copy(shin).multiply(this.move(0, -d.shin, 0));
    const thick = this.scale(shape.legThick, 1, shape.legThick);
    out[`thigh${side}`].copy(thigh).multiply(thick);
    out[`shin${side}`].copy(shin).multiply(thick);
  }

  private arm(
    out: SegmentMatrices,
    side: 'L' | 'R',
    sign: number,
    shoulder: number,
    elbow: number,
    shape: BodyShape,
  ): void {
    const d = this.d;
    const upper = this.joint[`upperArm${side}`];
    upper
      .copy(out.upper)
      .multiply(this.move(sign * d.shoulderX * shape.torsoW, d.shoulderY, 0))
      .multiply(this.turn(-shoulder));
    const forearm = out[`forearm${side}`];
    forearm
      .copy(upper)
      .multiply(this.move(0, -d.upperArm, 0))
      .multiply(this.turn(-elbow));
    const thick = this.scale(shape.armThick, 1, shape.armThick);
    out[`upperArm${side}`].copy(upper).multiply(thick);
    forearm.multiply(thick);
  }

  private move(x: number, y: number, z: number): Matrix4 {
    return this.step.makeTranslation(x, y, z);
  }

  private turn(angle: number): Matrix4 {
    return this.spin.makeRotationX(angle);
  }

  private scale(x: number, y: number, z: number): Matrix4 {
    return this.size.makeScale(x, y, z);
  }
}
