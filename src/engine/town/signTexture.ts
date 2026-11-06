import {
  BoxGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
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
/** Gap (m) between the board and its face so they never z-fight. */
const FACE_LIFT = 0.005;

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

/**
 * Sign = a dark board plus a textured face plane (Kannada + English): 2 draw calls per sign,
 * instead of the 6 a multi-material box would cost.
 */
export function createSignMesh(spec: SignSpec): Group {
  const texture = drawSign(spec);
  const board = new Mesh(
    new BoxGeometry(spec.w, spec.h, BOARD_THICKNESS),
    new MeshStandardMaterial({ color: new Color(BOARD_BACK_COLOR) }),
  );
  const face = new Mesh(new PlaneGeometry(spec.w, spec.h), new MeshBasicMaterial({ map: texture }));
  face.position.z = BOARD_THICKNESS / 2 + FACE_LIFT;
  const group = new Group();
  group.add(board, face);
  group.position.set(spec.x, spec.y, spec.z);
  group.rotation.y = spec.rotY;
  return group;
}

export function disposeSignMesh(sign: Group): void {
  sign.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    const m = o.material as MeshBasicMaterial | MeshStandardMaterial;
    if (m instanceof MeshBasicMaterial) m.map?.dispose();
    m.dispose();
  });
}
