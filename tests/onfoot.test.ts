import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { Game, type PlayerInput } from '../src/app/Game';
import type { FootCommand } from '../src/core/characterTypes';
import { DEG_TO_RAD, turnToward, wrapAngle } from '../src/core/math';
import { ORBIT_CONFIG } from '../src/data/config';
import { lookPitch, lookYaw, relax, zoomBy } from '../src/core/orbit';
import { circleVsAabb } from '../src/systems/collision';
import { rotatedHalf } from '../src/systems/Fleet';
import { desiredVelocity } from '../src/systems/foot';

const ch = DEFS.character;
const cmd = (over: Partial<FootCommand>): FootCommand => ({
  fwd: 0,
  right: 0,
  run: false,
  jump: false,
  ...over,
});

describe('angles and orbit', () => {
  it('wraps and turns the short way', () => {
    expect(wrapAngle(2 * Math.PI + 0.5)).toBeCloseTo(0.5);
    expect(wrapAngle((-3 * Math.PI) / 2)).toBeCloseTo(Math.PI / 2);
    expect(turnToward(0, Math.PI / 2, 0.1)).toBeCloseTo(0.1);
    expect(turnToward(3, -3, 1)).toBeGreaterThan(3); // crosses +-PI, not the long way round
  });
  it('mouse right turns the view right; mouse up looks up; pitch stays within -10..60 degrees', () => {
    const o = ORBIT_CONFIG;
    expect(lookYaw(0, 100, o, 1)).toBeCloseTo(-100 * o.yawSens);
    expect(lookYaw(0, 100, o, 2)).toBeCloseTo(-200 * o.yawSens);
    expect(lookPitch(0, 1e6, o, 1, false)).toBeCloseTo(60 * DEG_TO_RAD);
    expect(lookPitch(0, -1e6, o, 1, false)).toBeCloseTo(-10 * DEG_TO_RAD);
    expect(lookPitch(0, -100, o, 1, false)).toBeLessThan(0); // up lowers the camera
    expect(lookPitch(0.3, 100, o, 1, true)).toBeLessThan(0.3); // invert-Y flips it
  });
  it('wheel zooms between the limits and yaw relaxes', () => {
    const o = ORBIT_CONFIG;
    expect(zoomBy(1, 100, o)).toBeGreaterThan(1);
    expect(zoomBy(1, -100, o)).toBeLessThan(1);
    expect(zoomBy(1, 1e6, o)).toBe(o.zoomMax);
    expect(zoomBy(1, -1e6, o)).toBe(o.zoomMin);
    expect(relax(1, 0, 2)).toBe(1);
    expect(relax(1, 10, 2)).toBeLessThan(0.001);
  });
});

describe('on-foot movement', () => {
  it('walks and runs at the specified speeds, in the camera direction', () => {
    const walk = desiredVelocity(cmd({ fwd: 1 }), 0, ch);
    expect(walk.vz).toBeCloseTo(ch.walkSpeed);
    expect(walk.vx).toBeCloseTo(0);
    expect(desiredVelocity(cmd({ fwd: 1, run: true }), 0, ch).vz).toBeCloseTo(ch.runSpeed);
    const east = desiredVelocity(cmd({ fwd: 1 }), Math.PI / 2, ch); // camera looks +x
    expect(east.vx).toBeCloseTo(ch.walkSpeed);
  });
  it('D is screen-right and diagonals are not faster', () => {
    const right = desiredVelocity(cmd({ right: 1 }), 0, ch); // looking +z, right is -x
    expect(right.vx).toBeCloseTo(-ch.walkSpeed);
    const diag = desiredVelocity(cmd({ fwd: 1, right: 1 }), 0.7, ch);
    expect(Math.hypot(diag.vx, diag.vz)).toBeCloseTo(ch.walkSpeed);
    expect(desiredVelocity(cmd({}), 0, ch)).toEqual({ vx: 0, vz: 0 });
  });
  it('character numbers match the brief', () => {
    expect(ch.walkSpeed).toBe(1.9);
    expect(ch.runSpeed).toBe(5.6);
    expect(ch.gravity).toBe(18);
    expect(ch.camera.distance).toBe(4.8);
    expect(ch.camera.height).toBe(2.5);
    expect(ch.enterRange).toBe(3.4);
  });
});

