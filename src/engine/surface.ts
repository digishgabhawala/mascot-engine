import * as THREE from 'three';
import { INK_FRAG, INK_VERT, SURFACE_FRAG, SURFACE_VERT } from './shaders.ts';
import { STYLE, lineWidth, type LineWeight } from './style.ts';

export interface SurfaceOptions {
  /** Lit colour, exactly as it will appear in the PNG. */
  color: string;
  /** Shadow colour. Default: a darker version of `color`. Give your own for a palette match. */
  shade?: string;
  /**
   * Light trim: a thin strip of this colour along the edges that face the light, where nothing
   * stands beyond them. One more flat tone with a hard edge. Default: none.
   */
  light?: string;
  /** How far the trim reaches in from the edge, in metres; part of that lies under the outline. */
  lightWidth?: number;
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
  /**
   * Fingers of one hand: parts of one region that are told apart. Where this part meets another
   * part of its region there is a line of `seam` weight, whatever the depth between them.
   * `lineScale` then thins only the seam, so it can fade out at the knuckle while the outline
   * keeps its width.
   */
  part?: string;
  seam?: LineWeight;
  /** Line around the whole object. */
  outline?: LineWeight;
  /**
   * Share of this part's outline that covers the part itself: 0 to 1, default 0.35. Use 0 for thin
   * parts such as fingers, so their own lines do not eat them.
   */
  inside?: number;
  /** Line colour. */
  ink?: string;
  /** Shadow threshold for this surface: higher = more shadow, -1 = never in shadow, 1 = always. */
  shadowAt?: number;
  /**
   * true: drops a short shadow on nearby parts of *other* regions: sleeve on arm, hair on forehead,
   * hem on trousers. Default false, because shadows from everything make a drawing look dirty.
   * The mesh must be closed, not a single sheet. Only the first caster the light meets counts, so
   * parts hidden inside clothes should not cast.
   */
  casts?: boolean;
  /**
   * Drops a thin even shadow, this many metres wide, on parts of other regions of the same object
   * that lie just behind: a fringe on a forehead, glasses on a cheek, a sleeve on an arm. It is
   * measured in the picture, so its edge stays crisp in a close-up. Part of it lies under the line
   * between the two.
   */
  drops?: number;
  /** false: takes neither kind of shadow. */
  receives?: boolean;
  /** Below 1: a see-through tint with no lines of its own. */
  opacity?: number;
  /** For flat shapes laid on a surface: 1, 2, 3... Higher layers cover lower ones. */
  layer?: number;
}

/** What the renderer needs to know about lines. One row of its lookup table. */
export interface LineInfo {
  region: string;
  part: string;
  seam: number;
  outline: number;
  edge: number;
  fold: number;
  crease: number;
  inside: number;
  ink: string;
  /** What the light trim and dropped shadows need: they recolour pixels that show `lit`. */
  tone: { lit: string; shade: string; light: string; trim: number; drops: number; receives: boolean };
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
  uShadowRegions: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowReach: { value: 0 },
};

/** How far one decal layer is lifted towards the camera, in metres. */
const LAYER_LIFT = 0.0005;
/** Pen lines need more: they are one pixel wide and must clear a slanting surface. */
const INK_LIFT = 0.0025;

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
        uReceives: { value: 0 },
        uOpacity: { value: opacity },
        uLift: { value: (options.layer ?? 0) * LAYER_LIFT },
        uRow: { value: 0 },
        uRegion: { value: 0 },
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
    // What a mesh without these attributes gets; see `lineScale` and `paintShadow`.
    Object.assign(this.defaultAttributeValues, { lineScale: [1], shadowMask: [0] });
    this.options = options;
    this.line = {
      region: options.region ?? options.color.toLowerCase(),
      part: options.part ?? '',
      seam: lineWidth(options.seam ?? 'none'),
      outline: lineWidth(options.outline ?? 'heavy'),
      edge: lineWidth(options.edge ?? 'medium'),
      fold: lineWidth(options.fold ?? 'heavy'),
      crease: lineWidth(options.crease ?? 'none'),
      inside: options.inside ?? STYLE.outlineInside,
      ink: options.ink ?? STYLE.ink,
      tone: {
        lit: options.color, shade: options.shade ?? shadeOf(options.color), light: options.light ?? options.color,
        trim: options.light ? options.lightWidth ?? STYLE.trimWidth : 0,
        drops: options.drops ?? 0, receives: options.receives !== false && options.shadowAt !== -1 && !options.layer,
      },
    };
  }
}

export const surface = (options: SurfaceOptions): Surface => new Surface(options);

/**
 * A designed shadow: a flat shape on `host` that is always in its shadow colour. It merges with the
 * light's own shadow, so there is still only one hard step. Use with `projector.shape()`.
 */
export const shadowPatch = (host: Surface, layer = 1): Surface => {
  const { color, shade, region } = host.options;
  return new Surface({ ...host.options, color: shade ?? shadeOf(color), region: region ?? color.toLowerCase(), shadowAt: -1, casts: false, layer });
};

function perVertex(geometry: THREE.BufferGeometry, name: string, value: (at: THREE.Vector3, normal: THREE.Vector3) => number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  geometry.setAttribute(name, new THREE.Float32BufferAttribute(
    Array.from({ length: position.count }, (_, i) => value(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i))), 1));
  return geometry;
}

/**
 * Makes the lines around parts of a mesh thicker or thinner: 1 = normal, 1.5 under a jaw, 0 at the
 * tip of a lock of hair so the outline runs out to a point. Range 0 to 2.
 */
export const lineScale = (geometry: THREE.BufferGeometry, scale: (at: THREE.Vector3, normal: THREE.Vector3) => number): THREE.BufferGeometry =>
  perVertex(geometry, 'lineScale', scale);

/**
 * Areas that are always in shadow, decided per vertex: above 0.5 = shadow. Return a value that
 * changes gradually across the border, or the edge will follow the triangles. For a crisp designed
 * shape use `shadowPatch` instead.
 */
export const paintShadow = (geometry: THREE.BufferGeometry, amount: (at: THREE.Vector3, normal: THREE.Vector3) => number): THREE.BufferGeometry =>
  perVertex(geometry, 'shadowMask', amount);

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
        uLift: { value: INK_LIFT + layer * LAYER_LIFT },
        uRow: { value: 0 },
      },
    });
    this.line = { ...host.line, ink: color };
  }
}

/** Marks `root` as one drawn object: it gets one outline, whatever its parts are. */
export function markObject(root: THREE.Object3D, name: string, backdrop = false): void {
  root.userData.drawnObject = { name, backdrop };
}
