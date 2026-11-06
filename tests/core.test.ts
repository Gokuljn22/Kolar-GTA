import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../src/core/EventBus';
import { GameLoop } from '../src/core/GameLoop';
import { clamp, lerp, smoothFactor } from '../src/core/math';
import type { DriveInput } from '../src/core/vehicleTypes';
import auto from '../src/data/vehicles/auto.json';
import { fovForSpeed } from '../src/engine/ChaseCamera';
import { commandsFromKeys, type ControlMap } from '../src/engine/input';
import { drive } from '../src/systems/drive';

const cfg = { step: 1 / 60, maxFrame: 0.25 };

describe('GameLoop', () => {
  it('runs fixed steps for a frame', () => {
    const update = vi.fn();
    new GameLoop(cfg, update, () => {}).frame(0.1);
    expect(update).toHaveBeenCalledTimes(6);
  });
  it('carries remainder as alpha', () => {
    const render = vi.fn();
    new GameLoop(cfg, () => {}, render).frame(1.5 / 60);
    expect(render.mock.calls[0]?.[0]).toBeCloseTo(0.5);
  });
  it('clamps huge frames', () => {
    const update = vi.fn();
    new GameLoop(cfg, update, () => {}).frame(10);
    expect(update).toHaveBeenCalledTimes(15);
  });
});

describe('math', () => {
  it('clamp, lerp, smoothFactor', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(lerp(0, 10, 0.5)).toBe(5);
    expect(smoothFactor(5, 0)).toBe(0);
    expect(smoothFactor(5, 100)).toBeCloseTo(1);
  });
  it('fov grows with speed', () => {
    expect(fovForSpeed(0, 20, 60, 80)).toBe(60);
    expect(fovForSpeed(40, 20, 60, 80)).toBe(80);
  });
});

describe('EventBus', () => {
  it('delivers and unsubscribes', () => {
    const bus = new EventBus<{ hit: number }>();
    const h = vi.fn();
    const off = bus.on('hit', h);
    bus.emit('hit', 3);
    off();
    bus.emit('hit', 4);
    expect(h).toHaveBeenCalledTimes(1);
    expect(h).toHaveBeenCalledWith(3);
  });
});

describe('input', () => {
  const map: ControlMap = {
    throttle: ['KeyW'],
    brake: ['KeyS'],
    left: ['KeyA'],
    right: ['KeyD'],
    handbrake: ['Space'],
    horn: ['KeyH'],
    rain: ['KeyR'],
    pause: ['KeyP'],
    run: ['ShiftLeft'],
    enter: ['KeyF'],
    debug: ['F3'],
  };
  it('maps keys to commands, A = +1 steer', () => {
    expect(commandsFromKeys(new Set(['KeyW', 'KeyA']), map)).toEqual({
      steer: 1,
      thr: true,
      brk: false,
      hb: false,
    });
    expect(commandsFromKeys(new Set(['KeyA', 'KeyD']), map).steer).toBe(0);
  });
});

describe('drive', () => {
  const run = (inp: DriveInput, secs: number, rain = false) => {
    const v = { x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0 };
    for (let i = 0; i < secs * 60; i++) drive(v, inp, 1 / 60, auto.handling, rain);
    return v;
  };
  const gas: DriveInput = { steer: 0, thr: true, brk: false, hb: false };
  const left: DriveInput = { ...gas, steer: 1 };

  it('accelerates toward +z within max speed', () => {
    const v = run(gas, 10);
    expect(v.z).toBeGreaterThan(50);
    expect(Math.hypot(v.vx, v.vz)).toBeLessThanOrEqual(auto.handling.maxSpeed);
  });
  it('steer +1 turns toward +x', () => {
    const v = run(left, 3);
    expect(v.h).toBeGreaterThan(0);
    expect(v.x).toBeGreaterThan(0);
  });
  it('rain changes the path (less grip)', () => {
    expect(run(left, 3, true).x).not.toBeCloseTo(run(left, 3, false).x);
  });
});
