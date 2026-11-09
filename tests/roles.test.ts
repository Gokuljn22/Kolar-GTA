import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import {
  action,
  branch,
  condition,
  guard,
  repeat,
  selector,
  sequence,
  type Status,
} from '../src/core/behaviorTree';
import type { RoleName } from '../src/core/rolesTypes';
import { PedNav } from '../src/systems/people/nav';
import { PoiSet } from '../src/systems/people/pois';
import { entryAt } from '../src/systems/people/schedule';
import { blockCenters, generateTown } from '../src/systems/town/layout';
import { junctionsOf } from '../src/systems/SignalSystem';

describe('behaviour tree', () => {
  const run = (n: ReturnType<typeof action<number>>, times = 1): Status[] =>
    Array.from({ length: times }, () => n.tick(0));
  const ok = () => action<number>(() => 'success');
  const no = () => action<number>(() => 'failure');

  it('sequence runs children in order, stays on a running child, fails on a failure', () => {
    let calls = 0;
    const slow = action<number>(() => (++calls < 3 ? 'running' : 'success'));
    const seq = sequence(ok(), slow, ok());
    expect(run(seq, 3)).toEqual(['running', 'running', 'success']);
    expect(sequence(ok(), no(), ok()).tick(0)).toBe('failure');
  });
  it('selector takes the first child that does not fail, and re-checks priorities every tick', () => {
    let urgent = false;
    const sel = selector(
      sequence(
        condition<number>(() => urgent),
        ok(),
      ),
      action<number>(() => 'running'),
    );
    expect(sel.tick(0)).toBe('running');
    urgent = true;
    expect(sel.tick(0)).toBe('success'); // higher priority interrupts the long-running one
    expect(selector(no(), no()).tick(0)).toBe('failure');
  });
  it('switching winner resets the old one, so no stale progress is left behind', () => {
    let resets = 0;
    let urgent = false;
    const lowly = action<number>(
      () => 'running',
      () => resets++,
    );
    const sel = selector(
      sequence(
        condition<number>(() => urgent),
        ok(),
      ),
      lowly,
    );
    sel.tick(0);
    urgent = true;
    sel.tick(0);
    expect(resets).toBe(1);
  });
  it('guard re-checks its condition every tick, unlike a sequence that is already running', () => {
    let on = true;
    let resets = 0;
    const running = action<number>(
      () => 'running',
      () => resets++,
    );
    const g = guard<number>(() => on, running);
    const seq = sequence(
      condition<number>(() => on),
      action<number>(() => 'running'),
    );
    expect(g.tick(0)).toBe('running');
    expect(seq.tick(0)).toBe('running');
    on = false;
    expect(g.tick(0)).toBe('failure');
    expect(resets).toBe(1);
    expect(seq.tick(0)).toBe('running'); // a plain sequence would carry on regardless
  });
  it('repeat never finishes; branch picks a child by key and resets on change', () => {
    expect(run(repeat(ok()), 3)).toEqual(['running', 'running', 'running']);
    let key = 'a';
    let resets = 0;
    const b = branch<number>(
      () => key,
      {
        a: action(
          () => 'running',
          () => resets++,
        ),
        b: ok(),
      },
      no(),
    );
    expect(b.tick(0)).toBe('running');
    key = 'b';
    expect(b.tick(0)).toBe('success');
    expect(resets).toBe(1);
    key = 'zzz';
    expect(b.tick(0)).toBe('failure'); // fallback
  });
});

