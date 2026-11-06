import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  SphereGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HumanoidDims } from '../../core/humanoidTypes';

/** Which colour of a person's `Look` a part is tinted with. 'detail' parts carry their own vertex colours. */
export type Zone = 'skin' | 'shirt' | 'pants' | 'hair' | 'accent' | 'detail';

export type SegmentKey =
  | 'lower'
  | 'torso'
  | 'upper'
  | 'head'
  | 'thighL'
  | 'thighR'
  | 'shinL'
  | 'shinR'
  | 'shoeL'
  | 'shoeR'
  | 'upperArmL'
  | 'upperArmR'
  | 'forearmL'
  | 'forearmR';

export type PartId =
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'face'
  | 'hairShort'
  | 'hairLong'
  | 'hairBun'
  | 'moustache'
  | 'bindi'
  | 'kurta'
  | 'sareeSkirt'
  | 'pallu'
  | 'bag'
  | 'upperArm'
  | 'forearm'
  | 'thigh'
  | 'shin'
  | 'shoe';

export interface PartSpec {
  id: PartId;
  zone: Zone;
  /** Body segments this geometry is drawn on (left/right limbs share one geometry). */
  segments: readonly SegmentKey[];
  geometry: BufferGeometry;
}

const SQUARE_RADIUS = Math.SQRT1_2;
const HEX = 6;
const SQUARE = 4;
const QUARTER_TURN = Math.PI / 4;
const HALF = 0.5;
const SASH_TILT = 0.6;

/** Make every geometry non-indexed and uv-free so different shapes can be merged. */
function plain(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  return out;
}

