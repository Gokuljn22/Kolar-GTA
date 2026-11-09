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
  /** Smooth steering: how quickly people change velocity and turn, and how much room they keep. */
  steer: {
    accel: number;
    turnRate: number;
    space: number;
    avoidGain: number;
    arriveDist: number;
  };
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
}
