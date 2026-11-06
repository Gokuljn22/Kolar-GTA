export type PedState = 'walk' | 'idle' | 'flee' | 'down';

export interface PedDef {
  count: number;
  /** Distance (m) from a block centre to its sidewalk loop. */
  loopHalf: number;
  radius: number;
  /** [min, max] walking speed, m/s. */
  speed: readonly number[];
  runSpeed: number;
  turnRate: number;
  /** How far ahead on the sidewalk (m) a walker aims. */
  lookAhead: number;
  /** Share of a body overlap that is resolved by moving the pedestrian when pushed. */
  pushFactor: number;
  idle: { chancePerSecond: number; time: readonly number[] };
  flee: {
    vehicleSpeed: number;
    vehicleRange: number;
    /** cos of the max angle between a vehicle's heading and the line to the pedestrian. */
    headingCos: number;
    hornRange: number;
    time: readonly number[];
  };
  knock: {
    speed: number;
    fallTime: number;
    lieTime: number;
    riseTime: number;
    /** Slide speed (m/s) in the direction of the hit. */
    slide: number;
    slideDecay: number;
    /** How far (m) the body sinks to lie flat. */
    lieLift: number;
  };
  /** Share of people with long hair and a dress. */
  femaleShare: number;
  /** [min, max] height and width multipliers. */
  heightRange: number[];
  buildRange: number[];
  skins: string[];
  hairs: string[];
  shirts: string[];
  pants: string[];
}
