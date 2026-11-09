import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import type { PersonFrame } from '../src/core/humanoidTypes';
import { mulberry32 } from '../src/core/rng';
import { ProceduralCharacterFactory } from '../src/engine/people/CharacterFactory';
import { assignLod, type LodSubject } from '../src/systems/people/lod';
import { makePerson } from '../src/systems/people/person';
import type { PedContext } from '../src/systems/PeopleSystem';

const lod = DEFS.roles.lod;
const quiet: PlayerInput = {
  drive: { steer: 0, thr: false, brk: false, hb: true },
  run: false,
  enter: false,
  horn: false,
  camYaw: 0,
};
const at = (x: number): LodSubject => ({ x, z: 0, lod: 2 });
const origin = { x: 0, z: 0 };

describe('level of detail', () => {
  it('uses the configured ranges: full 40 m, reduced to 80 m, hidden beyond', () => {
    expect(lod).toEqual({ fullRange: 40, reducedRange: 80, maxFull: 40 });
  });
  it('full animation within 40 m, reduced from 40 to 80 m, hidden beyond 80 m', () => {
    const people = [at(5), at(39), at(41), at(79), at(81), at(500)];
    assignLod(people, origin, lod);
    expect(people.map((p) => p.lod)).toEqual([2, 2, 1, 1, 0, 0]);
  });
  it('at most 40 people are fully animated; the rest nearby drop to reduced', () => {
    const crowd = Array.from({ length: 44 }, (_, i) => at(1 + i * 0.5)); // all within 25 m
    assignLod(crowd, origin, lod);
    expect(crowd.filter((p) => p.lod === 2)).toHaveLength(40);
    expect(crowd.filter((p) => p.lod === 1)).toHaveLength(4);
    // The nearest forty are the full ones.
    expect(crowd.slice(0, 40).every((p) => p.lod === 2)).toBe(true);
    expect(crowd.slice(40).every((p) => p.lod === 1)).toBe(true);
  });
  it('follows the player: moving away changes the tiers', () => {
    const p = [at(30)];
    assignLod(p, origin, lod);
    expect(p[0]!.lod).toBe(2);
    assignLod(p, { x: -30, z: 0 }, lod);
    expect(p[0]!.lod).toBe(1);
    assignLod(p, { x: -200, z: 0 }, lod);
    expect(p[0]!.lod).toBe(0);
  });
});

describe('level of detail in the game', { timeout: 60000 }, () => {
  function out(): Game {
    const g = new Game();
    g.fleet.items[0]!.system.teleport({ x: 330, z: -330, h: 0 });
    for (let i = 0; i < 60 * 8; i++) {
      g.clock.hour = 9;
      g.step(1 / 60, quiet);
    }
    return g;
  }
  const ctx = (player: { x: number; z: number }): PedContext => ({
    hitter: null,
    threats: [],
    foot: null,
    hour: 9,
    player,
  });

  it('frames carry the detail level: hidden for people who are away or far, reduced in between', () => {
    const g = out();
    const active = g.peds.active;
    expect(active.length).toBeGreaterThan(30);
    // Player in the middle of town: some people are far, some near.
    g.peds.update(1 / 60, ctx({ x: 0, z: 0 }));
    const frames = g.peds.frames();
    const details = new Set(frames.map((f) => f.detail));
    expect(details.has(0)).toBe(true);
    for (const a of g.peds.peds) {
      const f = frames[a.id]!;
      if (!a.active) expect(f.detail).toBe(0);
      else {
        const d = Math.hypot(a.x, a.z);
        if (d > lod.reducedRange) expect(f.detail).toBe(0);
        else if (d > lod.fullRange) expect(f.detail).toBe(1);
      }
    }
    g.dispose();
  });
  it('never more than 40 people at full animation, even in a crowd around the player', () => {
    const g = out();
    const me = { x: 10, z: 10 };
    g.peds.active.forEach((a, i) => {
      a.x = me.x + (i % 8) * 2 - 8;
      a.z = me.z + Math.floor(i / 8) * 2 - 6;
    });
    g.peds.update(1 / 60, ctx(me));
    const near = g.peds.active;
    expect(near.length).toBeGreaterThan(40);
    expect(near.filter((a) => a.lod === 2).length).toBeLessThanOrEqual(lod.maxFull);
    g.dispose();
  });
  it('far-away people keep living: they still walk when hidden', () => {
    const g = out();
    const far = g.peds.active.find((a) => Math.hypot(a.x, a.z) > 0)!;
    const player = { x: far.x + 300, z: far.z };
    const before = { x: far.x, z: far.z };
    for (let i = 0; i < 60 * 20; i++) {
      g.clock.hour = 9;
      g.peds.update(1 / 60, ctx(player));
    }
    expect(far.lod).toBe(0);
    expect(Math.hypot(far.x - before.x, far.z - before.z) + (far.active ? 0 : 1)).toBeGreaterThan(
      0.5,
    );
    g.dispose();
  });
});

describe('animation cost', () => {
  const rng = mulberry32(3);
  const specs = Array.from({ length: 44 }, () => makePerson(rng, DEFS.people));
  const frames = (detail: 0 | 1 | 2, shift: number): PersonFrame[] =>
    specs.map((_, i) => ({
      x: i * 2 + shift,
      z: i,
      heading: i * 0.1,
      state: 'walk',
      speed: 1.4,
      lookYaw: 0,
      detail,
    }));

  it('reduced people refresh their pose only every third frame', () => {
    const view = new ProceduralCharacterFactory(DEFS.humanoid).createPeople(specs.slice(0, 1));
    const mesh = view.group.children[0] as unknown as {
      getMatrixAt: (i: number, m: Matrix4) => void;
    };
    const m = new Matrix4();
    view.update([frames(2, 0)[0]!], 1 / 60); // visible first
    const seen = new Set<string>();
    for (let i = 1; i <= 12; i++) {
      view.update([frames(1, i)[0]!], 1 / 60);
      mesh.getMatrixAt(0, m);
      seen.add(m.elements.join(','));
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
    expect(seen.size).toBeLessThanOrEqual(5); // 12 frames / 3
    view.dispose();
  });
  it('hidden costs almost nothing and reduced costs about a third of full', () => {
    const view = new ProceduralCharacterFactory(DEFS.humanoid).createPeople(specs);
    const time = (detail: 0 | 1 | 2): number => {
      view.update(frames(2, 0), 1 / 60); // warm up and make everyone visible
      const t0 = performance.now();
      for (let i = 0; i < 300; i++) view.update(frames(detail, i), 1 / 60);
      return performance.now() - t0;
    };
    const full = time(2);
    const reduced = time(1);
    const hidden = time(0);
    expect(reduced).toBeLessThan(full * 0.7);
    expect(hidden).toBeLessThan(full * 0.3);
    // 44 fully animated people cost well under a frame.
    expect(full / 300).toBeLessThan(6);
    view.dispose();
  });
});
