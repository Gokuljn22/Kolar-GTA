import { blendPose, gait, STANDING } from './gait';
import type { AnimState, Gesture, GestureCurve, HumanoidDef, JointAngles } from './humanoidTypes';
import { clamp, lerp } from './math';

/** One frame of animation: joint angles, how far the body has tipped over, and how far it sank. */
export interface AnimOut {
  joints: JointAngles;
  /** Tip forward about the feet (radians): PI/2 = lying face down. */
  pitch: number;
  /** Vertical drop (m): sitting, landing, crouching. */
  sink: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
const FULL_TURN = Math.PI / 2;

const curve = (c: GestureCurve, t: number): number =>
  (c[0] ?? 0) + (c[1] ?? 0) * Math.sin(t * (c[2] ?? 1));

function gesture(g: Gesture, t: number): JointAngles {
  return {
    ...STANDING,
    shoulderR: curve(g.shoulderR, t),
    elbowR: curve(g.elbowR, t),
    shoulderL: curve(g.shoulderL, t),
    elbowL: curve(g.elbowL, t),
    lean: curve(g.lean, t),
  };
}

/** Pure: the pose a state asks for, `time` seconds after the state began. */
export function targetPose(
  def: HumanoidDef,
  state: AnimState,
  time: number,
  phase: number,
  amount: number,
  gaitScale: number,
): AnimOut {
  const a = def.anim;
  const poses = def.poses;
  const still = (joints: JointAngles, sink = 0, pitch = 0): AnimOut => ({ joints, pitch, sink });
  switch (state) {
    case 'walk':
    case 'run':
      return still(gait(phase, amount, def.gait, gaitScale));
    case 'sit':
      return still(poses.sit ?? STANDING, a.sitSink);
    case 'talk':
      return still(gesture(def.gestures.talk, time));
    case 'wave':
      return still(gesture(def.gestures.wave, time));
    case 'fall': {
      const p = smooth(clamp(time / a.fallTime, 0, 1));
      return still(blendPose(STANDING, poses.down ?? STANDING, p), 0, p * FULL_TURN);
    }
    case 'getup': {
      const p = 1 - smooth(clamp(time / a.getupTime, 0, 1));
      return still(blendPose(STANDING, poses.down ?? STANDING, p), 0, p * FULL_TURN);
    }
    case 'jump':
      return still(poses.air ?? STANDING);
    case 'land': {
      const t = smooth(clamp(time / a.landTime, 0, 1));
      return still(blendPose(poses.land ?? STANDING, STANDING, t), a.landSink * (1 - t));
    }
    case 'exit': {
      const t = smooth(clamp(time / a.exitTime, 0, 1));
      return still(blendPose(poses.crouch ?? STANDING, STANDING, t), a.crouchSink * (1 - t));
    }
    default:
      return still(STANDING);
  }
}

function blendOut(a: AnimOut, b: AnimOut, t: number): AnimOut {
  return {
    joints: blendPose(a.joints, b.joints, t),
    pitch: lerp(a.pitch, b.pitch, t),
    sink: lerp(a.sink, b.sink, t),
  };
}

/**
 * Plays animation states and crossfades between them (0.25 s by default), so a person never
 * snaps from one pose to another.
 */
export class AnimBlender {
  private state: AnimState = 'idle';
  private time = 0;
  private fade = 1;
  private from: AnimOut | null = null;
  private last: AnimOut = { joints: STANDING, pitch: 0, sink: 0 };

  constructor(private readonly def: HumanoidDef) {}

  get current(): AnimState {
    return this.state;
  }

  step(dt: number, state: AnimState, phase: number, amount: number, gaitScale: number): AnimOut {
    if (state !== this.state) {
      this.from = this.last;
      this.state = state;
      this.time = 0;
      this.fade = 0;
    }
    this.time += dt;
    const target = targetPose(this.def, state, this.time, phase, amount, gaitScale);
    this.fade = Math.min(1, this.fade + dt / this.def.anim.blend);
    this.last =
      this.from && this.fade < 1 ? blendOut(this.from, target, smooth(this.fade)) : target;
    return this.last;
  }
}
