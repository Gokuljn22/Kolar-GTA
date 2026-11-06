/** Joint angles in radians. Positive hip/shoulder = forward, knee/elbow = bend, lean = forward. */
export interface JointAngles {
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  shoulderL: number;
  shoulderR: number;
  elbowL: number;
  elbowR: number;
  /** Forward lean of the upper body about the hips. */
  lean: number;
  /** Vertical bounce (m) of the whole body. */
  bob: number;
}

export interface GaitDef {
  /** Radians of gait phase per metre travelled (walking, adult). */
  stride: number;
  hip: number;
  knee: number;
  shoulder: number;
  elbowRest: number;
  elbowBase: number;
  elbowAmp: number;
  lean: number;
  bob: number;
  /** Speed (m/s) that counts as amount 1. */
  refSpeed: number;
  maxAmount: number;
  /** How much of the extra speed above walking turns into bigger swings (0..1). */
  runGain: number;
}

export type Outfit = 'shirt' | 'kurta' | 'saree';

/** What a person looks like: colours, clothes and accessories. Hair style 0 short, 1 long, 2 bun. */
export interface Look {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  /** Second clothing colour: saree, sash, bag. */
  accent: string;
  hairStyle: 0 | 1 | 2;
  outfit: Outfit;
  moustache: boolean;
  bindi: boolean;
  bag: boolean;
}

/** Per-person multipliers on body parts (heavy = wider torso and hips, child = bigger head). */
export interface BodyShape {
  torsoW: number;
  torsoD: number;
  hipW: number;
  legThick: number;
  armThick: number;
  headScale: number;
}

/** Standing habits that change how the joints are held and how they walk. */
export interface Posture {
  /** Forward bend of the back (radians). */
  stoop: number;
  /** Permanently bent knees (radians). */
  kneeBend: number;
  /** 1 = normal stride; smaller = short steps. */
  gaitScale: number;
}

export type AgeGroup = 'child' | 'adult' | 'elderly';
export type BuildType = 'lean' | 'average' | 'heavy';

/** Everything the renderer needs to draw one person. Behaviour code never touches meshes. */
export interface PersonSpec {
  age: AgeGroup;
  build: BuildType;
  female: boolean;
  look: Look;
  /** Overall height multiplier (1 = 1.75 m). */
  height: number;
  shape: BodyShape;
  posture: Posture;
}

export type AnimState =
  'idle' | 'walk' | 'run' | 'sit' | 'talk' | 'wave' | 'fall' | 'getup' | 'jump' | 'land' | 'exit';

/** What a person is doing this frame, as told by behaviour code to the renderer. */
export interface PersonFrame {
  x: number;
  z: number;
  /** Facing (0 = +z). */
  heading: number;
  state: AnimState;
  /** Ground speed (m/s): drives the walking cycle so feet do not slide. */
  speed: number;
  /** Head turn relative to the body (radians), for looking around. */
  lookYaw: number;
  /** 0 hidden, 1 reduced animation rate, 2 full. */
  detail: 0 | 1 | 2;
  /** Height above the ground (m), e.g. while jumping. */
  lift?: number;
}

export interface AnimDef {
  /** Crossfade between states (s). */
  blend: number;
  fallTime: number;
  getupTime: number;
  landTime: number;
  exitTime: number;
  /** Body drop (m) while seated / landing / climbing out. */
  sitSink: number;
  landSink: number;
  crouchSink: number;
}

/** [base, amplitude, rate] for each animated joint of a gesture. */
export type GestureCurve = readonly number[];
export interface Gesture {
  shoulderR: GestureCurve;
  elbowR: GestureCurve;
  shoulderL: GestureCurve;
  elbowL: GestureCurve;
  lean: GestureCurve;
}

export interface HumanoidDims {
  hipY: number;
  hipX: number;
  shoulderX: number;
  shoulderY: number;
  thigh: number;
  shin: number;
  ankle: number;
  upperArm: number;
  forearm: number;
  pelvis: { w: number; h: number; d: number };
  torso: { y: number; h: number; topW: number; botW: number; depthRatio: number };
  neck: { r: number; h: number };
  head: { y: number; rx: number; ry: number; rz: number };
  hair: {
    pad: number;
    tilt: number;
    cap: number;
    longW: number;
    longH: number;
    longD: number;
    bun: number;
  };
  kurta: { h: number; topW: number; botW: number; depthRatio: number };
  saree: { top: number; h: number; topW: number; botW: number; depthRatio: number; sash: number };
  bag: { w: number; h: number; d: number };
  limb: {
    thighTop: number;
    thighBot: number;
    shinTop: number;
    shinBot: number;
    armTop: number;
    armBot: number;
    foreTop: number;
    foreBot: number;
    handW: number;
    handH: number;
    handD: number;
    shoeW: number;
    shoeH: number;
    shoeD: number;
    shoeZ: number;
  };
  face: {
    eyeX: number;
    eyeY: number;
    eyeW: number;
    eyeH: number;
    browY: number;
    browW: number;
    mouthY: number;
    mouthW: number;
    noseW: number;
    noseH: number;
    earH: number;
    bindi: number;
  };
  colors: {
    eye: string;
    sclera: string;
    brow: string;
    mouth: string;
    lip: string;
    shoe: string;
    bindi: string;
  };
}

export interface HumanoidDef {
  dims: HumanoidDims;
  gait: GaitDef;
  anim: AnimDef;
  gestures: { talk: Gesture; wave: Gesture };
  /** Named fixed poses: air, down, sit, crouch, land, and seated poses for riders. */
  poses: Readonly<Record<string, JointAngles>>;
}

/** A driver or rider drawn on a vehicle while someone is in it. */
export interface RiderDef {
  pose: string;
  look: Look;
  /** Where the body origin (feet level) goes, relative to the vehicle. */
  offset: readonly number[];
}
