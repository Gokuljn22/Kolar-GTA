import {
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
  PCFSoftShadowMap,
} from 'three';
import { Atmosphere } from './app/Atmosphere';
import { AudioDirector } from './app/AudioDirector';
import type { AudioDef } from './core/audioTypes';
import { DEG_TO_RAD } from './core/math';
import type { EnvironmentDef } from './core/environmentTypes';
import { EventBus } from './core/EventBus';
import { GameLoop } from './core/GameLoop';
import type { GameEvents, MissionDef } from './core/missionTypes';
import { mulberry32 } from './core/rng';
import type { Aabb, TownDef } from './core/townTypes';
import type { TrafficDef } from './core/trafficTypes';
import type { VehicleDef } from './core/vehicleTypes';
import audioJson from './data/audio.json';
import controls from './data/controls.json';
import envJson from './data/environment.json';
import tomato from './data/missions/tomato.json';
import townJson from './data/town.json';
import trafficJson from './data/traffic.json';
import autoDef from './data/vehicles/auto.json';
import { CAMERA_CONFIG, GROUND_CONFIG, HUD_CONFIG, LOOP_CONFIG, SAVE_CONFIG } from './data/config';
import { ChaseCamera } from './engine/ChaseCamera';
import { CrateView } from './engine/CrateView';
import { GuideArrow } from './engine/GuideArrow';
import { Headlight } from './engine/Headlight';
import { IndexedDbMoneyStore } from './engine/IndexedDbStore';
import { InputManager, type ControlMap } from './engine/input';
import { ModelPool } from './engine/ModelPool';
import { RingView } from './engine/RingView';
import { LampView } from './engine/town/LampView';
import { TownRenderer } from './engine/town/TownRenderer';
import { TreeSway } from './engine/town/TreeSway';
import { VehicleModel } from './engine/VehicleModel';
import { CowSystem } from './systems/CowSystem';
import { MissionSystem } from './systems/MissionSystem';
import { generateTown } from './systems/town/layout';
import { buildLanes } from './systems/traffic/lanes';
import { fillAabbs } from './systems/traffic/obstacles';
import { TrafficSystem } from './systems/TrafficSystem';
import { VehicleSystem } from './systems/VehicleSystem';
import { WalletSystem } from './systems/WalletSystem';
import { Hud } from './ui/Hud';
import { buildHudModel } from './ui/hudModel';
import { PauseMenu } from './ui/PauseMenu';

const auto: VehicleDef = autoDef;
const mission: MissionDef = tomato;
const trafficDef = trafficJson as TrafficDef;
const townDef = townJson as TownDef;
const envDef = envJson as EnvironmentDef;
const audioDef = audioJson as AudioDef;
const town = generateTown(townDef);

