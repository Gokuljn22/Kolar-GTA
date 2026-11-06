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
import { GameLoop } from './core/GameLoop';
import type { TownDef } from './core/townTypes';
import type { VehicleDef } from './core/vehicleTypes';
import controls from './data/controls.json';
import townJson from './data/town.json';
import autoDef from './data/vehicles/auto.json';
import { CAMERA_CONFIG, GROUND_CONFIG, LOOP_CONFIG, SCENE_CONFIG } from './data/config';
import { ChaseCamera } from './engine/ChaseCamera';
import { InputManager, type ControlMap } from './engine/input';
import { TownRenderer } from './engine/town/TownRenderer';
import { VehicleModel } from './engine/VehicleModel';
import { generateTown } from './systems/town/layout';
import { VehicleSystem } from './systems/VehicleSystem';

const auto: VehicleDef = autoDef;
const town = generateTown(townJson as TownDef);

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

const sun = new DirectionalLight(SCENE_CONFIG.lightColor, SCENE_CONFIG.lightIntensity);
sun.position.set(...SCENE_CONFIG.lightPosition);
scene.add(
  ground,
  grid,
  townView.group,
  autoModel.group,
  sun,
  new AmbientLight(SCENE_CONFIG.lightColor, SCENE_CONFIG.ambientIntensity),
);

const input = new InputManager(controls as ControlMap);
const vehicle = new VehicleSystem(auto.handling, auto.collision, town.start);
const chase = new ChaseCamera(camera, CAMERA_CONFIG, auto.handling.maxSpeed);

let frameDt = 0;
const loop = new GameLoop(
  LOOP_CONFIG,
  (step) => vehicle.update(step, input.read(), town.colliders),
  (alpha) => {
    const p = vehicle.pose(alpha);
    autoModel.group.position.set(p.x, 0, p.z);
    autoModel.group.rotation.y = p.h;
    chase.update(frameDt, p.x, p.z, p.h, p.speed);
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
  input.dispose();
  vehicle.dispose();
  chase.dispose();
  autoModel.dispose();
  townView.dispose();
  loop.dispose();
  renderer.dispose();
});