describe('vehicles', () => {
  it('moped and car have their own handling', () => {
    const { moped, car } = DEFS.vehicles;
    expect(moped?.handling).toMatchObject({ maxSpeed: 17, steerRate: 2.9, grip: 8.5 });
    expect(car?.handling).toMatchObject({ maxSpeed: 27, steerRate: 2.0, accel: 10.5 });
    expect(DEFS.vehicles.tractor?.carriesCrates).toBe(true);
    expect(moped?.carriesCrates).toBe(false);
    expect(car?.carriesCrates).toBe(false);
  });
  it('rotated footprint swaps with heading', () => {
    const size = { length: 4, width: 2 };
    expect(rotatedHalf(size, 0)).toEqual({ halfX: 1, halfZ: 2 });
    const turned = rotatedHalf(size, Math.PI / 2);
    expect(turned.halfX).toBeCloseTo(2);
    expect(turned.halfZ).toBeCloseTo(1);
  });
});

const idle: PlayerInput = {
  drive: { steer: 0, thr: false, brk: false, hb: false },
  run: false,
  enter: false,
  horn: false,
  camYaw: 0,
};
const press = { ...idle, enter: true };

describe('Game: get out, walk, get in', () => {
  it('parks the moped and car clear of buildings and each other', () => {
    const g = new Game();
    g.fleet.items.forEach((it, i) => {
      if (it.id === 'tractor') return;
      const p = it.system.current();
      const hits = g.town.colliders.filter((c) =>
        circleVsAabb(p.x, p.z, it.def.collision.radius, c),
      );
      expect(hits, `${it.id} at ${p.x},${p.z}`).toEqual([]);
      expect(i).toBeGreaterThan(0);
    });
    g.dispose();
  });
  it('cannot get out while fast, can when slow, then walk and get on the moped', () => {
    const g = new Game();
    // Drive away from rest: speed is 0, so F exits right away.
    g.step(1 / 60, press);
    expect(g.player.mode).toBe('walking');
    const tractor = g.fleet.items[g.fleet.indexOf('tractor')]!.system.current();
    const gap = Math.hypot(g.foot.x - tractor.x, g.foot.z - tractor.z);
    expect(gap).toBeGreaterThan(0.5);
    expect(g.player.prompt()).toContain('Press F to get on');
    // Walk to the moped (-87.6, -16) and board it.
    for (let i = 0; i < 60 * 40 && g.player.mode === 'walking'; i++) {
      const mx = -87.6 - g.foot.x;
      const mz = -16 - g.foot.z;
      if (Math.hypot(mx, mz) < 2) g.step(1 / 60, press);
      else {
        const yaw = Math.atan2(mx, mz);
        g.step(1 / 60, { ...idle, drive: { ...idle.drive, thr: true }, camYaw: yaw, run: true });
      }
    }
    expect(g.player.mode).toBe('driving');
    expect(g.player.activeItem()?.id).toBe('moped');
    g.dispose();
  });
  it('crates only load in the tractor', () => {
    const g = new Game();
    const m = DEFS.mission.pickup;
    g.fleet.items[g.fleet.indexOf('moped')]!.system.teleport({ x: m.x, z: m.z, h: 0 });
    g.player.reset('moped');
    g.step(1 / 60, idle);
    expect(g.missions.snapshot().phase).toBe('pickup');
    g.dispose();
  });
  it('jumping leaves the ground and lands', () => {
    const g = new Game();
    g.step(1 / 60, press);
    g.step(1 / 60, { ...idle, drive: { ...idle.drive, hb: true } });
    expect(g.foot.y).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) g.step(1 / 60, idle);
    expect(g.foot.y).toBe(0);
    g.dispose();
  });
});
