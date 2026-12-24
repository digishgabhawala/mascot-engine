import * as THREE from 'three';
import {
  AVERAGE_FRAG, EDGE_FRAG, EVEN_FRAG, FINISH_FRAG, MAX_HALF_WIDTH, SCREEN_VERT, SEED_FRAG, SHADOW_FRAG, SHADOW_VERT, SPREAD_FRAG,
} from './shaders.ts';
import { Changes, type Box } from './changes.ts';
import { Grid, TILE, markFrag, tilesToDraw, type Run } from './near.ts';
import { QUALITY, STYLE, type Quality } from './style.ts';
import { Ink, Surface, frameUniforms, hexToRgb, type LineInfo } from './surface.ts';

/** Everything needed for one picture. Built by `buildStage`, or by hand in a test. */
export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  width: number;
  height: number;
  background: string;
  /** Distance from the camera to the mascot: line widths, given in metres, are measured there. */
  focus: number;
  /** Multiplies every line width. */
  lineScale?: number;
}

export interface DrawnObject {
  name: string;
  /** Backdrops take no shadows from the figures in front of them. */
  backdrop: boolean;
}

const SHADOW_SIZE = 2048;
const NOWHERE = new Uint32Array(4).fill(65535);
/** See TABLE in shaders.ts. */
const TABLE_COLUMNS = 6;

/** Lines grow more slowly than the figure; see STYLE.closeUp. The framing decides, so a width never changes within a picture. */
export const closeUpScale = (metresShown: number): number =>
  Math.min(1, (metresShown / STYLE.closeUp.fullFrom) ** STYLE.closeUp.power);

export class MascotRenderer {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  /** Grows lines in every pixel, as a check on `near.ts`. The picture is the same, and takes far longer without a graphics card. */
  everywhere = false;
  private readonly gl: THREE.WebGLRenderer;
  private readonly screen: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  private readonly triangle = new THREE.BufferGeometry();
  private readonly tiles = new Tiles();
  private readonly areas = new Tiles();
  private readonly changes = new Changes();
  /** What the canvas holds, when the next picture may build on it. */
  private shown?: { stage: Stage; key: string; reach: number; longestDrop: number };
  private readonly screenScene = new THREE.Scene();
  private readonly screenCamera = new THREE.Camera();
  private readonly passes: Record<'edge' | 'even' | 'mark' | 'seed' | 'spread' | 'finish' | 'average', THREE.RawShaderMaterial>;
  private readonly shadowMaterial: THREE.RawShaderMaterial;
  private targets?: { key: string; surfaces: THREE.WebGLRenderTarget; edges: THREE.WebGLRenderTarget[]; seeds: THREE.WebGLRenderTarget[]; sums: THREE.WebGLRenderTarget[]; marks: THREE.WebGLRenderTarget };
  private shadowTarget?: THREE.WebGLRenderTarget;

