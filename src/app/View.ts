import { ORBIT_CONFIG, CAMERA_CONFIG } from '../data/config';
import { mulberry32 } from '../core/rng';
import { CameraRig, type Look, type LookSettings } from '../engine/CameraRig';
import { CloudView } from '../engine/CloudView';
import { CrateView } from '../engine/CrateView';
import { GuideArrow } from '../engine/GuideArrow';
import { Headlight } from '../engine/Headlight';
import { ModelPool } from '../engine/ModelPool';
import { ProceduralCharacterFactory, type PeopleRenderer } from '../engine/people/CharacterFactory';
import { HeroAnimator, headTurn, heroSpec } from '../systems/people/hero';
import { PoliceView } from '../engine/PoliceView';
import { SignalView } from '../engine/SignalView';
import { RingView } from '../engine/RingView';
import { LakeView } from '../engine/town/LakeView';
import { LampView } from '../engine/town/LampView';
import { TownRenderer } from '../engine/town/TownRenderer';
import { TreeSway } from '../engine/town/TreeSway';
import { VehicleView } from '../engine/VehicleView';
import { Atmosphere } from './Atmosphere';
import { AudioDirector } from './AudioDirector';
import { DEFS, START_VEHICLE } from './defs';
import type { Game } from './Game';
import type { Stage } from './Stage';

/** Everything drawn or heard: builds meshes from the simulation and keeps them in sync. */
export class View {
  readonly atmosphere: Atmosphere;
  private readonly audio: AudioDirector;
  private readonly rig: CameraRig;
  private readonly vehicles: VehicleView[];
  private readonly hero: PeopleRenderer;
  private readonly heroAnim = new HeroAnimator(DEFS.character.anim, DEFS.humanoid.anim);
  private readonly townView: TownRenderer;
  private readonly lamps: LampView;
  private readonly lake: LakeView;
  private readonly clouds: CloudView;
  private readonly trees: TreeSway;
  private readonly headlight: Headlight;
  private readonly trafficPool: ModelPool<Game['traffic']['vehicles'][number]>;
  private readonly cowPool: ModelPool<Game['cows']['cows'][number]>;
  private readonly pedView: PeopleRenderer;
  private readonly policeView: PoliceView;
  private readonly signalView: SignalView;
  private readonly crates: CrateView;
  private readonly ring: RingView;
  private readonly arrow: GuideArrow;
  private readonly offs: (() => void)[];
  private elapsed = 0;
  private shownTarget = '';
  private lastActive = -1;

  constructor(
    private readonly stage: Stage,
    private readonly game: Game,
    settings: LookSettings,
  ) {
    const rng = mulberry32(DEFS.traffic.seed);
    const mission = DEFS.mission;
    const startIndex = Math.max(0, game.fleet.indexOf(START_VEHICLE));

    this.vehicles = game.fleet.items.map((it) => new VehicleView(it.def, DEFS.humanoid));
    const startView = this.vehicles[startIndex] as VehicleView;
    this.townView = new TownRenderer(game.town, DEFS.town);
    this.lamps = new LampView(game.town.lamps, DEFS.town.streetlights);
    this.lake = new LakeView(DEFS.town.lake);
    this.clouds = new CloudView(DEFS.env.clouds, rng);
    this.trees = new TreeSway(game.town.trees, DEFS.town.outskirts, DEFS.env.wind);
    this.headlight = new Headlight(startView.group, DEFS.env.headlight);
    this.pedView = new ProceduralCharacterFactory(DEFS.humanoid).createPeople(
      game.peds.peds.map((p) => p.spec),
    );
    this.hero = new ProceduralCharacterFactory(DEFS.humanoid).createPeople([
      heroSpec(DEFS.character.look, DEFS.people),
    ]);
    this.policeView = new PoliceView(game.police.cars, DEFS.policeCar, DEFS.police.flash);
    this.signalView = new SignalView(game.town.signalPoles, DEFS.signals);
    this.crates = new CrateView(startView.group, mission);
    this.ring = new RingView(mission.ring);
    this.arrow = new GuideArrow(mission.arrow);
    const kinds = new Map(DEFS.traffic.kinds.map((k) => [k.id, k.model]));
    this.trafficPool = new ModelPool(
      game.traffic.vehicles,
      (v) => kinds.get(v.kindId) ?? DEFS.traffic.cows.model,
    );
    this.cowPool = new ModelPool(game.cows.cows, () => DEFS.traffic.cows.model);

    this.atmosphere = new Atmosphere(
      stage.scene,
      DEFS.env,
      game.bus,
      [this.townView, this.lamps, this.headlight],
      this.trees,
      this.clouds,
      game.clock,
      rng,
    );
    const startMax =
      (game.fleet.items[startIndex] ?? game.fleet.items[0])?.def.handling.maxSpeed ?? 1;
    this.rig = new CameraRig(
      stage.camera,
      CAMERA_CONFIG,
      DEFS.character.camera,
      ORBIT_CONFIG,
      startMax,
      settings,
    );
    this.audio = new AudioDirector(
      game.bus,
      DEFS.audio,
      DEFS.traffic.horn,
      () => game.player.sample(),
      DEFS.police.siren,
      () => {
        const me = game.player.sample();
        return game.police.nearestChaser(me.x, me.z);
      },
    );

    stage.scene.add(
      this.townView.group,
      this.lamps.group,
      this.lake.group,
      this.clouds.group,
      this.trees.group,
      ...this.vehicles.map((v) => v.group),
      this.hero.group,
      this.trafficPool.group,
      this.cowPool.group,
      this.pedView.group,
      this.policeView.group,
      this.signalView.group,
      this.crates.world,
      this.ring.group,
      this.arrow.group,
      this.atmosphere.sky.group,
      this.atmosphere.rain.group,
    );

    this.offs = [
      game.bus.on('mission:loaded', ({ crates }) => this.crates.setCount(crates)),
      game.bus.on('mission:crateLost', ({ remaining }) => {
        this.crates.launch(remaining);
        this.crates.setCount(remaining);
      }),
      game.bus.on('mission:delivered', () => this.crates.setCount(0)),
      game.bus.on('mission:failed', () => this.crates.setCount(0)),
      game.bus.on('player:mode', ({ mode }) => {
        if (mode === 'walking') this.heroAnim.trigger('exit');
      }),
      game.bus.on('mission:aborted', () => {
        this.crates.setCount(0);
        this.rig.snap();
      }),
    ];
  }

