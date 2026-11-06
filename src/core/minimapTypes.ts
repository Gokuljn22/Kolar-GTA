export interface MinimapDef {
  /** Canvas size in CSS pixels. */
  size: number;
  /** Metres from the player to the edge of the map. */
  range: number;
  background: string;
  town: string;
  roads: string;
  highway: string;
  park: string;
  lake: string;
  border: string;
  borderWidth: number;
  outline: string;
  dot: number;
  minRoadPx: number;
  edgeMargin: number;
  minRingPx: number;
  arrow: { size: number; color: string; outline: string };
  landmarks: { market: string; busStand: string; temple: string; dhaba: string };
  police: { red: string; blue: string; rate: number };
  parked: string;
}

/** Static things on the map, in world metres. */
export interface MinimapWorld {
  /** Town square half size. */
  townHalf: number;
  roadLines: number[];
  roadWidth: number;
  roadExtent: number;
  highway: { z: number; width: number; halfLength: number };
  park: { x: number; z: number; w: number; d: number };
  lake: { x: number; z: number; radius: number };
  landmarks: { x: number; z: number; color: string }[];
}

/** Things that move, rebuilt every frame. */
export interface MinimapModel {
  player: { x: number; z: number; h: number };
  police: { x: number; z: number }[];
  parked: { x: number; z: number }[];
  target: { x: number; z: number; radius: number; color: string };
  /** Seconds, for flashing. */
  time: number;
}
