import * as THREE from 'three';
import { INK_FRAG, INK_VERT, SURFACE_FRAG, SURFACE_VERT } from './shaders.ts';
import { STYLE, lineWidth, type LineWeight } from './style.ts';

export interface SurfaceOptions {
  /** Lit colour, exactly as it will appear in the PNG. */
  color: string;
  /** Shadow colour. Default: a darker version of `color`. Give your own for a palette match. */
  shade?: string;
  /**
   * Surfaces of one object with the same region join with no line between them.
   * Default: the colour, so same-coloured parts join. Name it to split or join by hand.
   */
  region?: string;
  /** Line where this region meets another region of the same object. The heavier of the two wins. */
  edge?: LineWeight;
  /** Line where this part passes in front of another part of the same region. */
  fold?: LineWeight;
  /**
   * Line in a sharp inward corner of the same region: between fingers, armpit, inside of an elbow.
   * It thins out where the corner opens up. Default: none, so joins stay clean.
   */
  crease?: LineWeight;
  /** Line around the whole object. */
  outline?: LineWeight;
  /** Line colour. */
  ink?: string;
  /** Shadow threshold for this surface: higher = more shadow, -1 = never in shadow. */
  shadowAt?: number;
  /** false: other parts drop no shadow on it. */
  receives?: boolean;
  /** false: it drops no shadow on others. */
  casts?: boolean;
  /** Below 1: a see-through tint with no lines of its own. */
  opacity?: number;
  /** For flat shapes laid on a surface: 1, 2, 3... Higher layers cover lower ones. */
  layer?: number;
}

/** What the renderer needs to know about lines. One row of its lookup table. */
export interface LineInfo {
  region: string;
  outline: number;
  edge: number;
  fold: number;
  crease: number;
  ink: string;
}

export function hexToRgb(hex: string): THREE.Vector3 {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Colour must look like "#3fa45b", got "${hex}"`);
  const n = parseInt(m[1]!, 16);
  return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Default shadow colour: darker and slightly more saturated, as in the references. */
export function shadeOf(hex: string): string {
  const c = hexToRgb(hex);
  const grey = (c.x + c.y + c.z) / 3;
  return '#' + [c.x, c.y, c.z]
    .map((v) => Math.max(0, Math.min(1, (grey + (v - grey) * 1.1) * 0.74)))
    .map((v) => Math.round(v * 255).toString(16).padStart(2, '0'))
    .join('');
}

/** Values every material shares; the renderer fills them in before drawing. */
export const frameUniforms = {
  uLight: { value: new THREE.Vector3(0, 0, 1) },
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
  uPxPerRef: { value: 1 },
  uViewportH: { value: 1 },
};

/** How far one decal layer is lifted towards the camera, in metres. */
const LAYER_LIFT = 0.0012;

/** Flat colour with one hard shadow step. */
export class Surface extends THREE.RawShaderMaterial {
  readonly line: LineInfo;
  readonly options: SurfaceOptions;

  constructor(options: SurfaceOptions) {
    const opacity = options.opacity ?? 1;
    super({
      glslVersion: THREE.GLSL3,
      vertexShader: SURFACE_VERT,
      fragmentShader: SURFACE_FRAG,
      side: options.layer ? THREE.FrontSide : THREE.DoubleSide,
      uniforms: {
        ...frameUniforms,
        uColor: { value: hexToRgb(options.color) },
        uShade: { value: hexToRgb(options.shade ?? shadeOf(options.color)) },
        uShadowAt: { value: options.shadowAt ?? STYLE.shadowAt },
        uReceives: { value: options.receives === false || options.shadowAt === -1 ? 0 : 1 },
        uOpacity: { value: opacity },
        uLift: { value: (options.layer ?? 0) * LAYER_LIFT },
        uRow: { value: 0 },
      },
    });
    if (opacity < 1) {
      // The id output is written as zero with zero alpha, so this blend leaves it untouched.
      this.transparent = true;
      this.depthWrite = false;
      this.blending = THREE.CustomBlending;
      this.blendSrc = THREE.OneFactor;
      this.blendDst = THREE.OneMinusSrcAlphaFactor;
    }
    this.options = options;
    this.line = {
      region: options.region ?? options.color.toLowerCase(),
      outline: lineWidth(options.outline ?? 'outline'),
      edge: lineWidth(options.edge ?? 'medium'),
      fold: lineWidth(options.fold ?? 'heavy'),
      crease: lineWidth(options.crease ?? 'none'),
      ink: options.ink ?? STYLE.ink,
    };
  }
}

export const surface = (options: SurfaceOptions): Surface => new Surface(options);

/** Pen line lying on a surface. Used by `stroke()` and `creases()`; width is per vertex. */
export class Ink extends THREE.RawShaderMaterial {
  readonly line: LineInfo;

  constructor(host: Surface, color = host.line.ink, layer = 1) {
    super({
      glslVersion: THREE.GLSL3,
      vertexShader: INK_VERT,
      fragmentShader: INK_FRAG,
      uniforms: {
        ...frameUniforms,
        uColor: { value: hexToRgb(color) },
        uLift: { value: 0.0015 + layer * LAYER_LIFT },
        uRow: { value: 0 },
      },
    });
    this.line = { ...host.line, ink: color };
  }
}

/** Marks `root` as one drawn object: it gets one outline, whatever its parts are. */
export function markObject(root: THREE.Object3D, name: string, priority: number): void {
  root.userData.drawnObject = { name, priority };
}
