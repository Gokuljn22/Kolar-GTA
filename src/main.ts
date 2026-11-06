import {
  AmbientLight,
  BoxGeometry,
  Clock,
  Color,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { CAMERA_CONFIG, CUBE_CONFIG, SCENE_CONFIG } from './data/config';

const scene = new Scene();
scene.background = new Color(SCENE_CONFIG.background);

const camera = new PerspectiveCamera(
  CAMERA_CONFIG.fov,
  window.innerWidth / window.innerHeight,
  CAMERA_CONFIG.near,
  CAMERA_CONFIG.far,
);
camera.position.z = CAMERA_CONFIG.distance;

const renderer = new WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const cube = new Mesh(
  new BoxGeometry(CUBE_CONFIG.size, CUBE_CONFIG.size, CUBE_CONFIG.size),
  new MeshStandardMaterial({ color: CUBE_CONFIG.color }),
);
scene.add(cube);

const light = new DirectionalLight(SCENE_CONFIG.lightColor, SCENE_CONFIG.lightIntensity);
light.position.set(...SCENE_CONFIG.lightPosition);
scene.add(light, new AmbientLight(SCENE_CONFIG.lightColor, 0.5));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  cube.rotation.x += CUBE_CONFIG.spinX * dt;
  cube.rotation.y += CUBE_CONFIG.spinY * dt;
  renderer.render(scene, camera);
});
