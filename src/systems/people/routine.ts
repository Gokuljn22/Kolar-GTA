import type { Activity, PlaceKind, RolesDef } from '../../core/rolesTypes';
import type { Agent } from './agent';
import { blankBlackboard, OFF_MAP } from './spawn';
import type { PedNav } from './nav';
import type { PoiSet } from './pois';
import { entryAt } from './schedule';
import { loopPoint } from '../ped/loop';

export type LandmarkBlocks = Record<'market' | 'park' | 'temple' | 'bus', number>;

/**
 * Starts and stops what each person is doing as the game hour moves through their schedule:
 * where they appear, when they set off, and when they go indoors (only out of the player's sight).
 */
export class Routine {
  constructor(
    private readonly roles: RolesDef,
    private readonly nav: PedNav,
    private readonly pois: PoiSet,
    private readonly rng: () => number,
    private readonly blocks: LandmarkBlocks,
  ) {}

  /** Apply the schedule entry for `hour` to one person. */
  sync(a: Agent, hour: number, player: { x: number; z: number }): void {
    const entry = entryAt(this.roles.roles[a.role], hour);
    const hide = this.roles.hideDistance;
    const far = Math.hypot(a.x - player.x, a.z - player.z) > hide;

    if (entry.do === 'away') {
      // Commuters finish their walk (they vanish on arrival); everyone else leaves once out of sight.
      if (a.active && far && a.activity !== 'commute') this.deactivate(a);
      if (!a.active) a.activity = 'away';
      return;
    }
    if (a.active) {
      const changed =
        entry.do !== a.activity || (entry.do === 'commute' && entry.target !== a.commuteTo);
      if (changed) this.begin(a, entry.do, entry.target);
      return;
    }
    if (a.leader && !a.leader.active) return; // walk out together
    // Only commuters and bus-stop waiters set off at staggered times; everyone else starts at once.
    const staggered = entry.do === 'commute' || entry.do === 'busstop';
    const readyAt = entry.from + (staggered ? a.startDelay * (entry.to - entry.from) : 0);
    if (hour < readyAt) return;
    this.begin(a, entry.do, entry.target);
    const spot = a.leader ? this.besideLeader(a) : this.placeFor(a);
    if (Math.hypot(spot.x - player.x, spot.z - player.z) < hide) {
      a.activity = 'away';
      return;
    }
    a.x = spot.x;
    a.z = spot.z;
    a.vx = a.vz = 0;
    a.active = true;
  }

  begin(a: Agent, activity: Activity, target?: PlaceKind): void {
    a.activity = activity;
    if (activity === 'commute') a.commuteTo = target ?? 'office';
    this.pois.release(a.id);
    const keep = a.bb;
    a.bb = {
      ...blankBlackboard(),
      cricketSlot: keep.cricketSlot,
      partner: keep.partner,
      chaser: keep.chaser,
      chaiGroup: keep.chaiGroup,
      chaiSlot: keep.chaiSlot,
    };
    a.tree.reset();
    a.state = 'normal';
  }

  deactivate(a: Agent): void {
    a.active = false;
    a.x = a.z = OFF_MAP;
    this.pois.release(a.id);
    a.tree.reset();
  }

  /** The same spot every time for a given person (their home / office door). */
  fixedPoint(block: number, id: number, salt: number): { x: number; z: number } {
    const loop = this.nav.loops[block];
    if (!loop) return { x: 0, z: 0 };
    return loopPoint(loop, (((id * 37.7 + salt * 91.3) % loop.length) + loop.length) % loop.length);
  }

  randomLoopPoint(block: number): { x: number; z: number } {
    const loop = this.nav.loops[block];
    return loop ? loopPoint(loop, this.rng() * loop.length) : { x: 0, z: 0 };
  }

  /** Where a person appears when an activity starts. */
  placeFor(a: Agent): { x: number; z: number } {
    switch (a.activity) {
      case 'commute':
        return a.commuteTo === 'office'
          ? this.fixedPoint(a.homeBlock, a.id, 1)
          : this.fixedPoint(a.workBlock, a.id, 2);
      case 'shop':
      case 'vend':
        return this.randomLoopPoint(this.blocks.market);
      case 'temple':
        return this.randomLoopPoint(this.blocks.temple);
      case 'play':
      case 'jog':
        return this.randomLoopPoint(this.blocks.park);
      case 'busstop':
        return this.randomLoopPoint(this.blocks.bus);
      case 'chat': {
        const poi = this.pois.of('chai').filter((p) => p.group === a.bb.chaiGroup)[a.bb.chaiSlot];
        return this.randomLoopPoint(poi ? this.nav.blockOf(poi.x, poi.z) : a.homeBlock);
      }
      default:
        return this.randomLoopPoint(a.homeBlock);
    }
  }

  private besideLeader(a: Agent): { x: number; z: number } {
    const l = a.leader as Agent;
    return { x: l.x + a.side * 0.9, z: l.z };
  }
}
