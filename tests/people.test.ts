import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DEFS } from '../src/app/defs';
import { AnimBlender, targetPose } from '../src/core/anim';
import { gaitAmount, phaseRate, STANDING } from '../src/core/gait';
import type { PersonFrame, PersonSpec } from '../src/core/humanoidTypes';
import { mulberry32 } from '../src/core/rng';
import { ProceduralCharacterFactory } from '../src/engine/people/CharacterFactory';
import { makeSegments, Skeleton } from '../src/engine/humanoid/skeleton';
import { bodyRadius, makePerson, speedFactor } from '../src/systems/people/person';

const people = DEFS.people;
const h = DEFS.humanoid;

function many(n: number, req = {}): PersonSpec[] {
  const rng = mulberry32(11);
  return Array.from({ length: n }, () => makePerson(rng, people, req));
}

describe('makePerson: bodies', () => {
  it('children are 0.6 of adult height with a bigger head', () => {
    for (const c of many(60, { age: 'child' })) {
      expect(c.height).toBeGreaterThanOrEqual(0.57);
      expect(c.height).toBeLessThanOrEqual(0.63);
      expect(c.shape.headScale).toBeGreaterThan(1.3);
    }
  });
  it('adult height varies by +-8%', () => {
    const heights = many(200, { age: 'adult' }).map((p) => p.height);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0.92);
    expect(Math.max(...heights)).toBeLessThanOrEqual(1.08);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
  });
  it('elderly people stoop, bend their knees and take shorter steps; adults stand straight', () => {
    const old = many(20, { age: 'elderly' })[0]!;
    expect(old.posture.stoop).toBeGreaterThan(0.1);
    expect(old.posture.kneeBend).toBeGreaterThan(0.1);
    expect(old.posture.gaitScale).toBeLessThan(1);
    expect(many(1, { age: 'adult' })[0]!.posture).toEqual({ stoop: 0, kneeBend: 0, gaitScale: 1 });
  });
  it('elderly walk slower than adults, children a little slower', () => {
    const [old, adult, kid] = [
      many(1, { age: 'elderly' })[0]!,
      many(1, { age: 'adult' })[0]!,
      many(1, { age: 'child' })[0]!,
    ];
    expect(speedFactor(old, people)).toBeLessThan(speedFactor(kid, people));
    expect(speedFactor(kid, people)).toBeLessThan(speedFactor(adult, people));
  });
  it('heavy builds have a wider torso and hips than lean ones, with the same head', () => {
    const { lean, heavy } = people.builds;
    expect(heavy.torsoW).toBeGreaterThan(lean.torsoW * 1.3);
    expect(heavy.hipW).toBeGreaterThan(lean.hipW * 1.3);
    const builds = new Set(many(200, { age: 'adult' }).map((p) => p.build));
    expect(builds).toEqual(new Set(['lean', 'average', 'heavy']));
  });
  it('bigger bodies take more room; children take less', () => {
    const adult = many(1, { age: 'adult' })[0]!;
    const kid = many(1, { age: 'child' })[0]!;
    const heavy = { ...adult, shape: { ...adult.shape, hipW: 1.3 }, height: 1 };
    expect(bodyRadius(kid, 0.3)).toBeLessThan(bodyRadius({ ...adult, height: 1 }, 0.3));
    expect(bodyRadius(heavy, 0.3)).toBeGreaterThan(bodyRadius({ ...adult, height: 1 }, 0.3));
  });
});

