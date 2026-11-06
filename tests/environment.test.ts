import { describe, expect, it } from 'vitest';
import { lerpRgb, parseHex, scaleRgb, toHexInt } from '../src/core/color';
import type { EnvironmentDef } from '../src/core/environmentTypes';
import { EventBus } from '../src/core/EventBus';
import type { GameEvents, MissionDef } from '../src/core/missionTypes';
import type { TownDef } from '../src/core/townTypes';
import envJson from '../src/data/environment.json';
import tomato from '../src/data/missions/tomato.json';
import townJson from '../src/data/town.json';
import { DayClock } from '../src/systems/DayClock';
import { advanceHour, environmentAt } from '../src/systems/environment';
import { payout } from '../src/systems/missions/rules';
import { WeatherSystem } from '../src/systems/WeatherSystem';
import { generateTown } from '../src/systems/town/layout';
import { formatClock } from '../src/ui/format';

const env = envJson as EnvironmentDef;
const mission: MissionDef = tomato;

describe('color', () => {
  it('parses, mixes and packs', () => {
    expect(parseHex('#ff8000')).toEqual([255, 128, 0]);
    expect(toHexInt([255, 128, 0])).toBe(0xff8000);
    expect(toHexInt(lerpRgb([0, 0, 0], [200, 100, 50], 0.5))).toBe(0x643219);
    expect(scaleRgb([100, 50, 0], 0.5)).toEqual([50, 25, 0]);
  });
});

describe('day clock', () => {
  it('a 360 s day starting at 7:30 reaches 7:30 again after 360 s', () => {
    const c = new DayClock(env.dayLength, env.startHour);
    for (let i = 0; i < 360 * 60; i++) c.update(1 / 60);
    expect(c.hour).toBeCloseTo(7.5, 1);
  });
  it('advances 24 h per day and wraps', () => {
    expect(advanceHour(7.5, 15, 360)).toBeCloseTo(8.5); // 15 s = 1 game hour
    expect(advanceHour(23.5, 15, 360)).toBeCloseTo(0.5);
  });
  it('formats 12 h clock', () => {
    expect(formatClock(7.5)).toBe('7:30 AM');
    expect(formatClock(0)).toBe('12:00 AM');
    expect(formatClock(12)).toBe('12:00 PM');
    expect(formatClock(13.25)).toBe('1:15 PM');
  });
});

describe('environment', () => {
  it('morning start is daylight with the sun up', () => {
    const s = environmentAt(env, env.startHour, 0);
    expect(s.sunDir[1]).toBeGreaterThan(0.3);
    expect(s.sunIntensity).toBeGreaterThan(1);
    expect(s.night).toBeLessThan(0.2);
  });
  it('midnight is dark blue with the moon up and lamps on', () => {
    const s = environmentAt(env, 0, 0);
    expect(s.sunIntensity).toBe(0);
    expect(s.moonIntensity).toBeGreaterThan(0.3);
    expect(s.night).toBe(1);
    expect(s.sky).toBe(0x0a1228);
  });
  it('dusk sky is orange', () => {
    const s = environmentAt(env, 17.7, 0);
    expect(s.sky).toBe(0xf08a4b);
  });
  it('rain darkens the sky, dims the sun and shortens the fog', () => {
    const dry = environmentAt(env, 12, 0);
    const wet = environmentAt(env, 12, 1);
    expect(wet.sunIntensity).toBeLessThan(dry.sunIntensity);
    expect(wet.fogFar).toBe(env.rain.fogFar);
    expect(wet.sky).not.toBe(dry.sky);
    const dim = (hex: number) => ((hex >> 16) & 255) + ((hex >> 8) & 255) + (hex & 255);
    expect(dim(wet.sky)).toBeLessThan(dim(dry.sky));
  });
});

describe('weather and pay', () => {
  it('R toggles rain, fades in and out, and emits', () => {
    const bus = new EventBus<GameEvents>();
    const seen: boolean[] = [];
    bus.on('weather:rain', (e) => seen.push(e.raining));
    const w = new WeatherSystem(bus, 2);
    w.toggle();
    w.update(1);
    expect(w.amount).toBeCloseTo(0.5);
    w.update(5);
    expect(w.amount).toBe(1);
    w.toggle();
    w.update(5);
    expect(w.amount).toBe(0);
    expect(seen).toEqual([true, false]);
  });
  it('rain adds 25% to pay', () => {
    expect(payout(5, 20, mission.pay)).toBe(240);
    expect(payout(5, 20, mission.pay, true)).toBe(300);
  });
});

describe('scenery', () => {
  const town = generateTown(townJson as TownDef);
  it('has streetlights and outskirt trees with solid trunks, clear of roads', () => {
    expect(town.lamps.length).toBeGreaterThan(100);
    expect(town.trees.length).toBeGreaterThan(30);
    const def = townJson as TownDef;
    for (const t of town.trees) {
      expect(Math.max(Math.abs(t.x), Math.abs(t.z))).toBeGreaterThanOrEqual(def.outskirts.minHalf);
    }
  });
  it('only houses get a window pattern', () => {
    const windowed = town.parts.filter((p) => p.windows);
    expect(windowed.length).toBeGreaterThan(50);
    expect(windowed.every((p) => p.shape === 'box' && p.solid)).toBe(true);
  });
});
