import { Box3, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { blendPose, gait, STANDING } from '../src/core/gait';
import type { Look } from '../src/core/humanoidTypes';
import { bakeHumanoid, wears } from '../src/engine/humanoid/bake';
import { HumanoidGeometry } from '../src/engine/humanoid/geometry';
import { makeSegments, NEUTRAL_SHAPE, Skeleton } from '../src/engine/humanoid/skeleton';

const h = DEFS.humanoid;
const d = h.dims;
const g = h.gait;
const look: Look = {
  skin: '#c68642',
  shirt: '#d9534f',
  pants: '#2c3e66',
  hair: '#1c1410',
  accent: '#f2a900',
  hairStyle: 0,
  outfit: 'shirt',
  moustache: false,
  bindi: false,
  bag: false,
};

describe('gait', () => {
  it('standing still is a relaxed pose', () => {
    const p = gait(1.2, 0, g);
    expect(p.hipL).toBe(0);
    expect(p.kneeL).toBe(0);
    expect(p.bob).toBe(0);
    expect(p.elbowL).toBeCloseTo(g.elbowRest);
  });
  it('legs swing opposite, arms swing against the legs', () => {
    const p = gait(Math.PI / 2, 1, g);
    expect(p.hipL).toBeCloseTo(g.hip);
    expect(p.hipR).toBeCloseTo(-g.hip);
    expect(Math.sign(p.shoulderL)).toBe(-Math.sign(p.hipL));
    expect(Math.sign(p.shoulderR)).toBe(-Math.sign(p.hipR));
  });
  it('knees only bend one way, and only on the forward swing', () => {
    for (let phase = 0; phase < Math.PI * 4; phase += 0.1) {
      const p = gait(phase, 1.5, g);
      expect(p.kneeL).toBeGreaterThanOrEqual(0);
      expect(p.kneeR).toBeGreaterThanOrEqual(0);
      expect(p.kneeL * p.kneeR).toBe(0); // never both bent at once
      expect(p.bob).toBeGreaterThanOrEqual(0);
    }
  });
  it('running swings wider than walking, but not absurdly wide', () => {
    const walk = gait(Math.PI / 2, 1.2, g);
    const run = gait(Math.PI / 2, 3.5, g);
    expect(run.hipL).toBeGreaterThan(walk.hipL);
    expect(run.hipL).toBeLessThan(1.2);
    expect(run.kneeL + run.kneeR).toBeLessThan(2);
  });
  it('blends between poses', () => {
    const down = h.poses.down!;
    expect(blendPose(STANDING, down, 0)).toEqual(STANDING);
    expect(blendPose(STANDING, down, 1)).toEqual(down);
    expect(blendPose(STANDING, down, 0.5).hipL).toBeCloseTo(down.hipL / 2);
  });
});

describe('skeleton', () => {
  const skeleton = new Skeleton(d);
  const origin = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);

  it('legs add up: thigh + shin + ankle reach from hip to the ground', () => {
    expect(d.thigh + d.shin + d.ankle).toBeCloseTo(d.hipY);
    const seg = makeSegments();
    skeleton.compute(new Matrix4(), STANDING, NEUTRAL_SHAPE, 0, seg);
    expect(origin(seg.shoeL).y).toBeCloseTo(d.ankle);
    expect(origin(seg.shoeL).x).toBeCloseTo(-d.hipX);
    expect(origin(seg.shoeR).x).toBeCloseTo(d.hipX);
  });
  it('a positive hip swings the foot forward (+z), a bent knee tucks it back', () => {
    const seg = makeSegments();
    skeleton.compute(new Matrix4(), { ...STANDING, hipL: 0.6 }, NEUTRAL_SHAPE, 0, seg);
    expect(origin(seg.shoeL).z).toBeGreaterThan(0.2);
    expect(origin(seg.shoeL).y).toBeGreaterThan(d.ankle); // the foot lifts as the leg swings forward
    skeleton.compute(new Matrix4(), { ...STANDING, kneeL: 1 }, NEUTRAL_SHAPE, 0, seg);
    expect(origin(seg.shoeL).z).toBeLessThan(-0.2);
  });
  it('a positive shoulder swings the hand forward, lean tips the head forward', () => {
    const seg = makeSegments();
    skeleton.compute(new Matrix4(), { ...STANDING, shoulderL: 0.8 }, NEUTRAL_SHAPE, 0, seg);
    const hand = new Vector3(0, -d.forearm, 0).applyMatrix4(seg.forearmL);
    expect(hand.z).toBeGreaterThan(0.3);
    skeleton.compute(new Matrix4(), { ...STANDING, lean: 0.4 }, NEUTRAL_SHAPE, 0, seg);
    const head = new Vector3(0, d.head.y, 0).applyMatrix4(seg.upper);
    expect(head.z).toBeGreaterThan(0.2);
  });
});