const scene = new Scene();
const camera = new PerspectiveCamera(
  CAMERA_CONFIG.baseFov,
  window.innerWidth / window.innerHeight,
  CAMERA_CONFIG.near,
  CAMERA_CONFIG.far,
);
const renderer = new WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const ground = new Mesh(
  new PlaneGeometry(GROUND_CONFIG.size, GROUND_CONFIG.size),
  new MeshStandardMaterial({ color: GROUND_CONFIG.color }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;

const autoModel = new VehicleModel(auto.model);
const townView = new TownRenderer(town, townDef);
const lamps = new LampView(town.lamps, townDef.streetlights);
const trees = new TreeSway(town.trees, townDef.outskirts, envDef.wind);
const headlight = new Headlight(autoModel.group, envDef.headlight);
const ring = new RingView(mission.ring);
const arrow = new GuideArrow(mission.arrow);
const crates = new CrateView(autoModel.group, mission);

const bus = new EventBus<GameEvents>();
const rng = mulberry32(trafficDef.seed);
const cows = new CowSystem(trafficDef.cows, bus, town.colliders, rng);
const lanes = buildLanes(townDef.roads, trafficDef.laneOffset, trafficDef.highwayLaneOffset);
const traffic = new TrafficSystem(trafficDef, lanes, bus, cows.cows, [town.start], rng);
const kinds = new Map(trafficDef.kinds.map((k) => [k.id, k.model]));
const trafficPool = new ModelPool(traffic.vehicles, (v) => kinds.get(v.kindId) ?? auto.model);
const cowPool = new ModelPool(cows.cows, () => trafficDef.cows.model);
const movers = [...traffic.vehicles, ...cows.cows];
const moverBoxes: Aabb[] = [];

const atmosphere = new Atmosphere(scene, envDef, bus, [townView, lamps, headlight], trees, rng);
scene.add(
  ground,
  townView.group,
  lamps.group,
  trees.group,
  autoModel.group,
  trafficPool.group,
  cowPool.group,
  crates.world,
  ring.group,
  arrow.group,
  atmosphere.sky.group,
  atmosphere.rain.group,
);

const input = new InputManager(controls as ControlMap);
const vehicle = new VehicleSystem(auto.handling, auto.collision, town.start);
const chase = new ChaseCamera(camera, CAMERA_CONFIG, auto.handling.maxSpeed);
const wallet = new WalletSystem(bus, new IndexedDbMoneyStore(SAVE_CONFIG));
const missions = new MissionSystem(mission, bus);
const hud = new Hud(bus, HUD_CONFIG);
const audio = new AudioDirector(bus, audioDef, trafficDef.horn, auto.handling.maxSpeed, () =>
  vehicle.current(),
);
void wallet.load();

let paused = false;
const setPaused = (p: boolean): void => {
  paused = p;
  if (p) pauseMenu.show();
  else pauseMenu.hide();
  audio.setPaused(p);
};
const backToMarket = (): void => {
  const r = mission.respawn;
  vehicle.teleport({ x: r.x, z: r.z, h: r.headingDeg * DEG_TO_RAD });
  chase.snap();
  missions.abort();
  setPaused(false);
};
const pauseMenu = new PauseMenu({ onResume: () => setPaused(false), onMarket: backToMarket });

const offs = [
  bus.on('mission:loaded', ({ crates: n }) => crates.setCount(n)),
  bus.on('mission:crateLost', ({ remaining }) => {
    crates.launch(remaining);
    crates.setCount(remaining);
  }),
  bus.on('mission:delivered', () => crates.setCount(0)),
  bus.on('mission:failed', () => crates.setCount(0)),
  bus.on('mission:aborted', () => crates.setCount(0)),
  bus.on('weather:rain', ({ raining }) => {
    vehicle.rain = raining;
    missions.rain = raining;
  }),
];

let frameDt = 0;
let elapsed = 0;
let shownTarget = '';
const loop = new GameLoop(
  LOOP_CONFIG,
  (step) => {
    if (input.consumePress('horn')) {
      const { x, z } = vehicle.current();
      bus.emit('horn:honked', { x, z, source: 'player' });
    }
    const car = vehicle.current();
    cows.update(step, car);
    traffic.update(step, car);
    fillAabbs(movers, moverBoxes);
    const hit = Math.max(
      vehicle.update(step, input.read(), town.colliders),
      vehicle.collide(moverBoxes),
    );
    if (hit >= audioDef.crash.minImpact) bus.emit('vehicle:crashed', { impact: hit });
    missions.update(step, vehicle.current(), hit);
  },
  (alpha) => {
    const p = vehicle.pose(alpha);
    elapsed += frameDt;
    autoModel.group.position.set(p.x, 0, p.z);
    autoModel.group.rotation.y = p.h;
    chase.update(frameDt, p.x, p.z, p.h, p.speed);
    atmosphere.update(frameDt, camera, p.x, p.z);
    audio.update(p.speed);

    const snap = missions.snapshot();
    if (snap.target.id !== shownTarget) {
      shownTarget = snap.target.id;
      ring.show(snap.target);
    }
    ring.update(elapsed);
    arrow.update(p.x, p.z, snap.target.x, snap.target.z, elapsed);
    crates.update(frameDt);
    trafficPool.update();
    cowPool.update();
    const env = { hour: atmosphere.clock.hour, rain: atmosphere.weather.raining };
    hud.render(buildHudModel(snap, p, wallet.money, mission, env));
    renderer.render(scene, camera);
  },
);

const onResize = (): void => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', onResize);

let last = performance.now();
renderer.setAnimationLoop((now: number) => {
  const real = (now - last) / 1000;
  last = now;
  if (input.consumePress('pause')) setPaused(!paused);
  if (input.consumePress('rain') && !paused) atmosphere.weather.toggle();
  if (paused) input.consumePress('horn');
  frameDt = paused ? 0 : real;
  loop.frame(frameDt);
});

import.meta.hot?.dispose(() => {
  renderer.setAnimationLoop(null);
  window.removeEventListener('resize', onResize);
  offs.forEach((off) => off());
  [
    input,
    vehicle,
    chase,
    missions,
    wallet,
    hud,
    pauseMenu,
    audio,
    atmosphere,
    traffic,
    cows,
  ].forEach((s) => s.dispose());
  [trafficPool, cowPool, crates, arrow, ring, headlight, trees, lamps, townView, autoModel].forEach(
    (s) => s.dispose(),
  );
  bus.dispose();
  loop.dispose();
  renderer.dispose();
});
