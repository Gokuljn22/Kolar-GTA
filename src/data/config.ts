export const CUBE_CONFIG = {
  size: 1,
  color: 0x44aa88,
  spinX: 0.6,
  spinY: 0.9,
} as const;

export const CAMERA_CONFIG = {
  fov: 60,
  near: 0.1,
  far: 100,
  distance: 3,
} as const;

export const SCENE_CONFIG = {
  background: 0x202830,
  lightColor: 0xffffff,
  lightIntensity: 3,
  lightPosition: [2, 3, 4],
} as const;