describe('makePerson: clothes and faces', () => {
  const crowd = many(600);
  it('uses Indian clothing: sarees and kurtas for women, kurtas and shirts for men', () => {
    const women = crowd.filter((p) => p.female && p.age !== 'child');
    const men = crowd.filter((p) => !p.female && p.age !== 'child');
    expect(women.some((p) => p.look.outfit === 'saree')).toBe(true);
    expect(women.some((p) => p.look.outfit === 'kurta')).toBe(true);
    expect(men.some((p) => p.look.outfit === 'kurta')).toBe(true);
    expect(men.every((p) => p.look.outfit !== 'saree')).toBe(true);
    expect(crowd.filter((p) => p.age === 'child').every((p) => p.look.outfit !== 'saree')).toBe(
      true,
    );
  });
  it('colours come from the palettes, with a range of skin tones', () => {
    for (const p of crowd) {
      expect(people.skins).toContain(p.look.skin);
      expect(people.shirts).toContain(p.look.shirt);
    }
    expect(new Set(crowd.map((p) => p.look.skin)).size).toBeGreaterThanOrEqual(6);
  });
  it('men have moustaches and women bindis, never the other way round, never children', () => {
    expect(crowd.some((p) => p.look.moustache)).toBe(true);
    expect(crowd.some((p) => p.look.bindi)).toBe(true);
    expect(crowd.filter((p) => p.female).every((p) => !p.look.moustache)).toBe(true);
    expect(crowd.filter((p) => !p.female).every((p) => !p.look.bindi)).toBe(true);
    expect(
      crowd.filter((p) => p.age === 'child').every((p) => !p.look.moustache && !p.look.bindi),
    ).toBe(true);
  });
  it('women have short, long or bun hair; elderly hair is grey', () => {
    const styles = new Set(
      crowd.filter((p) => p.female && p.age === 'adult').map((p) => p.look.hairStyle),
    );
    expect(styles.size).toBe(3);
    for (const p of crowd.filter((q) => q.age === 'elderly')) {
      expect(people.ages.elderly.hairs).toContain(p.look.hair);
    }
  });
  it('is deterministic for a seed', () => {
    expect(many(5)).toEqual(many(5));
  });
});

describe('walking cadence (no foot sliding)', () => {
  const g = h.gait;
  const legLen = h.dims.hipY;
  it('the planted foot moves back at exactly the ground speed, for any speed, size or stride', () => {
    for (const speed of [0.4, 1.0, 1.6, 2.5, 4.5, 5.6]) {
      for (const scale of [0.6, 1, 1.08]) {
        for (const gs of [1, 0.7]) {
          const rate = phaseRate(speed, g, legLen, scale, gs);
          // Average |foot velocity| over a swing = (2/PI) * hipSwing * legLength * rate.
          const footSpeed =
            (2 / Math.PI) * g.hip * gs * gaitAmount(speed / g.refSpeed, g) * legLen * scale * rate;
          expect(footSpeed).toBeCloseTo(speed, 5);
        }
      }
    }
  });
  it('smaller people step faster, and stopping stops the legs', () => {
    expect(phaseRate(1.5, g, legLen, 0.6, 1)).toBeGreaterThan(phaseRate(1.5, g, legLen, 1, 1));
    expect(phaseRate(0, g, legLen, 1, 1)).toBe(0);
  });
});

describe('animation states and crossfades', () => {
  const idle = (b: AnimBlender, dt = 0.016) => b.step(dt, 'idle', 0, 0, 1);

  it('sitting lowers the body; falling tips it over; getting up returns upright', () => {
    expect(targetPose(h, 'sit', 1, 0, 0, 1).sink).toBeLessThan(-0.3);
    expect(targetPose(h, 'fall', 1, 0, 0, 1).pitch).toBeCloseTo(Math.PI / 2);
    expect(targetPose(h, 'fall', 0, 0, 0, 1).pitch).toBe(0);
    expect(targetPose(h, 'getup', 0, 0, 0, 1).pitch).toBeCloseTo(Math.PI / 2);
    expect(targetPose(h, 'getup', 5, 0, 0, 1).pitch).toBe(0);
  });
  it('talk and wave move the arms over time; wave raises the hand above the head', () => {
    const a = targetPose(h, 'talk', 0.3, 0, 0, 1).joints.elbowR;
    const b = targetPose(h, 'talk', 0.9, 0, 0, 1).joints.elbowR;
    expect(a).not.toBeCloseTo(b);
    expect(targetPose(h, 'wave', 0.2, 0, 0, 1).joints.shoulderR).toBeGreaterThan(2);
  });
  it('crossfades over 0.25 s: continuous at the switch, finished after 0.25 s', () => {
    const b = new AnimBlender(h);
    for (let i = 0; i < 10; i++) idle(b);
    const before = b.step(0.001, 'idle', 0, 0, 1).joints.shoulderR;
    const start = b.step(0.001, 'wave', 0, 0, 1).joints.shoulderR;
    expect(Math.abs(start - before)).toBeLessThan(0.05); // no snap
    let out = start;
    for (let t = 0; t < 0.3; t += 0.01) out = b.step(0.01, 'wave', 0, 0, 1).joints.shoulderR;
    expect(out).toBeGreaterThan(2);
    expect(h.anim.blend).toBe(0.25);
  });
  it('a full fall, lie and get-up cycle ends upright', () => {
    const b = new AnimBlender(h);
    let pitch = 0;
    for (let t = 0; t < 1; t += 0.02) pitch = b.step(0.02, 'fall', 0, 0, 1).pitch;
    expect(pitch).toBeGreaterThan(1.4);
    for (let t = 0; t < 1.2; t += 0.02) pitch = b.step(0.02, 'getup', 0, 0, 1).pitch;
    expect(pitch).toBeLessThan(0.05);
  });
});

