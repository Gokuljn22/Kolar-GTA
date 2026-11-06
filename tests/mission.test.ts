import { describe, expect, it, vi } from 'vitest';
import { stepBody } from '../src/core/ballistics';
import { EventBus } from '../src/core/EventBus';
import { bearing } from '../src/core/math';
import type { GameEvents, MissionDef, MoneyStorage } from '../src/core/missionTypes';
import tomato from '../src/data/missions/tomato.json';
import { MissionSystem } from '../src/systems/MissionSystem';
import { canStopIn, payout, pickDrop, timeLimit } from '../src/systems/missions/rules';
import { WalletSystem } from '../src/systems/WalletSystem';
import { formatDistance, formatKmh, formatMoney, formatTime } from '../src/ui/format';
import { buildHudModel } from '../src/ui/hudModel';

const def: MissionDef = tomato;
const [bus3, temple, dhaba] = def.drops as [
  (typeof def.drops)[0],
  (typeof def.drops)[0],
  (typeof def.drops)[0],
];
const atMarket = { x: def.pickup.x, z: def.pickup.z, speed: 0 };

function setup(rngValue = 0) {
  const bus = new EventBus<GameEvents>();
  const events: string[] = [];
  (['mission:loaded', 'mission:crateLost', 'mission:delivered', 'mission:failed'] as const).forEach(
    (e) => bus.on(e, () => events.push(e)),
  );
  return { bus, events, m: new MissionSystem(def, bus, () => rngValue) };
}

describe('mission rules', () => {
  it('time limit = manhattan / 9 + 30', () => {
    // market (-40,0) -> bus stand (120,106): 160 + 106 = 266 -> 29.6 + 30 -> 60
    expect(timeLimit(def.pickup, bus3, def.timer)).toBe(60);
  });
  it('pay = 40/crate + 2/second left', () => {
    expect(payout(5, 20, def.pay)).toBe(240);
    expect(payout(3, 0, def.pay)).toBe(120);
    expect(payout(5, 20.9, def.pay)).toBe(240);
  });
  it('needs to be slow inside the ring', () => {
    expect(canStopIn({ ...atMarket, speed: 2 }, def.pickup, def.stopSpeed)).toBe(true);
    expect(canStopIn({ ...atMarket, speed: 4 }, def.pickup, def.stopSpeed)).toBe(false);
    expect(canStopIn({ x: 0, z: 50, speed: 0 }, def.pickup, def.stopSpeed)).toBe(false);
  });
  it('never repeats the last drop', () => {
    for (const r of [0, 0.34, 0.67, 0.99]) {
      expect(pickDrop(def.drops, temple.id, () => r).id).not.toBe(temple.id);
    }
  });
});

describe('MissionSystem', () => {
  it('loads 5 crates when stopped in the market ring', () => {
    const { m, events } = setup();
    m.update(1 / 60, { ...atMarket, speed: 10 }, 0);
    expect(m.snapshot().phase).toBe('pickup');
    m.update(1 / 60, atMarket, 0);
    expect(m.snapshot().phase).toBe('delivering');
    expect(m.snapshot().crates).toBe(5);
    expect(events).toEqual(['mission:loaded']);
  });
  it('a hard crash drops one crate, with cooldown', () => {
    const { m, events } = setup();
    m.update(0.01, atMarket, 0);
    const far = { x: 0, z: 50, speed: 10 };
    m.update(0.01, far, 8);
    m.update(0.01, far, 8);
    expect(m.snapshot().crates).toBe(4);
    m.update(1, far, 8);
    expect(m.snapshot().crates).toBe(3);
    m.update(0.01, far, 5);
    expect(m.snapshot().crates).toBe(3);
    expect(events.filter((e) => e === 'mission:crateLost')).toHaveLength(2);
  });
  it('delivers and pays', () => {
    const bus = new EventBus<GameEvents>();
    const pays: number[] = [];
    bus.on('mission:delivered', (e) => pays.push(e.pay));
    const m = new MissionSystem(def, bus, () => 0);
    m.update(0.01, atMarket, 0);
    const target = m.snapshot().target;
    m.update(0.01, { x: target.x, z: target.z, speed: 0 }, 0);
    expect(m.snapshot().phase).toBe('pickup');
    expect(pays).toHaveLength(1);
    expect(pays[0]).toBeGreaterThanOrEqual(5 * def.pay.perCrate);
  });
  it('fails when time runs out', () => {
    const { m, events } = setup();
    m.update(0.01, atMarket, 0);
    m.update(1000, { x: 0, z: 50, speed: 10 }, 0);
    expect(events).toContain('mission:failed');
    expect(m.snapshot().phase).toBe('pickup');
  });
  it('fails when all crates are lost', () => {
    const { m, events } = setup();
    m.update(0.01, atMarket, 0);
    for (let i = 0; i < def.crates; i++) m.update(1, { x: 0, z: 50, speed: 10 }, 9);
    expect(events.filter((e) => e === 'mission:crateLost')).toHaveLength(def.crates);
    expect(events).toContain('mission:failed');
  });
  it('uses all drops', () => {
    expect([bus3.id, temple.id, dhaba.id]).toEqual(['bus', 'temple', 'dhaba']);
  });
});

describe('WalletSystem', () => {
  it('adds pay and saves', async () => {
    const save = vi.fn(async () => undefined);
    const store: MoneyStorage = { load: async () => 100, save };
    const bus = new EventBus<GameEvents>();
    const w = new WalletSystem(bus, store);
    await w.load();
    expect(w.money).toBe(100);
    bus.emit('mission:delivered', { crates: 5, secondsLeft: 10, pay: 220 });
    expect(w.money).toBe(320);
    expect(save).toHaveBeenCalledWith(320);
    w.dispose();
    bus.emit('mission:delivered', { crates: 1, secondsLeft: 0, pay: 40 });
    expect(w.money).toBe(320);
  });
});

describe('ballistics and helpers', () => {
  it('thrown body lands and stays', () => {
    const b = { x: 0, y: 1, z: 0, vx: 2, vy: 4, vz: 0 };
    let landed = false;
    for (let i = 0; i < 300 && !landed; i++) landed = stepBody(b, 1 / 60, 18, 0.17);
    expect(landed).toBe(true);
    expect(b.y).toBe(0.17);
    expect(b.x).toBeGreaterThan(0);
  });
  it('bearing: 0 faces +z, +x is 90 degrees', () => {
    expect(bearing(0, 1)).toBe(0);
    expect(bearing(1, 0)).toBeCloseTo(Math.PI / 2);
  });
});

describe('hud formatting', () => {
  it('formats', () => {
    expect(formatTime(75.2)).toBe('1:16');
    expect(formatTime(-3)).toBe('0:00');
    expect(formatKmh(10)).toBe(36);
    expect(formatMoney(240)).toBe('₹240');
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(1500)).toBe('1.5 km');
  });
  it('timer goes urgent under 10 s', () => {
    const snap = { phase: 'delivering' as const, crates: 4, timeLeft: 9, target: bus3 };
    const car = { x: 0, z: 0, speed: 5 };
    const env = { hour: 7.5, rain: false };
    expect(buildHudModel(snap, car, 50, def, env).urgent).toBe(true);
    expect(buildHudModel({ ...snap, timeLeft: 30 }, car, 50, def, env).urgent).toBe(false);
    const idle = buildHudModel({ ...snap, phase: 'pickup', timeLeft: 0 }, car, 50, def, env);
    expect(idle.timer).toBeNull();
    expect(idle.urgent).toBe(false);
  });
});
