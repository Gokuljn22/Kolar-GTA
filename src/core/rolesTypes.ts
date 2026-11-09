export type Activity =
  | 'away'
  | 'commute'
  | 'loop'
  | 'bench'
  | 'temple'
  | 'play'
  | 'shop'
  | 'chat'
  | 'jog'
  | 'busstop'
  | 'vend';

export type PlaceKind = 'home' | 'office';

/** One block of the daily schedule: between `from` and `to` (game hours) do `do`. */
export interface ScheduleEntry {
  from: number;
  to: number;
  do: Activity;
  /** For 'commute': where the walk starts and ends. */
  origin?: PlaceKind;
  target?: PlaceKind;
}

export interface RoleDef {
  ages: ('child' | 'adult' | 'elderly')[];
  /** Carries a bag. */
  bag: boolean;
  /** [min, max] walking speed, m/s (before the age factor). */
  speed: number[];
  /** Number of walking pairs among this role. */
  pairs: number;
  schedule: ScheduleEntry[];
}

export type RoleName =
  'office' | 'elder' | 'kid' | 'shopper' | 'chai' | 'chaiLate' | 'jogger' | 'commuter' | 'vendor';

/** Tunable numbers for the behaviour trees. */
export interface BehaviorCfg {
  /** Stop this close (m) to a final destination / intermediate waypoint. */
  arrive: number;
  waypointReach: number;
  /** Speed-up while crossing a road. */
  crossBoost: number;
  /** How far ahead (m) a person aims when walking round a block. */
  lookAhead: number;
  pauseChance: number;
  pauseRange: number[];
  /** Kids run at this multiple of their walking speed. */
  kidRun: number;
  chaseRun: number;
  runUp: number;
  bowlerRun: number;
  throwTime: number;
  gestureEvery: number[];
  benchSit: number[];
  templeStay: number[];
  shopStay: number[];
  busDwell: number[];
  idleWander: number[];
  loopWander: number[];
  jogWander: number[];
  playStay: number[];
  /** Chance per second that a walker stops for a moment, and for how long. */
  walkPause: number;
  walkPauseRange: number[];
  /** Look at the player inside this range (m), at most this far (rad) from straight ahead, turning the head this fast (rad/s). */
  lookRange: number;
  lookMax: number;
  lookRate: number;
  /** Turn to look at a horn this close (m) for this long (s). */
  hornLookRange: number;
  hornLook: number;
  /** Idle head glancing: amplitude (rad) and rate (rad/s). */
  glanceAmount: number;
  glanceRate: number;
  /** Fast vehicles (m/s) passing this close (m) make people step back this far (m) for this long (s). */
  stepBackSpeed: number;
  stepBackDist: number;
  stepBackMove: number;
  stepBackTime: number;
  /** After an accident (impact m/s), people within this range (m) walk up to a ring of this radius (m) and stay this long (s). */
  gatherRange: number;
  gatherImpact: number;
  gatherRing: number[];
  gatherTime: number[];
  /** People step onto a crossing only with at least this many seconds of red left. */
  minRedLeft: number;
  /** Side-by-side gap (m) for walking pairs, and how much faster a follower walks to catch up. */
  pairGap: number;
  pairCatchUp: number;
  /** Seconds between behaviour-tree runs for people near / far from the player. */
  treeEvery: number;
  treeEveryFar: number;
}

/** Level-of-detail ranges (m) and the most people who get full animation at once. */
export interface LodCfg {
  fullRange: number;
  reducedRange: number;
  maxFull: number;
}

export interface RolesDef {
  lod: LodCfg;
  behavior: BehaviorCfg;
  counts: Record<RoleName, number>;
  /** Fraction of a commute/bus window over which people start at random. */
  startSpread: number;
  /** People appear and disappear only when the player is farther than this (m). */
  hideDistance: number;
  roles: Record<RoleName, RoleDef>;
}
