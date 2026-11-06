import type { GaitDef, JointAngles } from './humanoidTypes';
import { clamp, lerp } from './math';

export const STANDING: JointAngles = {
  hipL: 0,
  hipR: 0,
  kneeL: 0,
  kneeR: 0,
  shoulderL: 0,
  shoulderR: 0,
  elbowL: 0,
  elbowR: 0,
  lean: 0,
  bob: 0,
};

/** Past walking speed the stride grows slowly: running is quicker, not hugely wider. */
export function gaitAmount(amount: number, g: GaitDef): number {
  const raw = clamp(amount, 0, g.maxAmount);
  return raw <= 1 ? raw : 1 + (raw - 1) * g.runGain;
}

/**
 * Pure walk/run cycle. `phase` advances with distance walked; `amount` is 0 standing,
 * 1 walking, up to maxAmount running. Legs swing opposite each other, knees bend only while
 * a leg swings forward, arms swing against the legs and the elbows bend more when running.
 * `scale` shortens the steps (elderly, sarees).
 */
export function gait(phase: number, amount: number, g: GaitDef, scale = 1): JointAngles {
  const a = gaitAmount(amount, g);
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const swing = g.hip * a * s * scale;
  const armSwing = g.shoulder * a * s * scale;
  return {
    hipL: swing,
    hipR: -swing,
    kneeL: g.knee * a * Math.max(0, c) * scale,
    kneeR: g.knee * a * Math.max(0, -c) * scale,
    shoulderL: -armSwing,
    shoulderR: armSwing,
    elbowL: g.elbowRest + a * (g.elbowBase + g.elbowAmp * Math.max(0, s)),
    elbowR: g.elbowRest + a * (g.elbowBase + g.elbowAmp * Math.max(0, -s)),
    lean: g.lean * a,
    // Highest where the legs cross, lowest at full stride.
    bob: g.bob * a * c * c,
  };
}

/**
 * Pure: how fast the walking cycle must turn (radians per second) so the planted foot moves
 * back at exactly the ground speed. Half a cycle (PI of phase) covers one step of length
 * 2 * hipSwing * legLength, so shorter legs or smaller swings need a quicker cadence.
 */
export function phaseRate(
  speed: number,
  g: GaitDef,
  legLength: number,
  scale: number,
  gaitScale: number,
): number {
  if (speed <= 0) return 0;
  const a = Math.max(gaitAmount(speed / g.refSpeed, g), 1e-3);
  return (Math.PI * speed) / (2 * g.hip * gaitScale * a * legLength * scale);
}

/** Pure: blend two poses, t = 0 gives `a`, t = 1 gives `b`. */
export function blendPose(a: JointAngles, b: JointAngles, t: number): JointAngles {
  const mix = (x: number, y: number): number => lerp(x, y, t);
  return {
    hipL: mix(a.hipL, b.hipL),
    hipR: mix(a.hipR, b.hipR),
    kneeL: mix(a.kneeL, b.kneeL),
    kneeR: mix(a.kneeR, b.kneeR),
    shoulderL: mix(a.shoulderL, b.shoulderL),
    shoulderR: mix(a.shoulderR, b.shoulderR),
    elbowL: mix(a.elbowL, b.elbowL),
    elbowR: mix(a.elbowR, b.elbowR),
    lean: mix(a.lean, b.lean),
    bob: mix(a.bob, b.bob),
  };
}
