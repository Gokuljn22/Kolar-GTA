import type { BusStandDef, DhabaDef, MarketDef, ParkDef, TempleDef } from './landmarkTypes';
import type { SignalPole } from './signalTypes';

export type {
  BusStandDef,
  DhabaDef,
  MarketDef,
  ParkDef,
  PlazaDef,
  TempleDef,
} from './landmarkTypes';

/** Shared shapes for the town: JSON definition (TownDef) and generated layout (TownLayout). */

export type Shape = 'box' | 'cylinder' | 'cone';

/** Axis-aligned primitive centred at (x, y, z). Cylinders/cones use w as diameter. */
export interface Part {
  shape: Shape;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  solid: boolean;
  /** Draw a window pattern on the walls (houses). */
  windows?: boolean;
}

export interface Aabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** A disc inscribed in the box (centre, radius = half width) instead of the whole box. */
  round?: boolean;
}

export interface SignSpec {
  lines: string[];
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  /** Radians; 0 faces +z. */
  rotY: number;
  bg: string;
  fg: string;
}

export interface Placement {
  x: number;
  z: number;
  /** Heading in radians; 0 faces +z. */
  h: number;
}

export interface LampSpec {
  /** Pole position. */
  x: number;
  z: number;
  /** Unit direction from the pole toward the road. */
  dx: number;
  dz: number;
}

export interface TreeSpec {
  x: number;
  z: number;
  crownColor: string;
}

export interface TownLayout {
  parts: Part[];
  signalPoles: SignalPole[];
  lamps: LampSpec[];
  trees: TreeSpec[];
  signs: SignSpec[];
  colliders: Aabb[];
  start: Placement;
}

export interface RoadsDef {
  lines: number[];
  width: number;
  extent: number;
  color: string;
  thickness: number;
  highway: {
    z: number;
    width: number;
    halfLength: number;
    color: string;
    lineColor: string;
    lineWidth: number;
  };
}

export interface BlocksDef {
  size: number;
  cells: number;
  setback: number;
  gap: number;
  skipChance: number;
  minSize: number;
  maxSize: number;
  floorHeight: number;
  minFloors: number;
  maxFloors: number;
  roofOverhang: number;
  roofThickness: number;
  tankChance: number;
  tank: { diameter: number; height: number; colors: string[] };
  pastels: string[];
  roofColors: string[];
}

export interface WindowsDef {
  spacing: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  litFraction: number;
  litColor: string;
  glassColor: string;
  glassMix: number;
  emissive: number;
  hashScale: number;
}

export interface StreetlightsDef {
  spacing: number;
  first: number;
  edge: number;
  poleHeight: number;
  poleWidth: number;
  poleColor: string;
  headLength: number;
  headWidth: number;
  headThickness: number;
  headReach: number;
  headColor: string;
  emissiveColor: string;
  emissive: number;
  poolRadius: number;
  poolReach: number;
  poolColor: string;
  poolOpacity: number;
}

export interface OutskirtsDef {
  count: number;
  minHalf: number;
  maxHalf: number;
  spacing: number;
  attempts: number;
  exclude: Aabb[];
  trunkD: number;
  trunkH: number;
  trunkColor: string;
  crownD: number;
  crownH: number;
  crownColors: string[];
}

export interface LakeDef {
  x: number;
  z: number;
  radius: number;
  /** Outer radius of the stone wall; also the collider radius. */
  bundOuter: number;
  bundHeight: number;
  waterLift: number;
  segments: number;
  /** Texture scroll per second (u, v). */
  scroll: number[];
  textureRepeat: number;
  waterColor: string;
  waterOpacity: number;
  bundColor: string;
  stepColor: string;
  steps: { count: number; width: number; depth: number; rise: number; angleDeg: number };
}

export interface PlacedProp {
  x: number;
  z: number;
  /** Direction it faces: 0 = +z, PI/2 = +x (one of the four directions). */
  rot: number;
}

export interface PropsDef {
  bench: {
    w: number;
    d: number;
    seatH: number;
    seatT: number;
    backH: number;
    color: string;
    legColor: string;
  };
  benches: PlacedProp[];
  chai: {
    counter: { w: number; h: number; d: number; color: string };
    canopy: { w: number; h: number; d: number; y: number; color: string };
    kettle: { d: number; h: number; color: string };
    /** Distance in front of the counter where customers stand, and the gap between them. */
    standOff: number;
    spacing: number;
  };
  chaiStalls: PlacedProp[];
  pitch: {
    x: number;
    z: number;
    length: number;
    stump: { d: number; h: number; gap: number; color: string };
  };
}

export interface TownDef {
  seed: number;
  start: { x: number; z: number; headingDeg: number };
  roads: RoadsDef;
  blocks: BlocksDef;
  landmarks: {
    market: MarketDef;
    busStand: BusStandDef;
    temple: TempleDef;
    park: ParkDef;
    dhaba: DhabaDef;
  };
  windows: WindowsDef;
  streetlights: StreetlightsDef;
  outskirts: OutskirtsDef;
  lake: LakeDef;
  props: PropsDef;
  signPoleWidth: number;
  signPoleInset: number;
  signPoleColor: string;
  signs: SignSpec[];
}
