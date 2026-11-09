import { action, type BtNode } from '../../core/behaviorTree';
import type { AnimState } from '../../core/humanoidTypes';
import { clamp, wrapAngle } from '../../core/math';
import { standIntent, type Agent, type BtCtx } from './agent';
import type { Waypoint } from './nav';
import { loopPoint, nearestOnLoop } from '../ped/loop';
import type { Poi, PoiKind } from './pois';

export interface Dest {
  x: number;
  z: number;
  /** Direction to face on arrival (null = leave as is). */
  facing: number | null;
}

type Pick = (c: BtCtx) => Dest | null;
type Leaf = BtNode<BtCtx>;

const between = (rng: () => number, r: readonly number[]): number =>
  (r[0] ?? 0) + rng() * ((r[1] ?? 0) - (r[0] ?? 0));

const moveIntent = (a: Agent, x: number, z: number, speed: number): void => {
  a.intent = { kind: 'move', x, z, speed, anim: 'walk', facing: null };
};

const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Pick the n-th place of a kind for this person (any free one when `slot` is undefined). */
export function claim(
  kind: PoiKind,
  group?: (a: Agent) => number,
  slot?: (a: Agent) => number,
): Pick {
  return (c) => {
    c.w.pois.release(c.a.id);
    const g = group?.(c.a);
    const poi: Poi | null =
      slot && g !== undefined
        ? c.w.pois.nth(kind, g, slot(c.a), c.a.id)
        : c.w.pois.claim(kind, c.a.id, c.w.rng, g);
    c.a.bb.poi = poi;
    return poi ? { x: poi.x, z: poi.z, facing: poi.facing } : null;
  };
}

/** Walk to a destination using the sidewalks, waiting at kerbs until the signal lets them cross. */
export function goTo(pick: Pick, speedMul = 1): Leaf {
  let route: Waypoint[] | null = null;
  let dest: Dest | null = null;
  let at = 0;
  let crossing = false;
  const clear = (): void => {
    route = null;
    dest = null;
    at = 0;
    crossing = false;
  };
  return action((c) => {
    const { a, w } = c;
    if (!route) {
      dest = pick(c);
      if (!dest) return 'failure';
      route = w.nav.route(a, dest);
      at = 0;
      crossing = false;
    }
    const wp = route[at];
    if (!wp) {
      a.intent = standIntent('idle', dest?.facing ?? null);
      clear();
      return 'success';
    }
    const last = at === route.length - 1;
    if (dist(a, wp) < (last ? w.behavior.arrive : w.behavior.waypointReach)) {
      if (crossing) {
        crossing = false;
        at++;
      } else if (wp.cross) {
        if (w.canCross(wp.cross)) {
          crossing = true;
          at++;
        } else a.intent = standIntent('idle');
      } else at++;
      return 'running';
    }
    const boost = crossing ? w.behavior.crossBoost : 1;
    moveIntent(a, wp.x, wp.z, a.baseSpeed * speedMul * boost);
    return 'running';
  }, clear);
}

/** Stand still for a random time doing an animation (idle, talk, wave, sit). */
export function wait(range: readonly number[], anim: AnimState | ((c: BtCtx) => AnimState)): Leaf {
  let left = -1;
  return action(
    (c) => {
      if (left < 0) left = between(c.w.rng, range);
      left -= c.dt;
      c.a.intent = standIntent(
        typeof anim === 'function' ? anim(c) : anim,
        c.a.bb.poi?.facing ?? null,
      );
      if (left > 0) return 'running';
      left = -1;
      return 'success';
    },
    () => {
      left = -1;
    },
  );
}

/** Keep standing and gesturing (talk, wave, idle), switching every few seconds. Ends after `total` seconds if given. */
export function gestures(anims: readonly AnimState[], total?: readonly number[]): Leaf {
  let left = -1;
  let next = 0;
  let current: AnimState = 'idle';
  const reset = (): void => {
    left = -1;
    next = 0;
  };
  return action((c) => {
    if (left < 0) left = total ? between(c.w.rng, total) : Infinity;
    left -= c.dt;
    next -= c.dt;
    if (next <= 0) {
      current = anims[Math.floor(c.w.rng() * anims.length)] ?? 'idle';
      next = between(c.w.rng, c.w.behavior.gestureEvery);
    }
    c.a.intent = standIntent(current, c.a.bb.poi?.facing ?? null);
    if (left > 0) return 'running';
    reset();
    return 'success';
  }, reset);
}

