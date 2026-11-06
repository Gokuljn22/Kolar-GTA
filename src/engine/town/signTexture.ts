import {
  BoxGeometry,
  CanvasTexture,
  Color,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';
import type { SignSpec } from '../../core/townTypes';

const CANVAS_WIDTH = 1024;
const BOARD_THICKNESS = 0.15;
const BOARD_BACK_COLOR = '#333333';
const FONT_FAMILY = '"Nirmala UI", "Noto Sans Kannada", "Tunga", sans-serif';
const TEXT_FILL = 0.9;
const LINE_HEIGHT_RATIO = 0.72;
const BORDER_RATIO = 0.04;
/** Index of the +z face in a BoxGeometry material array. */
const FRONT_FACE = 4;

/** Pure: font size so `lines` fit a canvas of this height. */
export const lineFontSize = (canvasHeight: number, lineCount: number): number =>
  (canvasHeight * LINE_HEIGHT_RATIO) / lineCount;

function drawSign(spec: SignSpec): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = Math.round((CANVAS_WIDTH * spec.h) / spec.w);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = spec.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = spec.fg;
    const border = canvas.height * BORDER_RATIO;
    ctx.lineWidth = border;
    ctx.strokeRect(border, border, canvas.width - border * 2, canvas.height - border * 2);
    ctx.fillStyle = spec.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = lineFontSize(canvas.height, spec.lines.length);
    spec.lines.forEach((line, i) => {
      let px = size;
      ctx.font = `bold ${px}px ${FONT_FAMILY}`;
      const maxWidth = canvas.width * TEXT_FILL;
      const measured = ctx.measureText(line).width;
      if (measured > maxWidth) {
        px *= maxWidth / measured;
        ctx.font = `bold ${px}px ${FONT_FAMILY}`;
      }
      ctx.fillText(line, canvas.width / 2, (canvas.height * (i + 0.5)) / spec.lines.length);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Board with a canvas texture (Kannada + English) on its front face. */
export function createSignMesh(spec: SignSpec): Mesh {
  const texture = drawSign(spec);
  const back = new MeshStandardMaterial({ color: new Color(BOARD_BACK_COLOR) });
  const front = new MeshBasicMaterial({ map: texture });
  const materials: Material[] = [back, back, back, back, back, back];
  materials[FRONT_FACE] = front;
  const mesh = new Mesh(new BoxGeometry(spec.w, spec.h, BOARD_THICKNESS), materials);
  mesh.position.set(spec.x, spec.y, spec.z);
  mesh.rotation.y = spec.rotY;
  return mesh;
}

export function disposeSignMesh(mesh: Mesh): void {
  mesh.geometry.dispose();
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of new Set(mats)) {
    if (m instanceof MeshBasicMaterial) m.map?.dispose();
    m.dispose();
  }
}