describe('body shape on the skeleton', () => {
  const skeleton = new Skeleton(h.dims);
  const seg = makeSegments();
  const neutral = { torsoW: 1, torsoD: 1, hipW: 1, legThick: 1, armThick: 1, headScale: 1 };
  const origin = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);

  it('heavy builds widen the torso and hips and spread the legs; the head is not scaled', () => {
    skeleton.compute(new Matrix4(), STANDING, neutral, 0, seg);
    const hipsNeutral = Math.abs(origin(seg.thighL).x);
    skeleton.compute(new Matrix4(), STANDING, { ...neutral, ...people.builds.heavy }, 0, seg);
    expect(seg.torso.elements[0]).toBeCloseTo(people.builds.heavy.torsoW);
    expect(seg.lower.elements[0]).toBeCloseTo(people.builds.heavy.hipW);
    expect(Math.abs(origin(seg.thighL).x)).toBeGreaterThan(hipsNeutral * 1.2);
    expect(seg.head.elements[0]).toBeCloseTo(1);
  });
  it('a child head is enlarged about the neck without moving the neck', () => {
    skeleton.compute(new Matrix4(), STANDING, { ...neutral, headScale: 1.4 }, 0, seg);
    expect(seg.head.elements[0]).toBeCloseTo(1.4);
    const neck = new Vector3(0, h.dims.torso.y + h.dims.torso.h, 0);
    expect(neck.clone().applyMatrix4(seg.head).distanceTo(neck)).toBeLessThan(1e-6);
  });
  it('turning the head leaves the body alone', () => {
    skeleton.compute(new Matrix4(), STANDING, neutral, 0.8, seg);
    const nose = new Vector3(0, h.dims.head.y, h.dims.head.rz).applyMatrix4(seg.head);
    expect(nose.x).toBeGreaterThan(0.05);
    expect(seg.torso.elements[0]).toBeCloseTo(1);
  });
});

describe('CharacterFactory', () => {
  const specs = many(6);
  const frame = (detail: 0 | 1 | 2, state: PersonFrame['state'] = 'walk'): PersonFrame => ({
    x: 1,
    z: 2,
    heading: 0.5,
    state,
    speed: 1.4,
    lookYaw: 0,
    detail,
  });

  it('draws any mix of people through one interface', () => {
    const view = new ProceduralCharacterFactory(h).createPeople(specs);
    expect(view.group.children.length).toBeGreaterThan(8);
    expect(view.group.children.length).toBeLessThan(20);
    const frames = specs.map(() => frame(2));
    for (let i = 0; i < 30; i++) view.update(frames, 0.016);
    view.dispose();
  });
  it('hidden people draw nothing, reduced people update only every few frames', () => {
    const view = new ProceduralCharacterFactory(h).createPeople(specs.slice(0, 2));
    const mesh = view.group.children[0] as unknown as {
      getMatrixAt: (i: number, m: Matrix4) => void;
    };
    const m = new Matrix4();
    view.update([frame(2), frame(0)], 0.016);
    mesh.getMatrixAt(1, m);
    expect(m.elements[0]).toBe(0); // second person squashed to nothing
    view.update([frame(2), frame(2)], 0.016);
    mesh.getMatrixAt(1, m);
    expect(m.elements[0]).not.toBe(0);
    view.dispose();
  });
});
