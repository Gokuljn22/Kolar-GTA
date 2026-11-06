import type { RoadsDef } from '../../core/townTypes';

export interface Lane {
  axis: 'x' | 'z';
  /** Coordinate across the lane (x for z-lanes, z for x-lanes). */
  fixed: number;
  dir: 1 | -1;
  /** Start and end coordinate along the axis, in travel order. */
  from: number;
  to: number;
  length: number;
  /** Vehicle heading while driving this lane (0 faces +z). */
  heading: number;
}

export interface LaneSet {
  town: Lane[];
  highway: Lane[];
}

const HALF_TURN = Math.PI;
const QUARTER_TURN = Math.PI / 2;

function makeLane(axis: 'x' | 'z', fixed: number, dir: 1 | -1, start: number, end: number): Lane {
  const heading = axis === 'z' ? (dir === 1 ? 0 : HALF_TURN) : dir * QUARTER_TURN;
  const from = dir === 1 ? start : end;
  const to = dir === 1 ? end : start;
  return { axis, fixed, dir, from, to, length: Math.abs(to - from), heading };
}

/**
 * Keep-left lanes. Travelling +z the left side is +x, so +z lanes sit at road+offset,
 * -z at road-offset, +x at road-offset (z) and -x at road+offset (z).
 */
export function buildLanes(roads: RoadsDef, offset: number, highwayOffset: number): LaneSet {
  const e = roads.extent;
  const town: Lane[] = [];
  for (const c of roads.lines) {
    town.push(makeLane('z', c + offset, 1, -e, e), makeLane('z', c - offset, -1, -e, e));
    town.push(makeLane('x', c - offset, 1, -e, e), makeLane('x', c + offset, -1, -e, e));
  }
  const h = roads.highway;
  const highway = [
    makeLane('x', h.z - highwayOffset, 1, -h.halfLength, h.halfLength),
    makeLane('x', h.z + highwayOffset, -1, -h.halfLength, h.halfLength),
  ];
  return { town, highway };
}

export function laneToWorld(lane: Lane, s: number): { x: number; z: number } {
  const p = lane.from + lane.dir * s;
  return lane.axis === 'x' ? { x: p, z: lane.fixed } : { x: lane.fixed, z: p };
}

/** Position of a world point in lane space: s along travel, lat across the lane. */
export function project(lane: Lane, x: number, z: number): { s: number; lat: number } {
  const along = lane.axis === 'x' ? x : z;
  const across = lane.axis === 'x' ? z : x;
  return { s: (along - lane.from) * lane.dir, lat: across - lane.fixed };
}