  constructor(canvas?: HTMLCanvasElement | OffscreenCanvas) {
    this.gl = new THREE.WebGLRenderer({
      ...(canvas ? { canvas } : {}),
      antialias: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.canvas = this.gl.domElement;
    this.gl.setPixelRatio(1);
    this.gl.autoClear = false;
    this.gl.debug.onShaderError = (gl, _program, vs, fs) => {
      throw new Error(`Shader failed: ${gl.getShaderInfoLog(vs) ?? ''}\n${gl.getShaderInfoLog(fs) ?? ''}`);
    };

    const shared = {
      uId: { value: null }, uDepth: { value: null }, uEdge: { value: null }, uTable: { value: null },
      uSeeds: { value: null }, uColorMap: { value: null }, uNear: { value: 0.1 }, uFar: { value: 50 },
      uPxPerMetre: { value: 1 }, uStep: { value: 1 }, uSS: { value: 1 },
      uFoldStart: { value: STYLE.foldStart }, uFoldFull: { value: STYLE.foldFull }, uPixelAngle: { value: 1 }, uTouch: { value: 0.03 },
      uCreaseStart: { value: (STYLE.creaseStart * Math.PI) / 180 }, uCreaseFull: { value: (STYLE.creaseFull * Math.PI) / 180 },
      uAwayFromLight: { value: new THREE.Vector2() }, uSwell: { value: STYLE.lineSwell },
      uTrimFrom: { value: new THREE.Vector2(STYLE.trimFrom[0], STYLE.trimFrom[1]).normalize() }, uTrimClear: { value: STYLE.trimClear }, uLongestDrop: { value: 0 },
      uBackground: { value: new THREE.Vector3(1, 1, 1) }, uSum: { value: null }, uCount: { value: 1 },
    };
    const pass = (fragmentShader: string) => new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SCREEN_VERT, fragmentShader, uniforms: shared,
      depthTest: false, depthWrite: false,
    });
    this.passes = { edge: pass(EDGE_FRAG), even: pass(EVEN_FRAG), mark: pass(markFrag(MAX_HALF_WIDTH)), seed: pass(SEED_FRAG), spread: pass(SPREAD_FRAG), finish: pass(FINISH_FRAG), average: pass(AVERAGE_FRAG) };
    // Back sides: what counts is where the light would leave a sleeve or a jaw, as the distance from
    // there to the shaded part decides whether the shadow is short enough to draw.
    this.shadowMaterial = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, side: THREE.BackSide,
      uniforms: { uRegion: { value: 0 } },
    });

    this.triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.screen = new THREE.Mesh(this.triangle, this.passes.edge);
    this.screen.frustumCulled = false;
    this.screenScene.add(this.screen);
  }

  /** The graphics driver in use, for honest timing reports. */
  get driver(): string {
    const gl = this.gl.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  /**
   * Draws the stage as it is now. With `film`, the picture builds on the last one if that showed the
   * same stage: only what changed is drawn again. Returns false if nothing did.
   */
  render(stage: Stage, quality: Quality = 'normal', { film = false }: { film?: boolean } = {}): boolean {
    const { scene, camera, width, height } = stage;
    const ss = Math.max(1, Math.min(QUALITY[quality].scale, Math.floor(this.gl.capabilities.maxTextureSize / Math.max(width, height))));
    const shifts = shiftPattern(QUALITY[quality].shifts);
    const w = width * ss;
    const h = height * ss;
    const pixelAngle = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h;
    const shown = pixelAngle * h * stage.focus; // height of the picture in metres at the mascot
    const pxPerMetre = ((stage.lineScale ?? 1) * closeUpScale(shown)) / (pixelAngle * stage.focus);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    this.aimLight();

    const key = [quality, width, height, pxPerMetre, stage.background].join();
    let changed: Box[] | undefined;
    if (film) {
      if (this.shown?.stage !== stage || this.shown.key !== key) this.changes.forget();
      changed = this.changes.look(scene, camera, w, h)?.filter(([l, b, r, t]) => l < Math.min(r, w) && b < Math.min(t, h));
      if (changed && !changed.length) return false;
    }
    const { table, widest, longestDrop, widestTrim } = this.assignRows(scene);
    // Dropped shadows are looked for as far as the longest one goes, so another length may change any of them.
    const before = changed && !this.everywhere && this.shown?.longestDrop === longestDrop && this.shown;
    delete this.shown;

    const targets = this.targetsFor(w, h, width, height);
    const { surfaces } = targets;
    this.drawShadowMap(scene, camera);

    const u = this.passes.edge.uniforms;
    const { x: lightX, y: lightY } = frameUniforms.uLight.value;
    (u.uAwayFromLight!.value as THREE.Vector2).set(-lightX, -lightY).normalize();
    u.uId!.value = surfaces.textures[1];
    u.uDepth!.value = surfaces.depthTexture;
    u.uColorMap!.value = surfaces.textures[0];
    u.uTable!.value = table;
    u.uNear!.value = camera.near;
    u.uFar!.value = camera.far;
    u.uPxPerMetre!.value = pxPerMetre;
    u.uSS!.value = ss;
    u.uPixelAngle!.value = pixelAngle;
    u.uLongestDrop!.value = longestDrop;
    (u.uBackground!.value as THREE.Vector3).copy(hexToRgb(stage.background));

    // Steps halve down to 1, then one extra pass at 1 mends the few pixels flooding gets wrong.
    const reach = Math.max(2, Math.ceil(Math.min(widest * 2, MAX_HALF_WIDTH * 2) * pxPerMetre) + 1);
    const steps: number[] = [];
    for (let s = 2 ** (Math.ceil(Math.log2(reach)) - 1); s >= 1; s /= 2) steps.push(s);
    steps.push(1);

    if (this.canvas.width !== width || this.canvas.height !== height) this.gl.setSize(width, height, false);
    let longest = this.layDown(stage, targets, shifts, steps, before && changed ? { boxes: changed, reach: before.reach, look: Math.ceil(Math.max(longestDrop, widestTrim) * pxPerMetre) + 1 } : undefined);
    // A line got wider than any before, so it may show further out than was drawn: draw it all.
    if (longest === undefined) longest = this.layDown(stage, targets, shifts, steps)!;
    if (film) this.shown = { stage, key, reach: longest, longestDrop };
    table.dispose();
    return true;
  }

  /**
   * All shifted drawings and their average. With `only`, just the tiles that can differ from the
   * picture on the canvas. Returns how far the longest-reaching line goes, or nothing when that is
   * further than `only.reach`, in which case the canvas is unchanged.
   */
  private layDown({ scene, camera }: Stage, { surfaces, edges, seeds, sums, marks }: NonNullable<MascotRenderer['targets']>, shifts: readonly [number, number][], steps: readonly number[], only?: { boxes: readonly Box[]; reach: number; look: number }): number | undefined {
    const u = this.passes.edge.uniforms, { width: w, height: h } = surfaces, grid = new Grid(w, h);
    const area = only && this.areaOf(grid, only.boxes, only.reach, only.look, steps, w, h);
    const [ALL, EVEN, SHOWN] = area ? [0, 1, 2] : [];
    let longest = only?.reach ?? 0;
    const hidden = area ? this.hideOutside(scene, area.frame) : [];
    surfaces.scissorTest = !!area;
    if (area) surfaces.scissor.set(area.frame[0], area.frame[1], area.frame[2] - area.frame[0], area.frame[3] - area.frame[1]);

    this.gl.setClearColor(0x000000, 0);
    const straight = camera.projectionMatrix.clone();
    try {
      for (const [i, [dx, dy]] of shifts.entries()) {
        camera.projectionMatrix.copy(straight);
        camera.projectionMatrix.elements[8]! += (2 * dx) / w;
        camera.projectionMatrix.elements[9]! += (2 * dy) / h;
        this.gl.setRenderTarget(surfaces);
        this.gl.clear();
        this.gl.render(scene, camera);
        this.runPass('edge', edges[0]!, ALL, this.areas);
        u.uEdge!.value = edges[0]!.texture;
        this.runPass('even', edges[1]!, EVEN, this.areas);
        u.uEdge!.value = edges[1]!.texture;
        if (this.everywhere) this.tiles.fill(steps.length + 1);
        else {
          this.runPass('mark', marks);
          const far = this.readMarks(marks);
          if (area) for (let t = 0; t < far.length; t++) if (!area.even[t]) far[t] = 0; // left over from another picture
          for (let t = 0; t < far.length; t++) if (far[t]! > longest) longest = far[t]!;
          if (only && longest > only.reach) return undefined;
          this.tiles.set(tilesToDraw(grid, far, steps, area?.away), w, h);
          seeds.forEach((t) => this.clearSeeds(t));
        }
        this.runPass('seed', seeds[0]!, 0);
        let from = 0;
        for (const [k, s] of steps.entries()) {
          u.uSeeds!.value = seeds[from]!.texture;
          u.uStep!.value = s;
          this.runPass('spread', seeds[1 - from]!, k + 1);
          from = 1 - from;
        }
        u.uSeeds!.value = seeds[from]!.texture;
        u.uSum!.value = sums[i % 2]!.texture;
        u.uCount!.value = i;
        this.runPass('finish', sums[1 - (i % 2)]!, SHOWN, this.areas);
      }
    } finally {
      camera.projectionMatrix.copy(straight);
      hidden.forEach((n) => n.layers.enable(0));
    }
    u.uSum!.value = sums[shifts.length % 2]!.texture;
    u.uCount!.value = shifts.length;
    this.runPass('average', null, SHOWN, this.areas);
    return longest;
  }

  /**
   * What must be drawn when only `boxes` changed. A change shows as far away as a line starting near
   * it reaches; to draw that, the lines around must be known, and for those the surfaces around them.
   * `look`: how far a pixel looks towards the light for its light trim and for a dropped shadow.
   */
  private areaOf(grid: Grid, boxes: readonly Box[], reach: number, look: number, steps: readonly number[], w: number, h: number) {
    const touched = new Uint8Array(grid.size);
    for (const [l, b, r, t] of boxes) {
      for (let y = Math.floor(b / TILE); y * TILE < t; y++) touched.fill(1, y * grid.across + Math.floor(l / TILE), y * grid.across + Math.min(grid.across, Math.ceil(r / TILE)));
    }
    // Widths are evened out over up to 24 pixels, and an edge looks two pixels around itself. One more tile, as a pixel of the finished picture can lie across two tiles.
    const EVENED = 24, shown = grid.within(touched, Math.max(reach + EVENED + 2, look) + TILE);
    const even = grid.within(shown, Math.max(look, steps.reduce((a, b) => a + b, 0))), all = grid.within(even, EVENED + 2);
    const runs = [all, even, shown].map((on) => grid.runs(on));
    this.areas.set(runs, w, h);
    const frame: Box = [
      Math.min(...runs[0]!.map(([x]) => x)) * TILE, Math.min(...runs[0]!.map(([, , y]) => y)) * TILE,
      Math.min(w, Math.max(...runs[0]!.map(([, x]) => x)) * TILE), Math.min(h, (Math.max(...runs[0]!.map(([, , y]) => y)) + 1) * TILE),
    ];
    return { even, away: grid.distances(shown), frame };
  }

  /** Takes parts that lie outside `frame` out of the drawing, and returns them. */
  private hideOutside(scene: THREE.Scene, [l, b, r, t]: Box): THREE.Object3D[] {
    const hidden: THREE.Object3D[] = [];
    scene.traverseVisible((n) => {
      const box = this.changes.boxOf(n);
      if (box && (box[2] <= l || box[0] >= r || box[3] <= b || box[1] >= t || box[2] <= box[0])) { n.layers.disable(0); hidden.push(n); }
    });
    return hidden;
  }

  /** Raw pixels, top row first. Waits for the picture to be finished. */
  readPixels(): Uint8Array<ArrayBuffer> {
    const gl = this.gl.getContext();
    const { width, height } = this.canvas;
    this.gl.setRenderTarget(null);
    const raw = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    const out = new Uint8Array(raw.length);
    for (let y = 0; y < height; y++) out.set(raw.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
    return out;
  }

  dispose(): void {
    this.dropTargets();
    this.tiles.dispose();
    this.areas.dispose();
    this.shadowTarget?.dispose();
    this.gl.dispose();
  }

  /** Draws one step over the whole picture, or over one list of tiles. */
  private runPass(name: keyof MascotRenderer['passes'], target: THREE.WebGLRenderTarget | null, list?: number, tiles = this.tiles): void {
    this.screen.geometry = list === undefined ? this.triangle : tiles.list(list);
    this.screen.material = this.passes[name];
    this.screen.material.uniformsNeedUpdate = true;
    this.gl.setRenderTarget(target);
    this.gl.render(this.screenScene, this.screenCamera);
  }

  private readMarks({ width, height }: THREE.WebGLRenderTarget): Uint16Array {
    const gl = this.gl.getContext(), raw = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    const out = new Uint16Array(width * height);
    for (let i = 0; i < out.length; i++) out[i] = raw[i * 4]! + raw[i * 4 + 1]! * 256;
    return out;
  }

  /** "No line start known" everywhere. three.js has no way to say this for whole numbers. */
  private clearSeeds(target: THREE.WebGLRenderTarget): void {
    const gl = this.gl.getContext() as WebGL2RenderingContext;
    this.gl.setRenderTarget(target);
    gl.clearBufferuiv(gl.COLOR, 0, NOWHERE);
  }

  private dropTargets(): void {
    if (!this.targets) return;
    const { surfaces, edges, seeds, sums, marks } = this.targets;
    surfaces.depthTexture?.dispose();
    [surfaces, ...edges, ...seeds, ...sums, marks].forEach((t) => t.dispose());
    delete this.targets;
  }

  private targetsFor(w: number, h: number, width: number, height: number): NonNullable<MascotRenderer['targets']> {
    const key = `${w}x${h}x${width}`;
    if (this.targets?.key === key) return this.targets;
    this.dropTargets();
    const plain = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false } as const;
    const surfaces = new THREE.WebGLRenderTarget(w, h, {
      ...plain, count: 2, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType),
    });
    const flat = { ...plain, depthBuffer: false } as const;
    const seed = () => new THREE.WebGLRenderTarget(w, h, {
      ...flat, format: THREE.RGIntegerFormat, type: THREE.UnsignedShortType, internalFormat: 'RG16UI',
    });
    // Full floats: half floats round the sum and shift colours by a step or two.
    const sum = () => new THREE.WebGLRenderTarget(width, height, { ...flat, type: THREE.FloatType });
    const marks = new THREE.WebGLRenderTarget(Math.ceil(w / TILE), Math.ceil(h / TILE), flat);
    this.targets = { key, surfaces, edges: [new THREE.WebGLRenderTarget(w, h, flat), new THREE.WebGLRenderTarget(w, h, flat)], seeds: [seed(), seed()], sums: [sum(), sum()], marks };
    return this.targets;
  }

  /** Gives every surface a row in the lookup table and tells each mesh its row. */
  private assignRows(scene: THREE.Scene): { table: THREE.DataTexture; widest: number; longestDrop: number; widestTrim: number } {
    const rows = new Map<string, number>();
    const regions = new Map<string, number>();
    const objects = new Map<THREE.Object3D, number>();
    const data: number[] = Array<number>(TABLE_COLUMNS * 4).fill(0); // row 0 = empty background
    let widest = 0, longestDrop = 0, widestTrim = 0;

    const visit = (node: THREE.Object3D, owner: THREE.Object3D): void => {
      if (!node.visible) return;
      if (node.userData.drawnObject) owner = node;
      const { material } = node as THREE.Mesh;
      if (material instanceof Surface || material instanceof Ink) {
        const line: LineInfo = material.line;
        if (!objects.has(owner)) objects.set(owner, objects.size + 1);
        if (!regions.has(line.region)) regions.set(line.region, regions.size + 1);
        const object = objects.get(owner)!;
        const info = owner.userData.drawnObject as DrawnObject | undefined;
        if (!regions.has(`part ${line.part}`)) regions.set(`part ${line.part}`, regions.size + 1);
        const key = [object, line.region, line.part, line.seam, line.outline, line.edge, line.fold, line.crease, line.inside, line.ink, ...Object.values(line.tone)].join('|');
        let row = rows.get(key);
        if (row === undefined) {
          row = rows.size + 1;
          rows.set(key, row);
          const ink = hexToRgb(line.ink);
          data.push(object, regions.get(line.region)!, line.inside, regions.get(`part ${line.part}`)!);
          data.push(line.outline, line.edge, line.fold, line.crease, ink.x, ink.y, ink.z, line.seam);
          const { lit, light, shade, trim, drops, receives } = line.tone;
          data.push(...hexToRgb(lit).toArray(), trim, ...hexToRgb(light).toArray(), drops, ...hexToRgb(shade).toArray(), receives ? 1 : 0);
          longestDrop = Math.max(longestDrop, drops);
          widestTrim = Math.max(widestTrim, trim);
        }
        const { geometry } = node as THREE.Mesh;
        widest = Math.max(widest, line.outline, line.edge, line.fold, line.crease, line.seam, (geometry.userData.widest as number | undefined) ?? 0);
        const receives = material instanceof Surface && !info?.backdrop
          && material.options.receives !== false && material.options.shadowAt !== -1 ? 1 : 0;
        const region = regions.get(line.region)!;
        // `used` is this mesh's own material, or the shadow material while the shadow map is drawn.
        node.onBeforeRender = (_gl, _scene, _camera, _geometry, used) => {
          const { uniforms } = used as THREE.RawShaderMaterial;
          if (uniforms.uRow) uniforms.uRow.value = row;
          if (uniforms.uRegion) uniforms.uRegion.value = region;
          if (uniforms.uReceives) uniforms.uReceives.value = receives;
          (used as THREE.RawShaderMaterial).uniformsNeedUpdate = true;
        };
      } else if (material) {
        throw new Error(`"${node.name || node.type}" must use surface() or an ink line; other materials have no place in the look`);
      }
      node.children.forEach((c) => visit(c, owner));
    };
    visit(scene, scene);
    if (rows.size >= 65535) throw new Error('Too many different surfaces in one scene');

    const table = new THREE.DataTexture(new Float32Array(data), TABLE_COLUMNS, data.length / (TABLE_COLUMNS * 4), THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    return { table, widest, longestDrop, widestTrim };
  }

  private aimLight(): void {
    const above = THREE.MathUtils.degToRad(STYLE.lightAbove), left = THREE.MathUtils.degToRad(STYLE.lightLeft);
    frameUniforms.uLight.value.set(-Math.sin(left) * Math.cos(above), Math.sin(above), Math.cos(left) * Math.cos(above));
  }

  /** Lets a sleeve shade the arm and the chin shade the neck, in the same single shadow colour. */
  private drawShadowMap(scene: THREE.Scene, camera: THREE.Camera): void {
    const casters: THREE.Object3D[] = [];
    const box = new THREE.Box3();
    const visit = (node: THREE.Object3D): void => {
      if (!node.visible) return;
      const material = (node as THREE.Mesh).material;
      if (material) {
        if (material instanceof Surface && material.options.casts) {
          casters.push(node);
          const g = (node as THREE.Mesh).geometry;
          if (!g.boundingBox) g.computeBoundingBox();
          box.union(g.boundingBox!.clone().applyMatrix4(node.matrixWorld));
        }
      }
      node.children.forEach(visit);
    };
    visit(scene);
    frameUniforms.uShadowReach.value = 0;
    if (!casters.length) return;

    this.shadowTarget ??= new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.FloatType),
    });
    const ball = box.getBoundingSphere(new THREE.Sphere());
    const r = ball.radius + 0.02;
    const light = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, 2 * r + 0.02);
    const toLight = frameUniforms.uLight.value.clone().transformDirection(camera.matrixWorld);
    light.position.copy(ball.center).addScaledVector(toLight, r + 0.01);
    light.lookAt(ball.center);
    light.updateMatrixWorld(true);

    // Layers, not visibility: hiding a mesh would hide its children too.
    casters.forEach((c) => c.layers.enable(1));
    light.layers.set(1);
    const keep = scene.overrideMaterial;
    scene.overrideMaterial = this.shadowMaterial;
    this.gl.setRenderTarget(this.shadowTarget);
    this.gl.setClearColor(0x000000, 0);
    this.gl.clear();
    this.gl.render(scene, light);
    scene.overrideMaterial = keep;
    casters.forEach((c) => c.layers.disable(1));

    frameUniforms.uShadowMatrix.value
      .makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5)
      .multiply(light.projectionMatrix).multiply(light.matrixWorldInverse).multiply(camera.matrixWorld);
    frameUniforms.uShadowMap.value = this.shadowTarget.depthTexture;
    frameUniforms.uShadowRegions.value = this.shadowTarget.texture;
    frameUniforms.uShadowReach.value = STYLE.shadowReach / (light.far - light.near);
  }
}

