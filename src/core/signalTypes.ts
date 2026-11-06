export type Light = 'green' | 'yellow' | 'red';

export interface SignalDef {
  /** Roads (x and z) whose crossings get signals. */
  lines: number[];
  cycle: { zGreen: number; yellow: number; xGreen: number };
  /** Seconds added to the clock per junction, so they are not all in step. */
  offsets: number[];
  /** Stop line distance (m) from the junction centre. */
  stopDistance: number;
  /** On yellow, a vehicle this close (m) to the line keeps going. */
  yellowGo: number;
  lookAhead: number;
  /** Half width (m) of the junction box used to detect red-light runners. */
  boxHalf: number;
  runCooldown: number;
  poleOffset: number;
  pole: { height: number; width: number; color: string };
  housing: { w: number; h: number; d: number; y: number; color: string };
  lamp: {
    size: number;
    /** Heights of the red, yellow and green lamps. */
    ys: number[];
    inset: number;
    red: string;
    yellow: string;
    green: string;
    dim: number;
  };
  zebra: {
    center: number;
    depth: number;
    stripes: number;
    stripeWidth: number;
    stripeGap: number;
    color: string;
    lift: number;
    thickness: number;
  };
}

/** One signal head: controls traffic travelling along `axis` in direction `dir`. */
export interface SignalPole {
  junction: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  x: number;
  z: number;
}
