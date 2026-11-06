import {
  AmbientLight,
  Color,
  DirectionalLight,
  GridHelper,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { EventBus } from './core/EventBus';
import { GameLoop } from './core/GameLoop';
import type { GameEvents, MissionDef } from './core/missionTypes';
import { mulberry32 } from './core/rng';
import type { Aabb, TownDef } from './core/townTypes';
import type { TrafficDef } from './core/trafficTypes';
import type { VehicleDef } from './core/vehicleTypes';
import controls from './data/controls.json';
import tomato from './data/missions/tomato.json';
import townJson from './data/town.json';
import trafficJson from './data/traffic.json';
import autoDef from './data/vehicles/auto.json';
import {
  CAMERA_CONFIG,
  GROUND_CONFIG,
  HUD_CONFIG,
  LOOP_CONFIG,
  SAVE_CONFIG,
  SCENE_CONFIG,
} from './data/config';
import { ChaseCamera } from './engine/ChaseCamera';
import { CrateView } from './engine/CrateView';
import { GuideArrow } from './engine/GuideArrow';
import { IndexedDbMoneyStore } from './engine/IndexedDbStore';
import { HornSound } from './engine/HornSound';
import { InputManager, type ControlMap } from './engine/input';
import { ModelPool } from './engine/ModelPool';
import { RingView } from './engine/RingView';
import { TownRenderer } from './engine/town/TownRenderer';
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

const auto: VehicleDef = autoDef;
const mission: MissionDef = tomato;
const trafficDef = trafficJson as TrafficDef;
const townDef = townJson as TownDef;
const town = generateTown(townDef);

const scene = new Scene();
scene.background = new Color(SCENE_CONFIG.background);

const camera = new PerspectiveCamera(
  CAMERA_CONFIG.baseFov,
  window.innerWidth / window.innerHeight,
  CAMERA_CONFIG.near,
  CAMERA_CONFIG.far,
);

const renderer = new WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const ground = new Mesh(
  new PlaneGeometry(GROUND_CONFIG.size, GROUND_CONFIG.size),
  new MeshStandardMaterial({ color: GROUND_CONFIG.color }),
);
ground.rotation.x = -Math.PI / 2;
const grid = new GridHelper(
  GROUND_CONFIG.size,
  GROUND_CONFIG.gridDivisions,
  GROUND_CONFIG.gridColor,
  GROUND_CONFIG.gridColor,
);
grid.position.y = GROUND_CONFIG.gridLift;

const autoModel = new VehicleModel(auto.model);
const townView = new TownRenderer(town);
const ring = new RingView(mission.ring);
const arrow = new GuideArrow(mission.arrow);
const crates = new CrateView(autoModel.group, mission);

const bus = new EventBus<GameEvents>();
const rng = mulberry32(trafficDef.seed);
const cows = new CowSystem(trafficDef.cows, bus, town.colliders, rng);
const traffic = new TrafficSystem(
  trafficDef,
  buildLanes(townDef.roads, trafficDef.laneOffset, trafficDef.highwayLaneOffset),
  bus,
  cows.cows,
  [town.start],
  rng,
);
const kinds = new Map(trafficDef.kinds.map((k) => [k.id, k.model]));
const trafficPool = new ModelPool(traffic.vehicles, (v) => kinds.get(v.kindId) ?? auto.model);
const cowPool = new ModelPool(cows.cows, () => trafficDef.cows.model);
const movers = [...traffic.vehicles, ...cows.cows];
const moverBoxes: Aabb[] = [];
const horn = new HornSound(trafficDef.horn);

const sun = new DirectionalLight(SCENE_CONFIG.lightColor, SCENE_CONFIG.lightIntensity);
sun.position.set(...SCENE_CONFIG.lightPosition);
scene.add(
  ground,
  grid,
  townView.group,
  autoModel.group,
  trafficPool.group,
  cowPool.group,
  crates.world,
  ring.group,
  arrow.group,
  sun,
  new AmbientLight(SCENE_CONFIG.lightColor, SCENE_CONFIG.ambientIntensity),
);

const wallet = new WalletSystem(bus, new IndexedDbMoneyStore(SAVE_CONFIG));
const missions = new MissionSystem(mission, bus);
const hud = new Hud(bus, HUD_CONFIG);
const offs = [
  bus.on('mission:loaded', ({ crates: n }) => crates.setCount(n)),
  bus.on('mission:crateLost', ({ remaining }) => {
    crates.launch(remaining);
    crates.setCount(remaining);
  }),
  bus.on('mission:delivered', () => crates.setCount(0)),
  bus.on('mission:failed', () => crates.setCount(0)),
  bus.on('horn:honked', (e) => {
    if (e.source === 'player') return horn.play(1, 1);
    const car = vehicle.current();
    const distance = Math.hypot(e.x - car.x, e.z - car.z);
    horn.play(trafficDef.horn.trafficPitch, 1 / (1 + distance / trafficDef.horn.refDistance));
  }),
];
void wallet.load();

const input = new InputManager(controls as ControlMap);
const vehicle = new VehicleSystem(auto.handling, auto.collision, town.start);
const chase = new ChaseCamera(camera, CAMERA_CONFIG, auto.handling.maxSpeed);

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
    missions.update(step, vehicle.current(), hit);
  },
  (alpha) => {
    const p = vehicle.pose(alpha);
    elapsed += frameDt;
    autoModel.group.position.set(p.x, 0, p.z);
    autoModel.group.rotation.y = p.h;
    chase.update(frameDt, p.x, p.z, p.h, p.speed);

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
    hud.render(buildHudModel(snap, p, wallet.money, mission));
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
  frameDt = (now - last) / 1000;
  last = now;
  loop.frame(frameDt);
});

import.meta.hot?.dispose(() => {
  renderer.setAnimationLoop(null);
  window.removeEventListener('resize', onResize);
  offs.forEach((off) => off());
  input.dispose();
  vehicle.dispose();
  chase.dispose();
  missions.dispose();
  wallet.dispose();
  hud.dispose();
  traffic.dispose();
  cows.dispose();
  trafficPool.dispose();
  cowPool.dispose();
  horn.dispose();
  crates.dispose();
  arrow.dispose();
  ring.dispose();
  autoModel.dispose();
  townView.dispose();
  bus.dispose();
  loop.dispose();
  renderer.dispose();
});
