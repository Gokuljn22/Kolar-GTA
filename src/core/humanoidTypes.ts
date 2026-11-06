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
  /** Radians of gait phase per metre travelled. */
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

/** What a person looks like. Clothes and skin are colours; hair style 0 = short, 1 = long + dress. */
export interface Look {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  hairStyle: 0 | 1;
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
  hair: { pad: number; tilt: number; cap: number; longW: number; longH: number; longD: number };
  dress: { h: number; topW: number; botW: number; depthRatio: number };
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
  };
  colors: { eye: string; brow: string; mouth: string; shoe: string };
}

export interface HumanoidDef {
  dims: HumanoidDims;
  gait: GaitDef;
  /** Named fixed poses: air, down, and seated poses for riders. */
  poses: Readonly<Record<string, JointAngles>>;
}

/** A driver or rider drawn on a vehicle while someone is in it. */
export interface RiderDef {
  pose: string;
  look: Look;
  /** Where the body origin (feet level) goes, relative to the vehicle. */
  offset: readonly number[];
}
