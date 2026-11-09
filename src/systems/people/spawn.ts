import type { PeopleDef } from '../../core/peopleDefTypes';
import type { RoleName, RolesDef } from '../../core/rolesTypes';
import { standIntent, type Agent } from './agent';
import { bodyRadius, makePerson, speedFactor } from './person';
import { buildTree } from './trees';

/** Inactive people are parked here, far off the map, so nothing collides with them. */
export const OFF_MAP = 1e7;

export function blankBlackboard(): Agent['bb'] {
  return {
    poi: null,
    cricketSlot: -1,
    partner: null,
    chaser: false,
    chaiGroup: 0,
    chaiSlot: 0,
    pause: 0,
    attention: 0,
    dwell: 0,
  };
}

/**
 * Make everyone: for each role the configured number of people with an age, build, clothes,
 * walking speed, home and work block, and a behaviour tree. Then form kid games, chai groups
 * and walking pairs.
 */
export function createAgents(
  roles: RolesDef,
  people: PeopleDef,
  rng: () => number,
  houseBlocks: readonly number[],
): Agent[] {
  const all: Agent[] = [];
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)] as T;
  const between = (r: readonly number[]): number =>
    (r[0] ?? 0) + rng() * ((r[1] ?? 0) - (r[0] ?? 0));

  for (const name of Object.keys(roles.counts) as RoleName[]) {
    const role = roles.roles[name];
    const members: Agent[] = [];
    for (let i = 0; i < roles.counts[name]; i++) {
      const spec = makePerson(rng, people, { age: pick(role.ages) });
      spec.look.bag = role.bag;
      const radius = bodyRadius(spec, people.radius);
      const home = pick(houseBlocks);
      const agent: Agent = {
        kind: 'pedestrian',
        id: all.length,
        role: name,
        spec,
        radius,
        baseSpeed: between(role.speed) * speedFactor(spec, people),
        x: OFF_MAP,
        z: OFF_MAP,
        vx: 0,
        vz: 0,
        h: rng() * Math.PI * 2,
        halfX: radius,
        halfZ: radius,
        speed: 0,
        anim: 'idle',
        lookYaw: 0,
        active: false,
        activity: 'away',
        homeBlock: home,
        workBlock: pick(houseBlocks.filter((b) => b !== home)),
        startDelay: rng() * roles.startSpread,
        state: 'normal',
        timer: 0,
        dirX: 0,
        dirZ: 0,
        gatherX: 0,
        gatherZ: 0,
        focusX: 0,
        focusZ: 0,
        commuteTo: 'office',
        slideX: 0,
        slideZ: 0,
        intent: standIntent('idle'),
        leader: null,
        side: 1,
        lod: 2,
        treeAcc: rng() * roles.behavior.treeEvery,
        bb: blankBlackboard(),
        tree: buildTree(roles.behavior),
      };
      all.push(agent);
      members.push(agent);
    }
    formGroups(name, members, role.pairs);
  }
  return all;
}

/** Kids: four play cricket, the rest chase each other. Chai drinkers share stalls. Pairs walk together. */
function formGroups(name: RoleName, members: Agent[], pairs: number): void {
  if (name === 'kid') {
    members.forEach((k, i) => {
      if (i < 4) k.bb.cricketSlot = i;
    });
    const rest = members.slice(4);
    if (rest.length >= 2) {
      const [a, b] = rest as [Agent, Agent];
      a.bb.partner = b;
      b.bb.partner = a;
      a.bb.chaser = true;
    }
    return;
  }
  if (name === 'chai' || name === 'chaiLate') {
    members.forEach((m, i) => {
      const second = name === 'chai' && i >= 3;
      m.bb.chaiGroup = name === 'chai' ? (second ? 1 : 0) : 2;
      m.bb.chaiSlot = second ? i - 3 : i;
    });
    return;
  }
  for (let p = 0; p < pairs; p++) {
    const leader = members[p * 2];
    const follower = members[p * 2 + 1];
    if (!leader || !follower) break;
    follower.leader = leader;
    follower.side = p % 2 === 0 ? 1 : -1;
    // A pair shares a home, workplace and timetable, and walks at one pace.
    Object.assign(follower, {
      baseSpeed: leader.baseSpeed,
      homeBlock: leader.homeBlock,
      workBlock: leader.workBlock,
      startDelay: leader.startDelay,
    });
  }
}