export function paint(g: BufferGeometry, hex: string): BufferGeometry {
  const c = new Color(hex);
  const n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

export function merge(list: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(list.map(plain), false) ?? new BufferGeometry();
}

/** Square-section frustum standing on y = 0: width `botW` at the bottom, `topW` at the top. */
function taperedBox(topW: number, botW: number, h: number, depthRatio: number): BufferGeometry {
  const g = new CylinderGeometry(
    (topW * HALF) / SQUARE_RADIUS,
    (botW * HALF) / SQUARE_RADIUS,
    h,
    SQUARE,
  );
  g.rotateY(QUARTER_TURN);
  g.scale(1, 1, depthRatio);
  g.translate(0, h * HALF, 0);
  return g;
}

/** Round limb hanging from its joint at y = 0 down to y = -h. */
function limb(topR: number, botR: number, h: number, depth = 1): BufferGeometry {
  const g = new CylinderGeometry(topR, botR, h, HEX);
  g.scale(1, 1, depth);
  g.translate(0, -h * HALF, 0);
  return g;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

/**
 * The shared set of body-part meshes: pelvis, torso, head (with ears and nose), face details,
 * three hair styles, moustache, bindi, kurta, saree skirt and sash, a bag, and one upper arm,
 * forearm (with hand), thigh, shin and shoe for both sides. Built once from the dimensions
 * and reused by every person; each person only chooses which parts to wear.
 */
export class HumanoidGeometry {
  readonly parts: PartSpec[];

  constructor(private readonly d: HumanoidDims) {
    this.parts = [
      this.spec('pelvis', 'pants', ['lower'], this.pelvis()),
      this.spec('torso', 'shirt', ['torso'], this.torso()),
      this.spec('head', 'skin', ['head'], this.head()),
      this.spec('face', 'detail', ['head'], this.face()),
      this.spec('hairShort', 'hair', ['head'], this.hair(0)),
      this.spec('hairLong', 'hair', ['head'], this.hair(1)),
      this.spec('hairBun', 'hair', ['head'], this.hair(2)),
      this.spec('moustache', 'hair', ['head'], this.moustache()),
      this.spec('bindi', 'detail', ['head'], this.bindi()),
      this.spec('kurta', 'shirt', ['lower'], this.kurta()),
      this.spec('sareeSkirt', 'accent', ['lower'], this.sareeSkirt()),
      this.spec('pallu', 'accent', ['torso'], this.pallu()),
      this.spec('bag', 'accent', ['forearmR'], this.bag()),
      this.spec('upperArm', 'shirt', ['upperArmL', 'upperArmR'], this.upperArm()),
      this.spec('forearm', 'skin', ['forearmL', 'forearmR'], this.forearm()),
      this.spec('thigh', 'pants', ['thighL', 'thighR'], this.thigh()),
      this.spec('shin', 'pants', ['shinL', 'shinR'], this.shin()),
      this.spec('shoe', 'detail', ['shoeL', 'shoeR'], this.shoe()),
    ];
  }

  part(id: PartId): PartSpec {
    return this.parts.find((p) => p.id === id) as PartSpec;
  }

  dispose(): void {
    this.parts.forEach((p) => p.geometry.dispose());
  }

  private spec(
    id: PartId,
    zone: Zone,
    segments: readonly SegmentKey[],
    geometry: BufferGeometry,
  ): PartSpec {
    return { id, zone, segments, geometry };
  }

  private pelvis(): BufferGeometry {
    const p = this.d.pelvis;
    return taperedBox(p.w, p.w * 0.9, p.h, p.d / p.w).translate(0, this.d.hipY - p.h * HALF, 0);
  }

  private torso(): BufferGeometry {
    const t = this.d.torso;
    return taperedBox(t.topW, t.botW, t.h, t.depthRatio).translate(0, t.y, 0);
  }

  /** Knee-length kurta hanging from the waist. */
  private kurta(): BufferGeometry {
    const k = this.d.kurta;
    return taperedBox(k.topW, k.botW, k.h, k.depthRatio).translate(
      0,
      this.d.torso.y - k.h + 0.02,
      0,
    );
  }

  /** Ankle-length saree wrap. */
  private sareeSkirt(): BufferGeometry {
    const s = this.d.saree;
    return taperedBox(s.topW, s.botW, s.h, s.depthRatio).translate(0, s.top - s.h, 0);
  }

  /** The saree end draped over the shoulder: a sash across the chest and a panel down the back. */
  private pallu(): BufferGeometry {
    const { torso: t, saree: s } = this.d;
    const mid = t.y + t.h * HALF;
    const frontZ = (t.topW * t.depthRatio) / 2 + 0.012;
    const sash = box(s.sash, t.h * 1.05, 0.02, 0.02, mid, frontZ).rotateZ(SASH_TILT);
    const back = box(t.topW * 0.7, t.h * 1.1, 0.02, 0, mid - 0.05, -frontZ);
    return merge([sash, back]);
  }

  private bag(): BufferGeometry {
    const b = this.d.bag;
    const y = -this.d.forearm - b.h * HALF + 0.02;
    return box(b.w, b.h, b.d, 0.05, y, 0);
  }

  private head(): BufferGeometry {
    const { head: h, neck, torso, face: f } = this.d;
    const skull = new IcosahedronGeometry(1, 1).scale(h.rx, h.ry, h.rz).translate(0, h.y, 0);
    const neckTop = torso.y + torso.h;
    const neckGeo = new CylinderGeometry(neck.r, neck.r * 1.15, neck.h, HEX).translate(
      0,
      neckTop + neck.h * HALF - 0.01,
      0,
    );
    const bridge = box(
      f.noseW * 0.7,
      f.noseH,
      f.noseW * 0.9,
      0,
      h.y + 0.005,
      h.rz + f.noseW * 0.25,
    );
    const tip = box(
      f.noseW,
      f.noseW * 0.8,
      f.noseW * 1.1,
      0,
      h.y - f.noseH * 0.45,
      h.rz + f.noseW * 0.4,
    );
    const ears = [-1, 1].map((s) => box(0.014, f.earH, 0.03, s * (h.rx + 0.003), h.y, -0.005));
    return merge([skull, neckGeo, bridge, tip, ...ears]);
  }

  /** Eyes (white and dark pupil), brows and lips as vertex-coloured boxes on the face. */
  private face(): BufferGeometry {
    const { head: h, face: f, colors: c } = this.d;
    const z = h.rz - 0.004;
    const parts: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      parts.push(
        paint(box(f.eyeW * 1.3, f.eyeH * 1.2, 0.01, s * f.eyeX, h.y + f.eyeY, z - 0.002), c.sclera),
      );
      parts.push(
        paint(box(f.eyeW * 0.55, f.eyeH * 1.0, 0.01, s * f.eyeX, h.y + f.eyeY, z + 0.002), c.eye),
      );
      parts.push(paint(box(f.browW, 0.009, 0.012, s * f.eyeX, h.y + f.browY, z - 0.002), c.brow));
    }
    parts.push(
      paint(box(f.mouthW * 0.9, 0.006, 0.012, 0, h.y + f.mouthY + 0.004, z - 0.004), c.mouth),
    );
    parts.push(
      paint(box(f.mouthW * 0.7, 0.008, 0.012, 0, h.y + f.mouthY - 0.003, z - 0.003), c.lip),
    );
    return merge(parts);
  }

  private moustache(): BufferGeometry {
    const { head: h, face: f } = this.d;
    return plain(box(f.mouthW * 1.1, 0.012, 0.014, 0, h.y + f.mouthY + 0.022, h.rz * 0.97));
  }

  private bindi(): BufferGeometry {
    const { head: h, face: f, colors } = this.d;
    return paint(
      plain(box(f.bindi, f.bindi, 0.006, 0, h.y + f.browY + 0.012, h.rz * 0.97)),
      colors.bindi,
    );
  }

  /**
   * Hair styles: 0 a cap on top of the head, 1 a cap plus long hair behind, 2 a cap plus a bun.
   * The cap is tilted back so the forehead and face stay clear.
   */
  private hair(style: 0 | 1 | 2): BufferGeometry {
    const { head: h, hair: r } = this.d;
    const cap = new SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI * r.cap);
    cap.scale(h.rx + r.pad, h.ry + r.pad, h.rz + r.pad);
    cap.rotateX(r.tilt);
    cap.translate(0, h.y, 0);
    if (style === 0) return plain(cap);
    if (style === 2) {
      const bun = new IcosahedronGeometry(r.bun, 0).translate(
        0,
        h.y + h.ry * 0.55,
        -(h.rz + r.bun * 0.6),
      );
      return merge([cap, bun]);
    }
    const slab = box(
      r.longW,
      r.longH,
      r.longD,
      0,
      h.y + h.ry * 0.3 - r.longH * HALF,
      -(h.rz + r.longD * HALF - 0.02),
    );
    return merge([cap, slab]);
  }

  private upperArm(): BufferGeometry {
    const l = this.d.limb;
    return plain(limb(l.armTop, l.armBot, this.d.upperArm));
  }

  /** Forearm plus hand at its end. */
  private forearm(): BufferGeometry {
    const l = this.d.limb;
    const armLen = this.d.forearm - l.handH * HALF;
    const arm = limb(l.foreTop, l.foreBot, armLen);
    const hand = box(l.handW, l.handH, l.handD, 0, -armLen - l.handH * HALF + 0.01, 0);
    return merge([arm, hand]);
  }

  private thigh(): BufferGeometry {
    const l = this.d.limb;
    return plain(limb(l.thighTop, l.thighBot, this.d.thigh, 0.95));
  }

  private shin(): BufferGeometry {
    const l = this.d.limb;
    return plain(limb(l.shinTop, l.shinBot, this.d.shin, 0.95));
  }

  /** Origin at the ankle; the sole is `ankle` below it. */
  private shoe(): BufferGeometry {
    const l = this.d.limb;
    const g = box(l.shoeW, l.shoeH, l.shoeD, 0, -this.d.ankle + l.shoeH * HALF, l.shoeZ);
    return paint(plain(g), this.d.colors.shoe);
  }
}