/** Walk round the block on the sidewalk for a while, with small pauses. `run` jogs instead. */
export function wander(range: readonly number[], speedMul = 0.9, pauses = true): Leaf {
  let left = -1;
  let dir: 1 | -1 = 1;
  let pause = 0;
  const reset = (): void => {
    left = -1;
    pause = 0;
  };
  return action((c) => {
    const { a, w } = c;
    if (left < 0) {
      left = between(w.rng, range);
      dir = w.rng() < 0.5 ? 1 : -1;
    }
    left -= c.dt;
    if (left <= 0) {
      reset();
      return 'success';
    }
    if (pause > 0) {
      pause -= c.dt;
      a.intent = standIntent('idle');
      return 'running';
    }
    if (pauses && w.rng() < w.behavior.pauseChance * c.dt) {
      pause = between(w.rng, w.behavior.pauseRange);
    }
    const loop = w.nav.loops[w.nav.blockOf(a.x, a.z)];
    if (!loop) return 'failure';
    const target = loopPoint(loop, nearestOnLoop(loop, a.x, a.z) + dir * w.behavior.lookAhead);
    moveIntent(a, target.x, target.z, a.baseSpeed * speedMul);
    return 'running';
  }, reset);
}

/** The person disappears (goes indoors, boards a bus). */
export const vanish = (): Leaf =>
  action((c) => {
    c.a.active = false;
    c.w.pois.release(c.a.id);
    return 'success';
  });

/** Release any place this person was holding. */
export const release = (): Leaf =>
  action((c) => {
    c.w.pois.release(c.a.id);
    c.a.bb.poi = null;
    return 'success';
  });

/** Run away from danger along the chosen direction. */
export const runAway = (): Leaf =>
  action((c) => {
    const { a, w } = c;
    a.intent = {
      kind: 'move',
      x: a.x + a.dirX * 8,
      z: a.z + a.dirZ * 8,
      speed: w.def.runSpeed,
      anim: 'run',
      facing: null,
    };
    return 'running';
  });

/** After an accident: walk up close, stand around talking and looking at it. */
export const gatherAt = (): Leaf =>
  action((c) => {
    const { a, w } = c;
    const facing = Math.atan2(a.focusX - a.x, a.focusZ - a.z);
    if (Math.hypot(a.gatherX - a.x, a.gatherZ - a.z) > w.behavior.waypointReach) {
      moveIntent(a, a.gatherX, a.gatherZ, a.baseSpeed * 1.2);
    } else {
      a.intent = standIntent(w.rng() < 0.5 ? 'talk' : 'idle', facing);
    }
    return 'running';
  });

/** Bowler in gully cricket: walk back, run in, throw (a wave), repeat. */
export function bowler(): Leaf {
  type Phase = 'back' | 'run' | 'throw';
  let phase: Phase = 'back';
  let left = 0;
  return action(
    (c) => {
      const { a, w } = c;
      const crease = a.bb.poi;
      if (!crease) return 'failure';
      const away = -Math.sin(crease.facing);
      const start = { x: crease.x + away * w.behavior.runUp, z: crease.z };
      if (phase === 'back') {
        if (dist(a, start) < w.behavior.waypointReach) phase = 'run';
        else moveIntent(a, start.x, start.z, a.baseSpeed);
      } else if (phase === 'run') {
        if (dist(a, crease) < w.behavior.waypointReach) {
          phase = 'throw';
          left = w.behavior.throwTime;
        } else
          a.intent = {
            kind: 'move',
            x: crease.x,
            z: crease.z,
            speed: a.baseSpeed * w.behavior.bowlerRun,
            anim: 'run',
            facing: null,
          };
      } else {
        left -= c.dt;
        a.intent = standIntent('wave', crease.facing);
        if (left <= 0) phase = 'back';
      }
      return 'running';
    },
    () => {
      phase = 'back';
    },
  );
}

/** Chase game between two kids: the chaser runs at the other, who runs between park spots. Roles swap on a catch. */
export function chaseGame(): Leaf {
  let target: Poi | null = null;
  return action(
    (c) => {
      const { a, w } = c;
      const p = a.bb.partner;
      if (!p || !p.active) return 'failure';
      const speed = a.baseSpeed * w.behavior.chaseRun;
      if (a.bb.chaser) {
        if (dist(a, p) < a.radius + p.radius + 0.5) {
          a.bb.chaser = false;
          p.bb.chaser = true;
          a.intent = standIntent('wave');
        } else a.intent = { kind: 'move', x: p.x, z: p.z, speed, anim: 'run', facing: null };
        return 'running';
      }
      if (!target || dist(a, target) < 1.5) {
        const parks = w.pois.of('park');
        target = parks[Math.floor(w.rng() * parks.length) % parks.length] ?? null;
      }
      if (!target) return 'failure';
      a.intent = { kind: 'move', x: target.x, z: target.z, speed, anim: 'run', facing: null };
      return 'running';
    },
    () => {
      target = null;
    },
  );
}

/** Look direction helper used by the system: where a person at (x, z) facing h turns the head to see a point. */
export function headToward(
  x: number,
  z: number,
  h: number,
  tx: number,
  tz: number,
  max: number,
): number {
  return clamp(wrapAngle(Math.atan2(tx - x, tz - z) - h), -max, max);
}
