import { Matrix4 } from 'three';
import type { HumanoidDims, JointAngles } from '../../core/humanoidTypes';
import type { SegmentKey } from './geometry';

export type SegmentMatrices = Record<SegmentKey, Matrix4>;

const SEGMENT_KEYS: readonly SegmentKey[] = [
  'lower',
  'upper',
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

export function makeSegments(): SegmentMatrices {
  const out = {} as SegmentMatrices;
  for (const k of SEGMENT_KEYS) out[k] = new Matrix4();
  return out;
}

/**
 * Turns joint angles into one matrix per body segment. Sign rules: a positive hip or shoulder
 * swings the limb forward, a positive knee or elbow bends it (shin back, forearm forward), a
 * positive lean tips the upper body forward about the hips.
 */
export class Skeleton {
  private readonly step = new Matrix4();
  private readonly spin = new Matrix4();

  constructor(private readonly d: HumanoidDims) {}

  /** `body` is the body's world matrix (origin between the feet). Results go into `out`. */
  compute(body: Matrix4, p: JointAngles, out: SegmentMatrices): void {
    const d = this.d;
    out.lower.copy(body);
    // Upper body leans about the hips.
    out.upper
      .copy(body)
      .multiply(this.move(0, d.hipY, 0))
      .multiply(this.turn(p.lean))
      .multiply(this.move(0, -d.hipY, 0));

    this.leg(out, 'L', -1, p.hipL, p.kneeL);
    this.leg(out, 'R', 1, p.hipR, p.kneeR);
    this.arm(out, 'L', -1, p.shoulderL, p.elbowL);
    this.arm(out, 'R', 1, p.shoulderR, p.elbowR);
  }

  private leg(
    out: SegmentMatrices,
    side: 'L' | 'R',
    sign: number,
    hip: number,
    knee: number,
  ): void {
    const d = this.d;
    const thigh = out[`thigh${side}`];
    const shin = out[`shin${side}`];
    thigh
      .copy(out.lower)
      .multiply(this.move(sign * d.hipX, d.hipY, 0))
      .multiply(this.turn(-hip));
    shin
      .copy(thigh)
      .multiply(this.move(0, -d.thigh, 0))
      .multiply(this.turn(knee));
    out[`shoe${side}`].copy(shin).multiply(this.move(0, -d.shin, 0));
  }

  private arm(
    out: SegmentMatrices,
    side: 'L' | 'R',
    sign: number,
    shoulder: number,
    elbow: number,
  ): void {
    const d = this.d;
    const upper = out[`upperArm${side}`];
    upper
      .copy(out.upper)
      .multiply(this.move(sign * d.shoulderX, d.shoulderY, 0))
      .multiply(this.turn(-shoulder));
    out[`forearm${side}`]
      .copy(upper)
      .multiply(this.move(0, -d.upperArm, 0))
      .multiply(this.turn(-elbow));
  }

  private move(x: number, y: number, z: number): Matrix4 {
    return this.step.makeTranslation(x, y, z);
  }

  private turn(angle: number): Matrix4 {
    return this.spin.makeRotationX(angle);
  }
}