describe('humanoid geometry', () => {
  const parts = new HumanoidGeometry(d);
  const skeleton = new Skeleton(d);
  const bounds = (geo: ReturnType<typeof bakeHumanoid>) =>
    new Box3().setFromBufferAttribute(geo.getAttribute('position') as never);

  it('has every body part, including face details, hair and a dress', () => {
    const ids = parts.parts.map((p) => p.id);
    for (const id of [
      'pelvis',
      'torso',
      'head',
      'face',
      'hairShort',
      'hairLong',
      'hairBun',
      'kurta',
      'sareeSkirt',
      'pallu',
      'upperArm',
      'forearm',
      'thigh',
      'shin',
      'shoe',
    ]) {
      expect(ids).toContain(id);
    }
  });
  it('hair, clothes and accessories follow the look', () => {
    const short = parts.part('hairShort');
    const long = parts.part('hairLong');
    expect(wears(short, look)).toBe(true);
    expect(wears(long, look)).toBe(false);
    expect(wears(long, { ...look, hairStyle: 1 })).toBe(true);
    expect(wears(parts.part('hairBun'), { ...look, hairStyle: 2 })).toBe(true);
    expect(wears(parts.part('kurta'), look)).toBe(false);
    expect(wears(parts.part('kurta'), { ...look, outfit: 'kurta' })).toBe(true);
    expect(wears(parts.part('sareeSkirt'), { ...look, outfit: 'saree' })).toBe(true);
    expect(wears(parts.part('pallu'), { ...look, outfit: 'saree' })).toBe(true);
    expect(wears(parts.part('moustache'), { ...look, moustache: true })).toBe(true);
    expect(wears(parts.part('bindi'), { ...look, bindi: true })).toBe(true);
    expect(wears(parts.part('bag'), { ...look, bag: true })).toBe(true);
  });
  it('a standing person is about 1.75 m tall with feet on the ground', () => {
    const geo = bakeHumanoid(parts, skeleton, look, STANDING, new Matrix4());
    const box = bounds(geo);
    expect(box.min.y).toBeGreaterThan(-0.02);
    expect(box.min.y).toBeLessThan(0.02);
    expect(box.max.y).toBeGreaterThan(1.7);
    expect(box.max.y).toBeLessThan(1.85);
    expect(box.max.x - box.min.x).toBeLessThan(0.8);
    geo.dispose();
  });
  it('baked people carry vertex colours: skin, clothes, hair, face and shoes', () => {
    const geo = bakeHumanoid(parts, skeleton, look, STANDING, new Matrix4());
    expect(geo.getAttribute('color')).toBeDefined();
    expect(geo.getAttribute('position').count).toBeGreaterThan(500);
    geo.dispose();
  });
  it('the face points forward (+z): nose and eyes are in front of the head centre', () => {
    const face = parts.part('face').geometry.getAttribute('position');
    let maxZ = -Infinity;
    for (let i = 0; i < face.count; i++) maxZ = Math.max(maxZ, face.getZ(i));
    expect(maxZ).toBeGreaterThan(d.head.rz - 0.02);
    const head = new Box3().setFromBufferAttribute(
      parts.part('head').geometry.getAttribute('position') as never,
    );
    expect(head.max.z).toBeGreaterThan(d.head.rz); // nose sticks out
    expect(head.min.z).toBeGreaterThan(-d.head.rz - 0.01);
  });
  it('a moped rider sits on the seat with feet near the floor and hands near the handlebar', () => {
    const rider = DEFS.vehicles.moped!.rider!;
    const [x = 0, y = 0, z = 0] = rider.offset;
    const geo = bakeHumanoid(
      parts,
      skeleton,
      rider.look,
      h.poses[rider.pose]!,
      new Matrix4().makeTranslation(x, y, z),
    );
    const box = bounds(geo);
    expect(box.min.y).toBeGreaterThan(0.15);
    expect(box.min.y).toBeLessThan(0.45);
    expect(box.max.y).toBeLessThan(2.0);
    expect(box.max.z).toBeGreaterThan(0.35); // hands reach forward to the bars
    geo.dispose();
  });
  it('the auto driver fits under the roof', () => {
    const rider = DEFS.vehicles.auto!.rider!;
    const [x = 0, y = 0, z = 0] = rider.offset;
    const geo = bakeHumanoid(
      parts,
      skeleton,
      rider.look,
      h.poses[rider.pose]!,
      new Matrix4().makeTranslation(x, y, z),
    );
    expect(bounds(geo).max.y).toBeLessThan(1.9);
    geo.dispose();
  });
});
