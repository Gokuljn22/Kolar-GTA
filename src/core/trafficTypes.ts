import type { VehicleModelDef } from './vehicleTypes';

export type ObstacleKind = 'player' | 'cow' | 'vehicle' | 'pedestrian';

/** Axis-aligned thing traffic must avoid: centre plus half extents. */
export interface Obstacle {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  readonly kind: ObstacleKind;
}

export interface TrafficKindDef {
  id: string;
  route: 'town' | 'highway';
  count: number;
  length: number;
  width: number;
  /** [min, max] cruise speed, m/s. */
  cruise: readonly number[];
  accel: number;
  decel: number;
  bodyColors: readonly string[];
  model: VehicleModelDef;
}

export interface FollowDef {
  /** Bumper gap (m) at which a vehicle stops. */
  stopGap: number;
  /** Seconds of gap kept per m/s of speed. */
  headway: number;
  /** Extra lateral clearance (m) before something counts as "in my lane". */
  margin: number;
  /** Ignore obstacles further than this (m). */
  lookAhead: number;
  /** Min clearance (m) between vehicles when spawning. */
  spawnGap: number;
  /** Lane start must be this clear (m) before a vehicle wraps back in. */
  entryGap: number;
  /** Stopped behind another vehicle this long (s) = deadlock. */
  stuckSeconds: number;
  /** Then ignore other vehicles for this long (s). */
  ghostSeconds: number;
  /** Speed (m/s) below which a vehicle counts as stopped. */
  stoppedSpeed: number;
  /** Radius (m) around each avoid point that stays free at spawn. */
  avoidRadius: number;
}

export interface HonkDef {
  /** Blocked by the player this long (s) before honking. */
  afterBlocked: number;
  /** Seconds between honks. */
  interval: number;
  /** Half size (m) of the player as an obstacle. */
  playerHalf: number;
}

export interface CowSpot {
  x: number;
  z: number;
  /** Axis the road runs along. */
  axis: 'x' | 'z';
  /** Coordinate of the road's centre line across the road. */
  roadCenter: number;
}

export interface CowDef {
  halfSize: number;
  hornRange: number;
  fleeDistance: number;
  fleeStep: number;
  lateralDeadzone: number;
  speed: number;
  returnAfter: number;
  returnMinPlayerDist: number;
  bodyColors: readonly string[];
  model: VehicleModelDef;
  spots: readonly CowSpot[];
}

export interface HornDef {
  freqs: readonly number[];
  waveform: 'sine' | 'square' | 'sawtooth' | 'triangle';
  duration: number;
  attack: number;
  release: number;
  gain: number;
  filterHz: number;
  trafficPitch: number;
  refDistance: number;
}

export interface TrafficDef {
  seed: number;
  laneOffset: number;
  highwayLaneOffset: number;
  follow: FollowDef;
  honk: HonkDef;
  kinds: TrafficKindDef[];
  cows: CowDef;
  horn: HornDef;
}
