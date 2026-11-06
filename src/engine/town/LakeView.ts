import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
} from 'three';
import type { LakeDef } from '../../core/townTypes';

const TEXTURE_SIZE = 128;
const WAVES = 14;
const WAVE_ALPHA = 0.35;
const LIGHT_BAND = 'rgba(255,255,255,';
const DARK_BAND = 'rgba(0,40,90,';
const FLAT = -Math.PI / 2;

/** Tileable ripple pattern: sine bands that wrap around the texture edges. */
function makeWaterTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    for (let i = 0; i < WAVES; i++) {
      const y = (i / WAVES) * TEXTURE_SIZE;
      const light = i % 2 === 0;
      ctx.strokeStyle = `${light ? LIGHT_BAND : DARK_BAND}${WAVE_ALPHA})`;
      ctx.lineWidth = 2;
      for (const wrap of [-TEXTURE_SIZE, 0, TEXTURE_SIZE]) {
        ctx.beginPath();
        for (let x = 0; x <= TEXTURE_SIZE; x += 4) {
          const yy = y + wrap * 0 + Math.sin((x / TEXTURE_SIZE) * Math.PI * 4 + i) * 3;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    }
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Kolar lake: scrolling water, a stone wall (bund) around it and steps down on the town side. */
export class LakeView {
  readonly group = new Group();
  private readonly texture = makeWaterTexture();
  private readonly waterMat: MeshStandardMaterial;
  private readonly bundMat: MeshStandardMaterial;
  private readonly stepMat: MeshStandardMaterial;
  private readonly water: CircleGeometry;
  private readonly bund: LatheGeometry;
  private readonly stepGeo = new BoxGeometry(1, 1, 1);
  private readonly steps: Mesh[] = [];

  constructor(private readonly def: LakeDef) {
    this.texture.repeat.set(def.textureRepeat, def.textureRepeat);
    this.waterMat = new MeshStandardMaterial({
      map: this.texture,
      color: def.waterColor,
      transparent: true,
      opacity: def.waterOpacity,
      roughness: 0.25,
      metalness: 0.1,
    });
    this.bundMat = new MeshStandardMaterial({ color: def.bundColor, flatShading: true });
    this.stepMat = new MeshStandardMaterial({ color: def.stepColor, flatShading: true });

    this.water = new CircleGeometry(def.radius, def.segments);
    const water = new Mesh(this.water, this.waterMat);
    water.rotation.x = FLAT;
    water.position.set(def.x, def.waterLift, def.z);
    water.receiveShadow = true;

    // Wall profile (radius, height), spun around the lake centre.
    const h = def.bundHeight;
    this.bund = new LatheGeometry(
      [
        new Vector2(def.radius, 0),
        new Vector2(def.radius, h),
        new Vector2(def.bundOuter, h),
        new Vector2(def.bundOuter, 0),
      ],
      def.segments,
    );
    const bund = new Mesh(this.bund, this.bundMat);
    bund.position.set(def.x, 0, def.z);
    bund.castShadow = true;
    bund.receiveShadow = true;

    this.group.add(water, bund);
    this.buildSteps();
  }

  /** Scroll the water texture. */
  update(timeSeconds: number): void {
    const [u = 0, v = 0] = this.def.scroll;
    this.texture.offset.set(timeSeconds * u, timeSeconds * v);
  }

  dispose(): void {
    this.texture.dispose();
    [this.water, this.bund, this.stepGeo].forEach((g) => g.dispose());
    [this.waterMat, this.bundMat, this.stepMat].forEach((m) => m.dispose());
    this.group.clear();
  }

  /** Low stone blocks stacked outward from the wall, like a ramp of steps. */
  private buildSteps(): void {
    const s = this.def.steps;
    const angle = (s.angleDeg * Math.PI) / 180;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    for (let i = 0; i < s.count; i++) {
      const height = this.def.bundHeight - (i + 1) * s.rise;
      if (height <= 0) break;
      const radius = this.def.bundOuter + (i + 0.5) * s.depth;
      const step = new Mesh(this.stepGeo, this.stepMat);
      step.scale.set(s.depth, height, s.width);
      step.position.set(this.def.x + dx * radius, height / 2, this.def.z + dz * radius);
      step.rotation.y = -angle;
      step.castShadow = true;
      step.receiveShadow = true;
      this.steps.push(step);
      this.group.add(step);
    }
  }
}
