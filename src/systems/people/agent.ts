import type { BtNode } from '../../core/behaviorTree';
import type { AnimState, PersonSpec } from '../../core/humanoidTypes';
import type { PedDef } from '../../core/pedTypes';
import type { Activity, BehaviorCfg, PlaceKind, RoleName } from '../../core/rolesTypes';
import type { Obstacle } from '../../core/trafficTypes';
import type { PedNav, Waypoint } from './nav';
import type { Poi, PoiSet } from './pois';
import type { Body } from './steering';

/** What a person is currently trying to do with their body. Behaviour trees set it, steering carries it out. */
export interface Intent {
  kind: 'move' | 'stand';
  x: number;
  z: number;
  speed: number;
  /** Animation while standing (idle, talk, wave, sit). */
  anim: AnimState;
  /** Direction to face while standing (null = keep current). */
  facing: number | null;
}

/** Reactions that interrupt the daily routine. */
export type Reaction = 'normal' | 'flee' | 'down' | 'gather' | 'back';

/** Scratch space behaviour trees share with the system. */
export interface Blackboard {
  poi: Poi | null;
  /** Kids: 0-3 play cricket (batter, bowler, fielders). */
  cricketSlot: number;
  /** Chase game: partner and who is chasing. */
  partner: Agent | null;
  chaser: boolean;
  /** Chai group (stall index) and place in it. */
  chaiGroup: number;
  chaiSlot: number;
  /** Seconds of standing still before moving on (small pauses). */
  pause: number;
  /** Seconds left looking at a horn / the player. */
  attention: number;
  /** Seconds at the bus stop before boarding. */
  dwell: number;
}

export interface Agent extends Obstacle, Body {
  readonly kind: 'pedestrian';
  readonly id: number;
  readonly role: RoleName;
  readonly spec: PersonSpec;
  /** Walking speed (m/s) for this person. */
  readonly baseSpeed: number;
  halfX: number;
  halfZ: number;
  speed: number;
  anim: AnimState;
  /** Head turn relative to the body. */
  lookYaw: number;
  active: boolean;
  activity: Activity;
  homeBlock: number;
  workBlock: number;
  /** Seconds past the start of a commute/bus window before this person sets off. */
  startDelay: number;
  state: Reaction;
  timer: number;
  /** Unit direction to run when fleeing. */
  dirX: number;
  dirZ: number;
  /** Where to gather after an accident, and what to look at. */
  gatherX: number;
  gatherZ: number;
  focusX: number;
  focusZ: number;
  /** Where the current commute is heading. */
  commuteTo: PlaceKind;
  slideX: number;
  slideZ: number;
  intent: Intent;
  leader: Agent | null;
  /** Side of the leader to walk on (-1 or 1). */
  side: number;
  lod: 0 | 1 | 2;
  /** Seconds since this person's behaviour tree last ran. */
  treeAcc: number;
  bb: Blackboard;
  tree: BtNode<BtCtx>;
}

/** Services behaviour trees use. */
export interface PeopleWorld {
  nav: PedNav;
  pois: PoiSet;
  rng: () => number;
  def: PedDef;
  behavior: BehaviorCfg;
  /** The player's position. */
  player: { x: number; z: number };
  /** True when people may step onto the crossing now (the signal stops the traffic they cross). */
  canCross(c: NonNullable<Waypoint['cross']>): boolean;
  /** Where to appear for this activity. */
  placeFor(a: Agent): { x: number; z: number };
  /** A random point on the walking loop of a block. */
  loopPoint(block: number): { x: number; z: number };
  /** Where a person's own home / office is on the sidewalk. */
  homePoint(a: Agent): { x: number; z: number };
  officePoint(a: Agent): { x: number; z: number };
  /** Accidents people may gather around. */
  hour: number;
}

export interface BtCtx {
  a: Agent;
  w: PeopleWorld;
  /** Seconds since this person's tree last ran. */
  dt: number;
}

export const standIntent = (anim: AnimState, facing: number | null = null): Intent => ({
  kind: 'stand',
  x: 0,
  z: 0,
  speed: 0,
  anim,
  facing,
});
