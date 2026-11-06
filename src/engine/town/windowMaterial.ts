import { Color, MeshStandardMaterial } from 'three';
import type { WindowsDef } from '../../core/townTypes';

/**
 * House wall material with a procedural window grid. Windows are dark glass by day and
 * a random share of them glow warm as `setNight(1)` is applied (emissive, no extra lights).
 */
export class WindowMaterial {
  readonly material = new MeshStandardMaterial({ color: 0xffffff, flatShading: true });
  private readonly night = { value: 0 };

  constructor(def: WindowsDef, floorHeight: number) {
    const u = {
      uNight: this.night,
      uCell: { value: [def.spacing, floorHeight] },
      uBox: { value: [def.xMin, def.xMax, def.yMin, def.yMax] },
      uLitFraction: { value: def.litFraction },
      uLit: { value: new Color(def.litColor) },
      uGlass: { value: new Color(def.glassColor) },
      uGlassMix: { value: def.glassMix },
      uEmissive: { value: def.emissive },
      uHashScale: { value: def.hashScale },
    };
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          mat4 wm = modelMatrix;
          #ifdef USE_INSTANCING
            wm = modelMatrix * instanceMatrix;
          #endif
          vWPos = (wm * vec4(transformed, 1.0)).xyz;
          vWNrm = normalize(mat3(wm) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vWPos;
          varying vec3 vWNrm;
          uniform float uNight;
          uniform vec2 uCell;
          uniform vec4 uBox;
          uniform float uLitFraction;
          uniform vec3 uLit;
          uniform vec3 uGlass;
          uniform float uGlassMix;
          uniform float uEmissive;
          uniform float uHashScale;
          float winHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 wn = normalize(vWNrm);
          float wallMask = step(abs(wn.y), 0.5);
          float along = abs(wn.x) > 0.5 ? vWPos.z : vWPos.x;
          vec2 cell = vec2(along / uCell.x, vWPos.y / uCell.y);
          vec2 cf = fract(cell);
          float inWin = wallMask * step(uBox.x, cf.x) * step(cf.x, uBox.y) * step(uBox.z, cf.y) * step(cf.y, uBox.w);
          float seed = winHash(floor(cell) + floor(vWPos.xz * uHashScale) * 7.31 + wn.xz * 3.7);
          float winLit = step(1.0 - uLitFraction, seed);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, inWin * uGlassMix);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += uLit * inWin * winLit * uNight * uEmissive;`,
        );
    };
  }

  setNight(n: number): void {
    this.night.value = n;
  }

  dispose(): void {
    this.material.dispose();
  }
}
