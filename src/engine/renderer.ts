import * as THREE from 'three';
import {
  EDGE_FRAG, FINISH_FRAG, MAX_HALF_WIDTH, SCREEN_VERT, SEED_FRAG, SHADOW_FRAG, SHADOW_VERT, SPREAD_FRAG,
} from './shaders.ts';
import { STYLE } from './style.ts';
import { Ink, Surface, frameUniforms, hexToRgb, type LineInfo } from './surface.ts';

/** Everything needed for one picture. Built by `buildStage`, or by hand in a test. */
export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  width: number;
  height: number;
  background: string;
  /** Multiplies every pixel line width. */
  lineScale?: number;
}

export interface DrawnObject {
  name: string;
  /** Who owns the outline where two objects touch: mascot 3, prop 2, backdrop 1. */
  priority: number;
}

const SHADOW_SIZE = 2048;

export class MascotRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: THREE.WebGLRenderer;
  private readonly screen: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  private readonly screenScene = new THREE.Scene();
  private readonly screenCamera = new THREE.Camera();
  private readonly passes: Record<'edge' | 'seed' | 'spread' | 'finish', THREE.RawShaderMaterial>;
  private readonly shadowMaterial: THREE.RawShaderMaterial;
  private targets?: { key: string; surfaces: THREE.WebGLRenderTarget; edge: THREE.WebGLRenderTarget; seeds: THREE.WebGLRenderTarget[] };
  private shadowTarget?: THREE.WebGLRenderTarget;

  constructor(canvas?: HTMLCanvasElement) {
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
      uPxPerRef: { value: 1 }, uInside: { value: STYLE.outlineInside }, uStep: { value: 1 }, uSS: { value: 1 },
      uFoldStart: { value: STYLE.foldStart }, uFoldFull: { value: STYLE.foldFull }, uPixelAngle: { value: 1 },
      uCreaseStart: { value: (STYLE.creaseStart * Math.PI) / 180 }, uCreaseFull: { value: (STYLE.creaseFull * Math.PI) / 180 },
      uBackground: { value: new THREE.Vector3(1, 1, 1) },
    };
    const pass = (fragmentShader: string) => new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SCREEN_VERT, fragmentShader, uniforms: shared,
      depthTest: false, depthWrite: false,
    });
    this.passes = { edge: pass(EDGE_FRAG), seed: pass(SEED_FRAG), spread: pass(SPREAD_FRAG), finish: pass(FINISH_FRAG) };
    this.shadowMaterial = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, side: THREE.DoubleSide,
    });

    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.screen = new THREE.Mesh(triangle, this.passes.edge);
    this.screen.frustumCulled = false;
    this.screenScene.add(this.screen);
  }

  /** The graphics driver in use, for honest timing reports. */
  get driver(): string {
    const gl = this.gl.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  render(stage: Stage, supersample = STYLE.supersample): void {
    const { scene, camera, width, height } = stage;
    const limit = this.gl.capabilities.maxTextureSize;
    const ss = Math.max(1, Math.min(supersample, Math.floor(limit / Math.max(width, height))));
    const w = width * ss;
    const h = height * ss;
    const pxPerRef = (Math.min(width, height) / 1024) * ss * (stage.lineScale ?? 1);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    const { table, widest } = this.assignRows(scene);
    const { surfaces, edge, seeds } = this.targetsFor(w, h);
    frameUniforms.uPxPerRef.value = pxPerRef;
    frameUniforms.uViewportH.value = h;
    this.aimLight(camera);
    this.drawShadowMap(scene, camera);

    this.gl.setRenderTarget(surfaces);
    this.gl.setClearColor(0x000000, 0);
    this.gl.clear();
    this.gl.render(scene, camera);

    const u = this.passes.edge.uniforms;
    u.uId!.value = surfaces.textures[1];
    u.uDepth!.value = surfaces.depthTexture;
    u.uColorMap!.value = surfaces.textures[0];
    u.uEdge!.value = edge.texture;
    u.uTable!.value = table;
    u.uNear!.value = camera.near;
    u.uFar!.value = camera.far;
    u.uPxPerRef!.value = pxPerRef;
    u.uSS!.value = ss;
    u.uPixelAngle!.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h;
    (u.uBackground!.value as THREE.Vector3).copy(hexToRgb(stage.background));

    this.runPass('edge', edge);
    this.runPass('seed', seeds[0]!);
    // Steps halve down to 1, then one extra pass at 1 mends the few pixels flooding gets wrong.
    const reach = Math.max(2, Math.ceil(Math.min(widest * Math.max(0.5, 1 - STYLE.outlineInside), MAX_HALF_WIDTH * 2) * pxPerRef) + 1);
    let from = 0;
    const steps: number[] = [];
    for (let s = 2 ** (Math.ceil(Math.log2(reach)) - 1); s >= 1; s /= 2) steps.push(s);
    steps.push(1);
    for (const s of steps) {
      u.uSeeds!.value = seeds[from]!.texture;
      u.uStep!.value = s;
      this.runPass('spread', seeds[1 - from]!);
      from = 1 - from;
    }
    u.uSeeds!.value = seeds[from]!.texture;
    if (this.canvas.width !== width || this.canvas.height !== height) this.gl.setSize(width, height, false);
    this.runPass('finish', null);
    table.dispose();
  }

  /** Raw pixels, top row first. Waits for the picture to be finished. */
  readPixels(): Uint8Array {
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
    this.targets?.surfaces.dispose();
    this.targets?.edge.dispose();
    this.targets?.seeds.forEach((t) => t.dispose());
    this.shadowTarget?.dispose();
    this.gl.dispose();
  }

  private runPass(name: keyof MascotRenderer['passes'], target: THREE.WebGLRenderTarget | null): void {
    this.screen.material = this.passes[name];
    this.screen.material.uniformsNeedUpdate = true;
    this.gl.setRenderTarget(target);
    this.gl.render(this.screenScene, this.screenCamera);
  }

  private targetsFor(w: number, h: number): NonNullable<MascotRenderer['targets']> {
    const key = `${w}x${h}`;
    if (this.targets?.key === key) return this.targets;
    this.targets?.surfaces.dispose();
    this.targets?.edge.dispose();
    this.targets?.seeds.forEach((t) => t.dispose());
    const plain = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false } as const;
    const surfaces = new THREE.WebGLRenderTarget(w, h, {
      ...plain, count: 2, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType),
    });
    const flat = { ...plain, depthBuffer: false } as const;
    const seed = () => new THREE.WebGLRenderTarget(w, h, {
      ...flat, format: THREE.RGIntegerFormat, type: THREE.UnsignedShortType, internalFormat: 'RG16UI',
    });
    this.targets = { key, surfaces, edge: new THREE.WebGLRenderTarget(w, h, flat), seeds: [seed(), seed()] };
    return this.targets;
  }

  /** Gives every surface a row in the lookup table and tells each mesh its row. */
  private assignRows(scene: THREE.Scene): { table: THREE.DataTexture; widest: number } {
    const rows = new Map<string, number>();
    const regions = new Map<string, number>();
    const objects = new Map<THREE.Object3D, number>();
    const data: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // row 0 = empty background
    let widest = 0;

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
        const key = [object, line.region, line.outline, line.edge, line.fold, line.crease, line.ink].join('|');
        let row = rows.get(key);
        if (row === undefined) {
          row = rows.size + 1;
          rows.set(key, row);
          const ink = hexToRgb(line.ink);
          data.push(object, regions.get(line.region)!, (info?.priority ?? 2) + object * 1e-3, 0);
          data.push(line.outline, line.edge, line.fold, line.crease, ink.x, ink.y, ink.z, 0);
        }
        const width = (node as THREE.Mesh).geometry.userData.widest as number | undefined;
        // Widths given in metres depend on distance; assume the largest that can be stored.
        widest = Math.max(widest, line.outline, line.edge, line.fold, line.crease, width === undefined ? 0 : width < 0 ? MAX_HALF_WIDTH * 2 : width);
        const receives = info?.priority === 1 || material.uniforms.uReceives === undefined
          ? 0 : (material as Surface).options.receives === false ? 0 : 1;
        node.onBeforeRender = () => {
          material.uniforms.uRow!.value = row;
          if (material.uniforms.uReceives) material.uniforms.uReceives.value = receives;
          material.uniformsNeedUpdate = true;
        };
      } else if (material) {
        throw new Error(`"${node.name || node.type}" must use surface() or an ink line; other materials have no place in the look`);
      }
      node.children.forEach((c) => visit(c, owner));
    };
    visit(scene, scene);
    if (rows.size >= 65535) throw new Error('Too many different surfaces in one scene');

    const table = new THREE.DataTexture(new Float32Array(data), 3, data.length / 12, THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    return { table, widest };
  }

  /** The light turns with the camera around the vertical axis, so every angle is shaded alike. */
  private aimLight(camera: THREE.Camera): void {
    const forward = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const yaw = Math.atan2(-forward.x, -forward.z);
    frameUniforms.uLight.value.set(...STYLE.light).normalize()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
      .transformDirection(camera.matrixWorldInverse);
  }

  /** Lets the chin shade the neck and a sleeve shade the arm, in the same single shadow colour. */
  private drawShadowMap(scene: THREE.Scene, camera: THREE.Camera): void {
    const casters: THREE.Object3D[] = [];
    const hidden: THREE.Object3D[] = [];
    const box = new THREE.Box3();
    const visit = (node: THREE.Object3D): void => {
      if (!node.visible) return;
      const material = (node as THREE.Mesh).material;
      if (material) {
        const casts = material instanceof Surface && material.options.casts !== false && !material.options.layer
          && !material.transparent && !isBackdrop(node);
        if (casts) {
          casters.push(node);
          const g = (node as THREE.Mesh).geometry;
          if (!g.boundingBox) g.computeBoundingBox();
          box.union(g.boundingBox!.clone().applyMatrix4(node.matrixWorld));
        } else hidden.push(node);
      }
      node.children.forEach(visit);
    };
    visit(scene);
    frameUniforms.uShadowOn.value = 0;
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
    frameUniforms.uShadowOn.value = 1;
  }
}

function isBackdrop(node: THREE.Object3D | null): boolean {
  for (let n = node; n; n = n.parent) {
    const info = n.userData.drawnObject as DrawnObject | undefined;
    if (info) return info.priority === 1;
  }
  return false;
}