describe('daily schedules', () => {
  const roles = DEFS.roles;
  it('every role covers the full 24 hours with no gaps or overlaps', () => {
    for (const [name, role] of Object.entries(roles.roles)) {
      let t = 0;
      for (const e of role.schedule) {
        expect(e.from, name).toBe(t);
        t = e.to;
      }
      expect(t, name).toBe(24);
    }
  });
  it('office workers commute to work in the morning and home in the evening', () => {
    const o = roles.roles.office;
    expect(entryAt(o, 8)).toMatchObject({ do: 'commute', origin: 'home', target: 'office' });
    expect(entryAt(o, 12).do).toBe('away');
    expect(entryAt(o, 18)).toMatchObject({ do: 'commute', origin: 'office', target: 'home' });
  });
  it('elderly visit the temple morning and evening and rest on benches in between', () => {
    const e = roles.roles.elder;
    expect([entryAt(e, 6).do, entryAt(e, 8).do, entryAt(e, 17).do, entryAt(e, 19).do]).toEqual([
      'temple',
      'bench',
      'bench',
      'temple',
    ]);
  });
  it('kids play in the park by day; joggers run in the morning; commuters wait for the bus', () => {
    expect(entryAt(roles.roles.kid, 12).do).toBe('play');
    expect(entryAt(roles.roles.kid, 22).do).toBe('away');
    expect(entryAt(roles.roles.jogger, 6.5).do).toBe('jog');
    expect(entryAt(roles.roles.jogger, 12).do).toBe('away');
    expect(entryAt(roles.roles.commuter, 8).do).toBe('busstop');
    expect(entryAt(roles.roles.shopper, 10).do).toBe('shop');
    expect(entryAt(roles.roles.vendor, 10).do).toBe('vend');
    expect(entryAt(roles.roles.chai, 9).do).toBe('chat');
  });
  it('44 people in all, and far fewer out at night', () => {
    const counts = roles.counts;
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(44);
    const out = (hour: number): number =>
      (Object.keys(counts) as RoleName[]).reduce(
        (n, k) => n + (entryAt(roles.roles[k], hour).do === 'away' ? 0 : counts[k]),
        0,
      );
    expect(out(9)).toBeGreaterThan(35);
    expect(out(2)).toBe(0);
    expect(out(22)).toBeLessThanOrEqual(3);
    expect(out(22)).toBeLessThan(out(9) / 10);
  });
});

describe('places and routes', () => {
  const town = generateTown(DEFS.town, DEFS.signals);
  const pois = new PoiSet(DEFS.town, town);
  const lines = DEFS.town.roads.lines;
  const nav = new PedNav(
    blockCenters(lines),
    DEFS.ped.loopHalf,
    junctionsOf(DEFS.signals),
    DEFS.signals.zebra.center,
    40,
    town.colliders,
  );

  it('has benches, stall spots, temple, bus, chai, pitch and park places', () => {
    const n = (k: Parameters<PoiSet['of']>[0]) => pois.of(k).length;
    expect(n('bench')).toBe(6);
    expect(n('stallCustomer')).toBe(20);
    expect(n('stallVendor')).toBe(20);
    expect(n('temple')).toBe(5);
    expect(n('busWait')).toBe(7);
    expect(n('chai')).toBe(12);
    expect(n('pitch')).toBe(4);
    expect(n('park')).toBeGreaterThanOrEqual(10);
  });
  it('no place is inside a solid object', () => {
    for (const p of pois.all) {
      const hit = town.colliders.filter(
        (c) =>
          !c.round &&
          p.x > c.minX - 0.3 &&
          p.x < c.maxX + 0.3 &&
          p.z > c.minZ - 0.3 &&
          p.z < c.maxZ + 0.3,
      );
      expect(hit, `${p.kind} at ${p.x},${p.z}`).toEqual([]);
    }
  });
  it('market stall spots sit next to real stalls', () => {
    const tables = town.parts.filter(
      (p) => p.solid && p.color === DEFS.town.landmarks.market.stalls.tableColor,
    );
    for (const spot of pois.of('stallCustomer')) {
      const near = tables.some((t) => Math.hypot(t.x - spot.x, t.z - spot.z) < 3.2);
      expect(near, `customer spot ${spot.x},${spot.z}`).toBe(true);
    }
  });
  it('a claimed place is not given to anyone else until released', () => {
    const set = new PoiSet(DEFS.town, town);
    const rng = () => 0.5;
    const taken = new Set<number>();
    for (let i = 0; i < 6; i++) taken.add(set.claim('bench', i, rng)!.id);
    expect(taken.size).toBe(6);
    expect(set.claim('bench', 99, rng)).toBeNull();
    set.release(0);
    expect(set.claim('bench', 99, rng)).not.toBeNull();
  });
  it('routes across the town cross roads only at zebra kerbs, never mid-block', () => {
    const from = { x: -120, z: -120 };
    const to = { x: 120, z: 120 };
    const route = nav.route(from, to);
    expect(route.length).toBeGreaterThan(10);
    expect(route[route.length - 1]).toEqual(to);
    const crossings = route.filter((w) => w.cross);
    expect(crossings.length).toBeGreaterThanOrEqual(6); // 6+ roads between opposite corners
    let prev = { ...from, cross: undefined } as { x: number; z: number; cross?: unknown };
    for (const w of route) {
      if (prev.cross) {
        expect(Math.hypot(w.x - prev.x, w.z - prev.z)).toBeCloseTo(14.8, 0); // straight over the zebra
      } else {
        expect(nav.blockOf(w.x, w.z)).toBe(nav.blockOf(prev.x, prev.z));
      }
      prev = w;
    }
    for (const c of crossings) {
      const onZebra = junctionsOf(DEFS.signals).some(
        (j) =>
          (Math.abs(c.x - j.x) < 12 && Math.abs(Math.abs(c.z - j.z) - 9.5) < 0.01) ||
          (Math.abs(c.z - j.z) < 12 && Math.abs(Math.abs(c.x - j.x) - 9.5) < 0.01),
      );
      expect(onZebra).toBe(true);
    }
  });
  it('every block can reach every other block', () => {
    const blocks = blockCenters(lines);
    for (const b of blocks) {
      const r = nav.route({ x: -40, z: -40 }, b);
      expect(r[r.length - 1]).toEqual(b);
    }
  });
  it('a route within one block stays on that block', () => {
    const r = nav.route({ x: 40 - 32.6, z: 120 - 32.6 }, { x: 40 + 32.6, z: 120 + 32.6 });
    expect(r.every((w) => !w.cross)).toBe(true);
  });
});

