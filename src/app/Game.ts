import { DEG_TO_RAD } from '../core/math';
import type { FootCommand } from '../core/characterTypes';
import { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/missionTypes';
import { mulberry32 } from '../core/rng';
import type { Aabb, TownLayout } from '../core/townTypes';
import type { Obstacle } from '../core/trafficTypes';
import type { DriveInput } from '../core/vehicleTypes';
import { IndexedDbMoneyStore } from '../engine/IndexedDbStore';
import { SAVE_CONFIG } from '../data/config';
import { CowSystem } from '../systems/CowSystem';
import { Fleet } from '../systems/Fleet';
import { FootSystem } from '../systems/FootSystem';
import { MissionSystem } from '../systems/MissionSystem';
import { PlayerSystem } from '../systems/PlayerSystem';
import { PedestrianSystem, type Hitter, type PedContext } from '../systems/PedestrianSystem';
import type { Threat } from '../systems/ped/threats';
import { blockCenters, generateTown } from '../systems/town/layout';
import { buildLanes } from '../systems/traffic/lanes';
import { fillAabbs } from '../systems/traffic/obstacles';
import { TrafficSystem } from '../systems/TrafficSystem';
import { WalletSystem } from '../systems/WalletSystem';
import { DEFS, START_VEHICLE } from './defs';

export interface PlayerInput {
  drive: DriveInput;
  run: boolean;
  enter: boolean;
  horn: boolean;
  /** Direction the camera looks, for camera-relative walking. */
  camYaw: number;
}

/** All simulation: no rendering, no DOM. Step it with fixed time steps. */
export class Game {
  readonly bus = new EventBus<GameEvents>();
  readonly town: TownLayout = generateTown(DEFS.town);
  readonly fleet: Fleet;
  readonly foot = new FootSystem(DEFS.character);
  readonly player: PlayerSystem;
  readonly cows: CowSystem;
  readonly peds: PedestrianSystem;
  readonly traffic: TrafficSystem;
  readonly missions: MissionSystem;
  readonly wallet: WalletSystem;
  private readonly movers: Obstacle[];
  private readonly moverBoxes: Aabb[] = [];
  private readonly threats: Threat[] = [];
  private readonly offs: (() => void)[];

  constructor() {
    const rng = mulberry32(DEFS.traffic.seed);
    this.fleet = new Fleet(DEFS.fleet, DEFS.vehicles, this.town.start);
    this.cows = new CowSystem(DEFS.traffic.cows, this.bus, this.town.colliders, rng);
    this.peds = new PedestrianSystem(
      DEFS.ped,
      blockCenters(DEFS.town.roads.lines),
      this.bus,
      this.town.colliders,
      rng,
      DEFS.ped,
    );
    const lanes = buildLanes(
      DEFS.town.roads,
      DEFS.traffic.laneOffset,
      DEFS.traffic.highwayLaneOffset,
    );
    this.traffic = new TrafficSystem(
      DEFS.traffic,
      lanes,
      this.bus,
      [...this.cows.cows, ...this.fleet.obstacles, ...this.peds.peds],
      [this.town.start],
      rng,
    );
    this.player = new PlayerSystem(
      this.fleet,
      this.foot,
      DEFS.character,
      this.bus,
      this.town.colliders,
      START_VEHICLE,
    );
    this.missions = new MissionSystem(DEFS.mission, this.bus);
    this.wallet = new WalletSystem(this.bus, new IndexedDbMoneyStore(SAVE_CONFIG));
    this.movers = [...this.traffic.vehicles, ...this.cows.cows];
    this.offs = [
      this.bus.on('weather:rain', ({ raining }) => {
        this.fleet.setRain(raining);
        this.missions.rain = raining;
      }),
    ];
    void this.wallet.load();
  }

  step(dt: number, input: PlayerInput): void {
    const { player, fleet } = this;
    if (input.horn) {
      const { x, z } = player.sample();
      this.bus.emit('horn:honked', { x, z, source: 'player' });
    }
    if (input.enter) player.toggle();

    const me = player.sample();
    this.cows.update(dt, me);
    this.traffic.update(dt, me);
    fillAabbs(this.movers, this.moverBoxes);

    let hit = 0;
    if (player.mode === 'driving') {
      hit = fleet.update(dt, player.active, input.drive, this.town.colliders, this.moverBoxes);
    } else {
      fleet.update(dt, -1, input.drive, this.town.colliders, this.moverBoxes);
      this.foot.update(dt, footCommand(input), input.camYaw, [
        this.town.colliders,
        this.moverBoxes,
        fleet.boxes,
      ]);
    }
    this.peds.update(dt, this.pedContext());
    if (hit >= DEFS.audio.crash.minImpact) this.bus.emit('vehicle:crashed', { impact: hit });

    const inAuto = player.activeItem()?.def.carriesCrates ?? false;
    this.missions.update(dt, player.sample(), inAuto ? hit : 0, inAuto);
  }

  /** "Back to market": drop the job and put the player back in the auto at the market. */
  backToMarket(): void {
    const r = DEFS.mission.respawn;
    const auto = this.fleet.items[this.fleet.indexOf(START_VEHICLE)];
    auto?.system.teleport({ x: r.x, z: r.z, h: r.headingDeg * DEG_TO_RAD });
    this.player.reset(START_VEHICLE);
    this.missions.abort();
  }

  /** What pedestrians react to this step. */
  private pedContext(): PedContext {
    const { player } = this;
    const item = player.activeItem();
    let hitter: Hitter | null = null;
    this.threats.length = 0;
    for (const v of this.traffic.vehicles) {
      this.threats.push({
        x: v.x,
        z: v.z,
        vx: Math.sin(v.h) * v.speed,
        vz: Math.cos(v.h) * v.speed,
        speed: v.speed,
      });
    }
    if (item) {
      const p = item.system.current();
      const c = item.def.collision;
      hitter = { x: p.x, z: p.z, h: p.h, speed: p.speed, radius: c.radius, offsets: c.offsets };
      this.threats.push({
        x: p.x,
        z: p.z,
        vx: Math.sin(p.h) * p.speed,
        vz: Math.cos(p.h) * p.speed,
        speed: p.speed,
      });
    }
    const foot =
      player.mode === 'walking'
        ? { x: this.foot.x, z: this.foot.z, radius: DEFS.character.radius }
        : null;
    return { hitter, threats: this.threats, foot };
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    [
      this.player,
      this.foot,
      this.traffic,
      this.cows,
      this.missions,
      this.wallet,
      this.fleet,
    ].forEach((s) => s.dispose());
    this.bus.dispose();
  }
}

/** On foot, W/S move, A/D strafe (steer +1 = left), and Space jumps. */
function footCommand(input: PlayerInput): FootCommand {
  const d = input.drive;
  return {
    fwd: (d.thr ? 1 : 0) - (d.brk ? 1 : 0),
    right: -d.steer,
    run: input.run,
    jump: d.hb,
  };
}