/** Sub-pixel shifts, spread so that no two share a row or a column. They add up to zero. */
function shiftPattern(count: number): [number, number][] {
  const hop = count >= 8 ? 3 : 2;
  return Array.from({ length: count }, (_, i) => {
    const column = count === 4 ? [1, 3, 0, 2][i]! : count === 2 ? i : (i * hop) % count;
    return [(i + 0.5) / count - 0.5, (column + 0.5) / count - 0.5];
  });
}

/** Lists of tiles as one buffer of triangles in screen space. */
class Tiles {
  private geometry = new THREE.BufferGeometry();
  private room = 0;
  private lists: { start: number; count: number }[] = [];

  set(lists: readonly (readonly Run[])[], w: number, h: number): void {
    const need = lists.reduce((sum, l) => sum + l.length, 0) * 18;
    if (need > this.room) {
      this.geometry.dispose();
      this.geometry = new THREE.BufferGeometry();
      this.room = need * 2;
      this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.room), 3).setUsage(THREE.DynamicDrawUsage));
    }
    const at = this.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    let i = 0;
    this.lists = lists.map((list) => {
      const start = i / 3;
      for (const [x0, x1, y] of list) {
        const l = (2 * TILE * x0) / w - 1, r = (2 * TILE * x1) / w - 1, b = (2 * TILE * y) / h - 1, t = (2 * TILE * (y + 1)) / h - 1;
        for (const v of [l, b, 0, r, b, 0, r, t, 0, l, b, 0, r, t, 0, l, t, 0]) at!.array[i++] = v;
      }
      return { start, count: i / 3 - start };
    });
    if (!at || !need) return;
    at.clearUpdateRanges();
    at.addUpdateRange(0, need);
    at.needsUpdate = true;
  }

  /** Every list is the whole picture. */
  fill(lists: number): void { this.set(Array.from({ length: lists }, () => [[0, 1, 0]]), TILE, TILE); }

  list(i: number): THREE.BufferGeometry {
    const { start, count } = this.lists[i]!;
    this.geometry.setDrawRange(start, count);
    return this.geometry;
  }

  dispose(): void { this.geometry.dispose(); }
}