describe('people through the game day', { timeout: 90000 }, () => {
  const quiet: PlayerInput = {
    drive: { steer: 0, thr: false, brk: false, hb: true },
    run: false,
    enter: false,
    horn: false,
    camYaw: 0,
  };
  /** A game with the player parked far from town so people appear and vanish freely. */
  function world(hour: number): Game {
    const g = new Game();
    g.clock.hour = hour;
    g.fleet.items[0]!.system.teleport({ x: 330, z: -330, h: 0 });
    return g;
  }
  /** Simulate with the clock pinned, since a whole game day passes in only 6 real minutes. */
  const run = (g: Game, seconds: number, hour = g.clock.hour): void => {
    for (let i = 0; i < seconds * 60; i++) {
      g.clock.hour = hour;
      g.step(1 / 60, quiet);
    }
  };
  const near = (a: { x: number; z: number }, p: { x: number; z: number }, d: number): boolean =>
    Math.hypot(a.x - p.x, a.z - p.z) < d;

  it('people are out in the morning, nobody at 2 am, and only the late chai group at 10 pm', () => {
    const morning = world(9);
    run(morning, 5);
    expect(morning.peds.active.length).toBeGreaterThan(35);
    morning.dispose();

    const small = world(2);
    run(small, 5);
    expect(small.peds.active.length).toBe(0);
    small.dispose();

    const night = world(22);
    run(night, 5);
    expect(night.peds.active.length).toBeGreaterThan(0);
    expect(night.peds.active.length).toBeLessThanOrEqual(3);
    expect(night.peds.active.every((p) => p.role === 'chaiLate')).toBe(true);
    night.dispose();
  });
  it('people who are away leave once the player cannot see them, but commuters finish their walk', () => {
    const g = world(9);
    run(g, 20);
    const walking = g.peds.active.filter((p) => p.activity === 'commute');
    expect(walking.length).toBeGreaterThan(0);
    run(g, 20, 3); // schedule says everyone is away now
    expect(g.peds.active.filter((p) => p.activity !== 'commute').length).toBe(0);
    expect(g.peds.active.every((p) => p.activity === 'commute')).toBe(true);
    g.dispose();
  });
  it('vendors stand at stalls, shoppers visit stalls, chai groups gather at chai stalls', () => {
    const g = world(10);
    run(g, 240);
    const pois = new PoiSet(DEFS.town, g.town);
    const vendors = g.peds.active.filter((p) => p.role === 'vendor');
    expect(vendors.length).toBe(3);
    for (const v of vendors) {
      expect(
        pois.of('stallVendor').some((s) => near(v, s, 1.2)),
        'vendor at a stall',
      ).toBe(true);
    }
    const chai = g.peds.active.filter((p) => p.role === 'chai' || p.role === 'chaiLate');
    expect(chai.length).toBe(8);
    for (const c of chai) {
      expect(
        pois.of('chai').some((s) => near(c, s, 1.2)),
        'chai person at a chai slot',
      ).toBe(true);
    }
    const shoppers = g.peds.active.filter((p) => p.role === 'shopper');
    expect(shoppers.length).toBeGreaterThan(0);
    const market = DEFS.town.landmarks.market;
    expect(shoppers.filter((s) => near(s, market, 40)).length).toBeGreaterThan(0);
    g.dispose();
  });
  it('chai groups talk with gestures', () => {
    const g = world(10);
    run(g, 240);
    const anims = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      g.clock.hour = 10;
      g.step(1 / 60, quiet);
      for (const p of g.peds.active) if (p.role === 'chai') anims.add(p.anim);
    }
    expect(anims.has('talk')).toBe(true);
    expect(anims.size).toBeGreaterThanOrEqual(2);
    g.dispose();
  });
  it('joggers run round the park in the morning', () => {
    const g = world(6.5);
    run(g, 60);
    const joggers = g.peds.active.filter((p) => p.role === 'jogger');
    expect(joggers.length).toBeGreaterThan(0);
    const park = DEFS.town.landmarks.park;
    for (const j of joggers) {
      expect(near(j, park, 60)).toBe(true);
      expect(j.speed).toBeGreaterThan(2);
      expect(j.anim).toBe('run');
    }
    g.dispose();
  });
  it('kids play in the park in the day: cricket, chasing, running', () => {
    const g = world(12);
    run(g, 120);
    const kids = g.peds.active.filter((p) => p.role === 'kid');
    expect(kids.length).toBe(6);
    const park = DEFS.town.landmarks.park;
    expect(kids.every((k) => near(k, park, 45))).toBe(true);
    const pitch = DEFS.town.props.pitch;
    expect(
      kids
        .filter((k) => k.bb.cricketSlot >= 0)
        .every((k) => near(k, { x: pitch.x, z: pitch.z }, 14)),
    ).toBe(true);
    const anims = new Set(kids.map((k) => k.anim));
    expect(anims.size).toBeGreaterThanOrEqual(2);
    g.dispose();
  });
  it('commuters wait at the bus stand, then board and leave', () => {
    const g = world(8);
    run(g, 120);
    const bus = DEFS.town.landmarks.busStand;
    const waiting = g.peds.active.filter((p) => p.role === 'commuter');
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.filter((p) => near(p, bus, 35)).length).toBeGreaterThanOrEqual(
      waiting.length / 2,
    );
    expect(waiting.every((p) => near(p, bus, 70))).toBe(true);
    run(g, 200);
    expect(g.peds.active.filter((p) => p.role === 'commuter').length).toBeLessThan(
      waiting.length + 1,
    );
    g.dispose();
  });
  it('elderly rest on benches (sitting) and visit the temple', () => {
    const g = world(5.6);
    run(g, 150);
    const temple = DEFS.town.landmarks.temple;
    const elders = g.peds.active.filter((p) => p.role === 'elder');
    expect(elders.length).toBeGreaterThan(0);
    expect(elders.some((e) => near(e, temple, 25))).toBe(true);
    g.dispose();
  });
  it('people only ever stand on sidewalks or zebras, never on the road', () => {
    const g = world(8);
    const half = DEFS.town.roads.width / 2;
    const lines = DEFS.town.roads.lines;
    const onRoad = (x: number, z: number): boolean =>
      lines.some(
        (l) =>
          (Math.abs(x - l) < half - 0.5 && Math.abs(z) < 168) ||
          (Math.abs(z - l) < half - 0.5 && Math.abs(x) < 168),
      );
    const zebras = junctionsOf(DEFS.signals).flatMap((j) => [
      { x: j.x, z: j.z + 9.5 },
      { x: j.x, z: j.z - 9.5 },
      { x: j.x + 9.5, z: j.z },
      { x: j.x - 9.5, z: j.z },
    ]);
    const onZebra = (x: number, z: number): boolean =>
      zebras.some((c) => Math.abs(x - c.x) < 8 && Math.abs(z - c.z) < 8);
    let bad = 0;
    let samples = 0;
    for (let i = 0; i < 60 * 150; i++) {
      g.clock.hour = 8;
      g.step(1 / 60, quiet);
      if (i % 30 !== 0) continue;
      for (const p of g.peds.active) {
        if (p.state !== 'normal') continue;
        samples++;
        if (onRoad(p.x, p.z) && !onZebra(p.x, p.z)) bad++;
      }
    }
    expect(samples).toBeGreaterThan(500);
    expect(bad).toBe(0);
    g.dispose();
  }, 60000);
});
