export interface HeatDef {
  /** Names for heat 0..max. */
  names: string[];
  max: number;
  pedHit: number;
  pedHitNearPolice: number;
  nearPolice: number;
  ram: number;
  redLight: number;
  redLightPolice: number;
  decay: { range: number; seconds: number };
  caught: { range: number; maxSpeed: number; seconds: number; finePerHeat: number };
  /** Cars that chase at each heat level. */
  chasers: number[];
}

export interface PoliceDef {
  count: number;
  /** Patrol cars start at least this far (m) from the player's start. */
  spawnClear: number;
  patrolSpeed: number;
  chaseSpeed: number;
  minChaseSpeed: number;
  /** Chase speed = distance * this, so they ease off near the player. */
  approachGain: number;
  straightRange: number;
  /** Switch waypoint when this close (m). */
  reach: number;
  repathSeconds: number;
  steerGain: number;
  lookAhead: number;
  aheadMargin: number;
  stopGap: number;
  headway: number;
  laneOffset: number;
  stuck: { seconds: number; reverse: number; minSpeed: number; wantSpeed: number };
  ram: { distance: number; minSpeed: number; cooldown: number };
  flash: { rate: number };
  siren: { loHz: number; hiHz: number; sweepHz: number; gain: number; refDistance: number };
}
