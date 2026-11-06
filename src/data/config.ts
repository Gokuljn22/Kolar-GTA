export const LOOP_CONFIG = { step: 1 / 60, maxFrame: 0.25 } as const;

export const SCENE_CONFIG = {
  background: 0x87b5d6,
  lightColor: 0xffffff,
  lightIntensity: 3,
  lightPosition: [30, 60, 20],
  ambientIntensity: 0.6,
} as const;

export const GROUND_CONFIG = {
  size: 2000,
  color: 0x6d8f4e,
  gridDivisions: 200,
  gridColor: 0x4f6b38,
  gridLift: 0.02,
} as const;

export const CAMERA_CONFIG = {
  near: 0.1,
  far: 1500,
  baseFov: 60,
  maxFov: 82,
  distance: 8,
  height: 3.5,
  lookHeight: 1,
  /** Position follow rate (1/s); lower = more lag. */
  followRate: 5,
} as const;

export const SAVE_CONFIG = {
  dbName: 'kolar-gta',
  storeName: 'save',
  moneyKey: 'money',
  version: 1,
} as const;

export const HUD_CONFIG = {
  toastMs: 3200,
  toastFadeMs: 400,
  maxToasts: 3,
  /** How quickly the F3 fps reading follows frame time (0..1 per frame). */
  debugSmoothing: 0.1,
} as const;

export const ORBIT_CONFIG = {
  yawSens: 0.005,
  pitchSens: 0.004,
  pitchMin: -0.4,
  pitchMax: 1,
  pitchHeight: 3,
  returnRate: 2.5,
} as const;
