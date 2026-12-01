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
  dbName: 'avani-ramayana',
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
  /** Radians of camera turn per mouse pixel at sensitivity 1. */
  yawSens: 0.0025,
  pitchSens: 0.002,
  pitchMinDeg: -10,
  pitchMaxDeg: 60,
  /** In a vehicle the camera eases back behind it after the mouse is still this long. */
  idleSeconds: 1.5,
  returnRate: 2.5,
  zoomMin: 0.6,
  zoomMax: 2,
  zoomPerWheel: 0.001,
} as const;

export const MOUSE_CONFIG = {
  sensitivity: 1,
  sensitivityMin: 0.2,
  sensitivityMax: 3,
  sensitivityStep: 0.1,
  invertY: false,
  storageKey: 'avani-ramayana.mouse-sensitivity',
} as const;
