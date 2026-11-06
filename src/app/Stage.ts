import {
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { CAMERA_CONFIG, GROUND_CONFIG } from '../data/config';

/** Renderer, scene, camera and ground; keeps the canvas sized to the window. */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(
    CAMERA_CONFIG.baseFov,
    window.innerWidth / window.innerHeight,
    CAMERA_CONFIG.near,
    CAMERA_CONFIG.far,
  );
  readonly renderer = new WebGLRenderer({ antialias: true });
  private readonly ground: Mesh;
  private readonly onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  constructor() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    document.body.appendChild(this.renderer.domElement);

    this.ground = new Mesh(
      new PlaneGeometry(GROUND_CONFIG.size, GROUND_CONFIG.size),
      new MeshStandardMaterial({ color: GROUND_CONFIG.color }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);
    window.addEventListener('resize', this.onResize);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    this.ground.geometry.dispose();
    (this.ground.material as MeshStandardMaterial).dispose();
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
  }
}
