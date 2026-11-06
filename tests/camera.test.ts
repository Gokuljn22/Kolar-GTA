import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { DEG_TO_RAD } from '../src/core/math';
import { CAMERA_CONFIG, MOUSE_CONFIG, ORBIT_CONFIG } from '../src/data/config';
import { DEFS } from '../src/app/defs';
import { CameraRig, type Look, type RigTarget } from '../src/engine/CameraRig';
import { MouseSettings } from '../src/engine/MouseSettings';

const still: Look = { dx: 0, dy: 0, wheel: 0 };
const target: RigTarget = { x: 0, z: 0, heading: 0, speed: 0, maxSpeed: 20 };

function rig(sensitivity = 1, invertY = false) {
  const camera = new PerspectiveCamera();
  const settings = { sensitivity, invertY };
  return {
    camera,
    settings,
    rig: new CameraRig(camera, CAMERA_CONFIG, DEFS.character.camera, ORBIT_CONFIG, 20, settings),
  };
}

describe('mouse look', () => {
  it('moving the mouse right turns the camera right, scaled by sensitivity', () => {
    const slow = rig(1);
    const fast = rig(2);
    slow.rig.update(0.016, 'walking', target, { dx: 100, dy: 0, wheel: 0 });
    fast.rig.update(0.016, 'walking', target, { dx: 100, dy: 0, wheel: 0 });
    expect(slow.rig.state.footYaw).toBeLessThan(0);
    expect(fast.rig.state.footYaw).toBeCloseTo(slow.rig.state.footYaw * 2);
  });
  it('the camera really moves: turning right swings it to the left of where it was', () => {
    const a = rig();
    a.rig.update(0.016, 'walking', target, still);
    const before = a.camera.position.x;
    for (let i = 0; i < 60; i++)
      a.rig.update(0.016, 'walking', target, { dx: 20, dy: 0, wheel: 0 });
    expect(Math.abs(a.camera.position.x - before)).toBeGreaterThan(1);
  });
  it('pitch is clamped between -10 and 60 degrees', () => {
    const a = rig();
    a.rig.update(0.016, 'walking', target, { dx: 0, dy: 1e6, wheel: 0 });
    expect(a.rig.state.pitch).toBeCloseTo(60 * DEG_TO_RAD);
    a.rig.update(0.016, 'walking', target, { dx: 0, dy: -1e7, wheel: 0 });
    expect(a.rig.state.pitch).toBeCloseTo(-10 * DEG_TO_RAD);
  });
  it('raising the camera makes it sit higher; invert-Y reverses the mouse', () => {
    const low = rig();
    const high = rig();
    low.rig.update(0.016, 'walking', target, still);
    high.rig.update(0.016, 'walking', target, { dx: 0, dy: 1e6, wheel: 0 });
    for (let i = 0; i < 120; i++) {
      low.rig.update(0.016, 'walking', target, still);
      high.rig.update(0.016, 'walking', target, still);
    }
    expect(high.camera.position.y).toBeGreaterThan(low.camera.position.y + 2);
    const inv = rig(1, true);
    inv.rig.update(0.016, 'walking', target, { dx: 0, dy: 100, wheel: 0 });
    expect(inv.rig.state.pitch).toBeLessThan(0);
  });
  it('wheel zooms within limits', () => {
    const a = rig();
    a.rig.update(0.016, 'walking', target, { dx: 0, dy: 0, wheel: 1e6 });
    expect(a.rig.state.zoom).toBe(ORBIT_CONFIG.zoomMax);
    a.rig.update(0.016, 'walking', target, { dx: 0, dy: 0, wheel: -1e6 });
    expect(a.rig.state.zoom).toBe(ORBIT_CONFIG.zoomMin);
  });
});

describe('camera returns behind a vehicle', () => {
  it('stays put for 1.5 s of stillness, then eases back behind', () => {
    const a = rig();
    a.rig.update(0.016, 'driving', target, { dx: 400, dy: 0, wheel: 0 });
    const turned = a.rig.state.yawOffset;
    expect(Math.abs(turned)).toBeGreaterThan(0.5);
    for (let t = 0; t < 1.4; t += 0.05) a.rig.update(0.05, 'driving', target, still);
    expect(a.rig.state.yawOffset).toBeCloseTo(turned); // still holding
    for (let t = 0; t < 3; t += 0.05) a.rig.update(0.05, 'driving', target, still);
    expect(Math.abs(a.rig.state.yawOffset)).toBeLessThan(0.02);
  });
  it('moving the mouse again restarts the wait', () => {
    const a = rig();
    a.rig.update(0.016, 'driving', target, { dx: 400, dy: 0, wheel: 0 });
    for (let t = 0; t < 1.4; t += 0.05) a.rig.update(0.05, 'driving', target, still);
    a.rig.update(0.016, 'driving', target, { dx: 1, dy: 0, wheel: 0 });
    const held = a.rig.state.yawOffset;
    for (let t = 0; t < 1.4; t += 0.05) a.rig.update(0.05, 'driving', target, still);
    expect(a.rig.state.yawOffset).toBeCloseTo(held);
  });
  it('on foot the view never snaps back', () => {
    const a = rig();
    a.rig.update(0.016, 'walking', target, { dx: 400, dy: 0, wheel: 0 });
    const turned = a.rig.state.footYaw;
    for (let t = 0; t < 10; t += 0.05) a.rig.update(0.05, 'walking', target, still);
    expect(a.rig.state.footYaw).toBeCloseTo(turned);
  });
  it('paused (dt 0) changes nothing', () => {
    const a = rig();
    a.rig.update(0.016, 'driving', target, { dx: 400, dy: 0, wheel: 0 });
    const before = a.rig.state.yawOffset;
    for (let i = 0; i < 200; i++) a.rig.update(0, 'driving', target, still);
    expect(a.rig.state.yawOffset).toBe(before);
  });
});

describe('mouse settings', () => {
  it('start from config; sensitivity is clamped', () => {
    const s = new MouseSettings(MOUSE_CONFIG);
    expect(s.invertY).toBe(MOUSE_CONFIG.invertY);
    s.setSensitivity(99);
    expect(s.sensitivity).toBe(MOUSE_CONFIG.sensitivityMax);
    s.setSensitivity(0);
    expect(s.sensitivity).toBe(MOUSE_CONFIG.sensitivityMin);
  });
});
