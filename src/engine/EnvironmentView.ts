import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
} from 'three';
import type { EnvironmentDef, EnvState } from '../core/environmentTypes';

const DISC_SEGMENTS = 16;
const MOON_COLOR = 0x9fb4ff;

/** Sky colour, fog, sun/moon lights (shadows follow the player) and sun/moon discs. */
export class EnvironmentView {
  readonly group = new Group();
  private readonly sun = new DirectionalLight(0xffffff, 0);
  private readonly moon = new DirectionalLight(MOON_COLOR, 0);
  private readonly ambient = new AmbientLight(0xffffff, 0);
  private readonly fog = new Fog(0x000000, 1, 2);
  private readonly sunDisc: Mesh;
  private readonly moonDisc: Mesh;
  private readonly discGeo = new SphereGeometry(1, DISC_SEGMENTS, DISC_SEGMENTS);
  private readonly discMats: MeshBasicMaterial[];
  private readonly texel: number;
  private readonly dir = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();

  constructor(
    private readonly scene: Scene,
    private readonly def: EnvironmentDef,
  ) {
    const s = def.shadow;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(s.mapSize, s.mapSize);
    const cam = this.sun.shadow.camera;
    cam.left = -s.range;
    cam.right = s.range;
    cam.top = s.range;
    cam.bottom = -s.range;
    cam.near = 1;
    cam.far = s.distance * 2;
    this.sun.shadow.bias = s.bias;
    this.sun.shadow.normalBias = s.normalBias;
    this.texel = (s.range * 2) / s.mapSize;

    const sunMat = new MeshBasicMaterial({
      color: def.sky.sunColor,
      fog: false,
      depthWrite: false,
    });
    const moonMat = new MeshBasicMaterial({
      color: def.sky.moonColor,
      fog: false,
      depthWrite: false,
    });
    this.discMats = [sunMat, moonMat];
    this.sunDisc = new Mesh(this.discGeo, sunMat);
    this.moonDisc = new Mesh(this.discGeo, moonMat);
    this.sunDisc.scale.setScalar(def.sky.sunRadius);
    this.moonDisc.scale.setScalar(def.sky.moonRadius);
    this.sunDisc.renderOrder = -1;
    this.moonDisc.renderOrder = -1;

    this.group.add(this.sunDisc, this.moonDisc);
    scene.add(this.sun, this.sun.target, this.moon, this.moon.target, this.ambient);
    scene.fog = this.fog;
    scene.background = new Color();
  }

  apply(state: EnvState, focusX: number, focusZ: number, camera: PerspectiveCamera): void {
    (this.scene.background as Color).setHex(state.sky);
    this.fog.color.setHex(state.sky);
    this.fog.near = state.fogNear;
    this.fog.far = state.fogFar;
    this.ambient.color.setHex(state.ambientColor);
    this.ambient.intensity = state.ambientIntensity;

    this.dir.set(...state.sunDir);
    this.focus.set(focusX, 0, focusZ);
    this.placeSun(state);
    this.moon.intensity = state.moonIntensity;
    this.moon.position.copy(this.focus).addScaledVector(this.dir, -this.def.shadow.distance);
    this.moon.target.position.copy(this.focus);

    this.placeDisc(this.sunDisc, camera, 1);
    this.placeDisc(this.moonDisc, camera, -1);
  }

  dispose(): void {
    this.scene.remove(this.sun, this.sun.target, this.moon, this.moon.target, this.ambient);
    this.sun.shadow.map?.dispose();
    this.discGeo.dispose();
    this.discMats.forEach((m) => m.dispose());
    this.scene.fog = null;
    this.group.clear();
  }

  /** Sun follows the player; position snapped to shadow texels so shadows don't shimmer. */
  private placeSun(state: EnvState): void {
    this.sun.color.setHex(state.sunColor);
    this.sun.intensity = state.sunIntensity;
    this.right.set(0, 1, 0).cross(this.dir).normalize();
    this.up.crossVectors(this.dir, this.right);
    const sx = this.focus.dot(this.right);
    const sy = this.focus.dot(this.up);
    const snapX = Math.round(sx / this.texel) * this.texel - sx;
    const snapY = Math.round(sy / this.texel) * this.texel - sy;
    this.focus.addScaledVector(this.right, snapX).addScaledVector(this.up, snapY);
    this.sun.target.position.copy(this.focus);
    this.sun.position.copy(this.focus).addScaledVector(this.dir, this.def.shadow.distance);
    this.sun.target.updateMatrixWorld();
  }

  private placeDisc(disc: Mesh, camera: PerspectiveCamera, sign: 1 | -1): void {
    const d = this.def.sky.distance;
    disc.position.copy(camera.position).addScaledVector(this.dir, sign * d);
    disc.visible = sign * this.dir.y > this.def.sky.horizonFade;
  }
}
