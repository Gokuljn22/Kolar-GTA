export interface EnvKey {
  /** Hour of day 0..24 (list must start at 0 and end at 24). */
  h: number;
  sky: string;
  sunColor: string;
  sunIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  moonIntensity: number;
  /** 0 = full daylight, 1 = full night (drives lamps, windows, headlight). */
  night: number;
}

export interface EnvironmentDef {
  /** Real seconds for one full 24 h day. */
  dayLength: number;
  startHour: number;
  sunriseHour: number;
  daylightHours: number;
  sunTilt: number;
  keys: EnvKey[];
  fog: { near: number; far: number };
  rain: {
    skyColor: string;
    skyMix: number;
    nightDim: number;
    sunScale: number;
    ambientScale: number;
    fogFar: number;
    fadeSeconds: number;
  };
  shadow: {
    range: number;
    mapSize: number;
    distance: number;
    bias: number;
    normalBias: number;
  };
  sky: {
    distance: number;
    sunRadius: number;
    moonRadius: number;
    sunColor: string;
    moonColor: string;
    horizonFade: number;
  };
  headlight: {
    color: string;
    intensity: number;
    distance: number;
    angle: number;
    penumbra: number;
    decay: number;
    offset: readonly number[];
    aim: readonly number[];
    /** Night amount (0..1) that gives full brightness. */
    fullAtNight: number;
  };
  particles: {
    count: number;
    halfWidth: number;
    height: number;
    speed: number;
    length: number;
    wind: number;
    color: string;
    opacity: number;
  };
  clouds: {
    count: number;
    /** [min, max] puffs per cloud. */
    blobs: number[];
    /** Clouds wrap inside a square of this half size (m). */
    area: number;
    height: number[];
    size: number[];
    flatten: number;
    speed: number[];
    day: string;
    night: string;
    rain: string;
  };
  wind: { amplitude: number; speed: number; rainFactor: number; phaseSpread: number };
}

export interface EnvState {
  hour: number;
  sky: number;
  sunColor: number;
  sunIntensity: number;
  ambientColor: number;
  ambientIntensity: number;
  moonIntensity: number;
  night: number;
  /** Unit vector pointing from the world toward the sun. */
  sunDir: readonly [number, number, number];
  fogNear: number;
  fogFar: number;
}