  /** Direction the camera looks; the simulation uses it for camera-relative walking. */
  /** Draw calls and triangles of the last frame, for the F3 overlay. */
  get renderStats(): { calls: number; triangles: number } {
    const info = this.stage.renderer.info.render;
    return { calls: info.calls, triangles: info.triangles };
  }

  get cameraYaw(): number {
    return this.rig.yaw;
  }

  setPaused(paused: boolean): void {
    this.audio.setPaused(paused);
  }

  /** `dt` is 0 while paused so animations freeze. */
  render(alpha: number, dt: number, look: Look): void {
    const { game } = this;
    const { player, fleet } = game;
    this.elapsed += dt;

    fleet.items.forEach((it, i) => {
      const occupied = player.mode === 'driving' && player.active === i;
      this.vehicles[i]?.update(it.system.pose(alpha), occupied, dt);
    });
    this.hero.group.visible = player.mode === 'walking';
    if (player.mode === 'walking') {
      const foot = game.foot.pose();
      const c = DEFS.character.anim;
      this.hero.update(
        [
          {
            x: foot.x,
            z: foot.z,
            heading: foot.h,
            state: this.heroAnim.step(dt, foot.grounded, foot.speed),
            speed: foot.speed,
            lookYaw: headTurn(foot.h, this.rig.yaw, c.headTurnMax, c.headTurnShare),
            detail: 2,
            lift: foot.y,
          },
        ],
        dt,
      );
    }

    const item = fleet.items[player.active];
    const pose = item?.system.pose(alpha);
    const walking = player.mode === 'walking';
    const target = walking
      ? {
          x: game.foot.x,
          z: game.foot.z,
          heading: pose?.h ?? 0,
          speed: game.foot.speed,
          maxSpeed: DEFS.character.runSpeed,
        }
      : {
          x: pose?.x ?? 0,
          z: pose?.z ?? 0,
          heading: pose?.h ?? 0,
          speed: pose?.speed ?? 0,
          maxSpeed: item?.def.handling.maxSpeed ?? 1,
        };
    this.rig.update(dt, player.mode, target, look);
    this.atmosphere.update(dt, this.stage.camera, target.x, target.z);
    this.audio.update(target.speed, target.maxSpeed, !walking);

    if (player.active !== this.lastActive) {
      this.lastActive = player.active;
      const v = this.vehicles[player.active];
      if (v) this.headlight.attach(v.group);
    }

    const snap = game.missions.snapshot();
    if (snap.target.id !== this.shownTarget) {
      this.shownTarget = snap.target.id;
      this.ring.show(snap.target);
    }
    this.ring.update(this.elapsed);
    this.lake.update(this.elapsed);
    this.arrow.update(target.x, target.z, snap.target.x, snap.target.z, this.elapsed);
    this.crates.update(dt);
    this.trafficPool.update();
    this.cowPool.update();
    this.pedView.update(game.peds.frames(), dt);
    this.policeView.update(alpha);
    this.signalView.update((j, axis) => game.signals.light(j, axis));
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    this.vehicles.forEach((v) => v.dispose());
    [
      this.audio,
      this.rig,
      this.hero,
      this.atmosphere,
      this.trafficPool,
      this.cowPool,
      this.pedView,
      this.policeView,
      this.signalView,
      this.crates,
      this.arrow,
      this.ring,
      this.headlight,
      this.trees,
      this.lamps,
      this.lake,
      this.clouds,
      this.townView,
    ].forEach((s) => s.dispose());
  }
}
