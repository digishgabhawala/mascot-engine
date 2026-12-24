import * as THREE from 'three';
import { surface, type FaceState, type Side, type Surface, type ViewAngles } from '../../engine/kit.ts';
import { SurfaceProjector } from '../../shapes/index.ts';
import { perVertex, ribbon, through, type P3 } from './form.ts';
import { LENS, lensPlate } from './glasses.ts';
import { H, JOINT, PALETTE, fromFront, seat } from './size.ts';

type P2 = readonly [number, number];

const EYE = { x: 0.0361, y: fromFront(0.8375, 0.092), w: 0.0168, h: 0.0124 };
const IRIS = { rx: 0.0099, ry: 0.0112, dy: 0.0004 };
const MOUTH_Y = fromFront(0.7724, 0.095);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const ease = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Everything drawn on the face that changes with the mood or the camera. Coordinates as seen from the front. */
export class Face {
  readonly root = new THREE.Group();
  /** Clear glass, which never changes. */
  readonly plates = new THREE.Group();
  private readonly on: SurfaceProjector;
  private readonly glass: Record<Side, SurfaceProjector>;
  private readonly line: Surface;
  private state: FaceState | undefined;
  private slide = 0;
  private view: ViewAngles = { body: 0, head: 0, pitch: 0 };

  constructor(head: THREE.Mesh<THREE.BufferGeometry, Surface>) {
    this.on = new SurfaceProjector(head.geometry);
    const plates = { L: lensPlate('L'), R: lensPlate('R') };
    this.glass = { L: new SurfaceProjector(plates.L), R: new SurfaceProjector(plates.R) };
    const tint = surface({ color: PALETTE.lens, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1, receives: false });
    this.plates.add(new THREE.Mesh(plates.L, tint), new THREE.Mesh(plates.R, tint));
    this.line = head.material;
  }

  set(state: FaceState): void { this.state = state; this.draw(); }
  look(view: ViewAngles): void { this.view = view; this.draw(); }

  private stroke(points: readonly P2[], width: number, taper: P2 = [0, 0], layer = 8, on = this.on): void {
    this.root.add(on.stroke(points.map(([x, y]) => [(x + this.slide) * H, (y - JOINT.head[1]) * H] as const), { host: this.line, width: width * H, taper, layer }));
  }

  private patch(points: readonly P2[], color: string, layer: number, on = this.on): void {
    if (points.length < 3) return;
    const s = surface({ color, region: on === this.on ? 'head' : 'glasses', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer });
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2((x + this.slide) * H, (y - JOINT.head[1]) * H)));
    this.root.add(on.shape(shape, s));
  }

  private draw(): void {
    if (!this.state) return;
    this.root.traverse((n) => { (n as THREE.Mesh).geometry?.dispose(); });
    this.root.clear();
    this.shades();
    for (const side of ['L', 'R'] as const) { this.eye(side); this.brow(side); }
    // A drawing cheat: past three quarters the mouth slides a little towards the viewer, as in the side drawings.
    this.slide = Math.sign(this.view.head) * ease(Math.abs(this.view.head), 38, 75) * 0.016;
    this.mouth();
    this.slide = 0;
    this.nose();
  }

  /** Drawn shadows that belong to the front of the face. */
  private shades(): void {
    const turned = Math.abs(this.view.head);
    const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): P2[] => Array.from({ length: 25 }, (_, i) => {
      const a = ((from + ((to - from) * i) / 24) * Math.PI) / 180;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    });
    if (turned > 22) return;
    const slip = Math.sin((this.view.head * Math.PI) / 180) * -0.012; // the frame stands off the face
    for (const m of [-1, 1]) {
      const cx = LENS.x * m * 0.995 + slip, rx = LENS.rx + 0.002, ry = LENS.ry + 0.002;
      this.patch([...arc(cx, LENS.y, rx, ry, 195, 345), ...arc(cx, LENS.y - 0.0042, rx, ry, 345, 195)], PALETTE.skinShade, 1);
    }
    // A sliver of shade down the cheek on the light side; the other side gets it from the light.
    const cheek = [[-0.0660, 0.8180], [-0.0652, 0.8050], [-0.0622, 0.7900], [-0.0570, 0.7770], [-0.0505, 0.7650], [-0.0430, 0.7560]] as const;
    if (this.view.head > -8) this.patch([...cheek.map(([x, v]): P2 => [x * 0.955, v]), ...cheek.map(([x, v], i): P2 => [x * 0.955 + 0.0072 * Math.sin((Math.PI * i) / 5) ** 0.7, v + 0.001]).reverse().slice(1, -1)], PALETTE.skinShade, 1);
    const y = fromFront(0.7900, 0.1);
    this.patch([[-0.0115, y + 0.004], [-0.006, y + 0.0005], [0, y - 0.0004], [0.006, y + 0.001], [0.0118, y + 0.0055], [0.0085, y - 0.0012], [0.003, y - 0.0048], [-0.003, y - 0.0048], [-0.0085, y - 0.002]], PALETTE.skinShade, 1);
  }

  private eye(side: Side): void {
    const state = this.state!, m = side === 'L' ? 1 : -1, glass = this.glass[side];
    const open = side === 'L' ? state.lidL : state.lidR;
    const wide = ease(open, 1.05, 1.45);
    const w = EYE.w, h = EYE.h * (1 + 0.36 * wide);
    const cx = EYE.x * m, cy = EYE.y;
    const lid = -EYE.h + 2 * EYE.h * open; // height of the upper lid above the eye's middle
    const top = (u: number): number => {
      const full = h * (1 - Math.abs(u) ** 2.3) ** (0.62 - 0.12 * wide);
      return open >= 1 ? full : Math.min(full, lid - EYE.h * 0.32 * u * u);
    };
    const low = (u: number): number => -h * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - 0.10 * (1 - wide) * u * u);
    const area = (from: number, to: number, up: (x: number) => number, down: (x: number) => number, steps = 36): P2[] => {
      const xs = Array.from({ length: steps + 1 }, (_, i) => from + (to - from) * (0.5 - 0.5 * Math.cos((i / steps) * Math.PI)));
      const inside = xs.filter((x) => up(x) > down(x) + 1e-5);
      return [...inside.map((x) => [cx + x, cy + down(x)] as const), ...inside.reverse().map((x) => [cx + x, cy + up(x)] as const)];
    };
    const whiteTop = (x: number) => top(clamp(x / w, -1, 1)), whiteLow = (x: number) => low(clamp(x / w, -1, 1));
    if (open > 0.12) {
      this.patch(area(-w, w, whiteTop, whiteLow), PALETTE.white, 2, glass);
      const ix = clamp(state.gaze[0], -w * 0.62, w * 0.62), iy = clamp(state.gaze[1] + IRIS.dy, -h * 0.5, h * 0.5);
      const disc = (rx: number, ry: number, dx = 0, dy = 0) => {
        const x0 = ix + dx, y0 = iy + dy, arc = (x: number) => ry * Math.sqrt(Math.max(0, 1 - ((x - x0) / rx) ** 2));
        return area(x0 - rx, x0 + rx, (x) => Math.min(y0 + arc(x), whiteTop(x)), (x) => Math.max(y0 - arc(x), whiteLow(x)));
      };
      this.patch(disc(IRIS.rx, IRIS.ry), PALETTE.black, 3, glass);
      // Brown crescent in the lower half.
      const { rx, ry } = IRIS, bowl = (k: number) => (x: number) => iy - ry * k * Math.sqrt(Math.max(0, 1 - ((x - ix) / (rx * 0.8)) ** 2));
      this.patch(area(ix - rx * 0.72, ix + rx * 0.72, (x) => Math.min(bowl(0.34)(x) + 0.0004, whiteTop(x)), (x) => Math.max(bowl(0.80)(x), whiteLow(x)), 20), PALETTE.iris, 4, glass);
      // The highlight stays clear of the lid.
      const up = Math.min(0.0046, whiteTop(ix - 0.0041) - iy - 0.0040);
      if (up > -0.003) this.patch(disc(0.0030, 0.0030, -0.0041, up), PALETTE.white, 5, glass);
    }
    // Upper lid: a pen arch that runs a little past the white on the outer side.
    if (wide < 0.6) {
      const inner = -0.98, outer = 1.13;
      const arch = Array.from({ length: 15 }, (_, i): P2 => {
        const u = inner + ((outer - inner) * i) / 14;
        const y = open > 0.12 ? (Math.abs(u) < 0.985 ? top(u) : top(0.985) - (Math.abs(u) - 0.985) * 0.028) : -0.004 - 0.004 * (1 - u * u);
        return [cx + u * w * m, cy + y + 0.0008];
      });
      this.stroke(arch, 0.0046 * (1 - wide), [0.3, 0.16], 8, glass);
    }
    const tilt = (side === 'L' ? state.browL : state.browR).tilt;
    if (open > 0.12 && open < 0.98 && tilt > -8 && (open < 0.6 || tilt > 8)) {
      this.stroke(Array.from({ length: 9 }, (_, i): P2 => { const u = -0.75 + (1.5 * i) / 8; return [cx + u * w * m, cy + low(u) - 0.0006]; }), 0.0024, [0.35, 0.35], 8, glass);
    }
    // Light on the far glass where it stands clear of the face.
    const away = -m * this.view.head;
    if (away > 24) {
      const k = ease(away, 24, 62), x0 = LENS.x * m, reach = 0.0235, high = 0.0212;
      const at = (a: number, r: number): P2 => [x0 + m * Math.cos(a) * reach * r, LENS.y + Math.sin(a) * high * r];
      const rim = Array.from({ length: 21 }, (_, i) => at(-1.15 + (2.3 * i) / 20, 1));
      const inner = Array.from({ length: 21 }, (_, i): P2 => { const a = 1.15 - (2.3 * i) / 20; return [x0 + m * (Math.cos(1.15) * reach + (Math.cos(a) - Math.cos(1.15)) * reach * (1 - 1.15 * k)), LENS.y + Math.sin(a) * high]; });
      this.patch([...rim, ...inner.slice(1, -1)], PALETTE.white, 6, glass);
    }
  }

  private brow(side: Side): void {
    const m = side === 'L' ? 1 : -1;
    if (-m * this.view.head > 62) return; // behind the far frame; only crumbs of it would show
    const { raise, tilt } = side === 'L' ? this.state!.browL : this.state!.browR;
    const calm = through([[0.0140, 0.8660], [0.022, 0.8672], [0.034, 0.8676], [0.045, 0.8652], [0.056, 0.8606], [0.066, 0.8545]]);
    const slope = Math.tan((clamp(tilt, -45, 45) * Math.PI) / 180);
    const bend = ease(tilt, 18, 32) * 0.0035; // a hard frown becomes an S
    const arch = ease(-tilt, 8, 28) * 0.0025;
    const xs = [0.0140, 0.020, 0.027, 0.035, 0.043, 0.051, 0.059, 0.066];
    const depth = through([[0.014, 0.1000], [0.035, 0.0985], [0.066, 0.0890]]);
    const path = xs.map((x): P3 => {
      const u = (x - 0.040) / 0.026;
      const seen = calm(x) + raise + (x - 0.040) * slope * 0.8 + bend * Math.sin(u * Math.PI * 0.9) + arch * (1 - u * u);
      // A brow that sinks to the lid is drawn over the glass, as in `skeptical`.
      return [x * m, fromFront(seen, 0.1), depth(x) + 0.016 * ease(-raise, 0.006, 0.014)];
    });
    const thin = 1 - 0.25 * ease(-tilt, 8, 26);
    const wide = through([[0, 0.0098], [0.05, 0.0122], [0.35, 0.0128], [0.62, 0.0112], [0.85, 0.0068], [1, 0.0026]]);
    const b = ribbon({ path, width: (t) => wide(t) * thin, thick: (t) => 0.004 + 0.008 * Math.min(1, t * 8, (1 - t) * 3), out: () => new THREE.Vector3(0, 0, 1), segments: 30, sides: 16 });
    perVertex(b.geometry, 'lineScale', () => 0);
    const black = surface({ color: PALETTE.black, shade: PALETTE.black, region: 'brow', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
    this.root.add(new THREE.Mesh(seat(b.geometry, JOINT.head), black));
  }

  private mouth(): void {
    const { kind, width, curve, open } = this.state!.mouth, y = MOUTH_Y, w = width / 2;
    const smile = ease(curve, 0.002, 0.006);
    const lift = 0.003 * smile; // his left end is a little higher: the lopsided smile
    const bow = (u: number) => y - curve * (1 - u * u) + curve * 0.55 + lift * u * Math.abs(u);
    if (kind === 'line') {
      this.stroke(Array.from({ length: 13 }, (_, i): P2 => { const u = -1 + i / 6; return [u * w, bow(u)]; }), curve < -0.009 ? 0.0046 : 0.0040, [0.10, 0.05]);
      if (smile > 0.3) this.stroke([[w - 0.0035, bow(1) + 0.0042], [w + 0.0004, bow(1) + 0.0010], [w + 0.0020, bow(1) - 0.0030]], 0.0030, [0.4, 0.4]);
      else if (curve >= 0) this.stroke([[w - 0.0004, bow(1) + 0.0022], [w + 0.0012, bow(1) - 0.0014]], 0.0030, [0.3, 0.5]);
      // Lower lip: a black crescent under a smile, only a soft dab otherwise.
      const lip = curve < -0.002 ? y - 0.0105 : y - 0.0132, lw = smile > 0.3 ? 0.0128 : 0.0095;
      const mark = Array.from({ length: 11 }, (_, i): P2 => { const u = -1 + i / 5; return [u * lw, lip + 0.0022 * u * u]; });
      const under = mark.map(([x, v]): P2 => [x, v - 0.0052 * (1 - (x / lw) ** 2)]).reverse();
      this.patch([...mark, ...under.slice(1, -1)], smile > 0.3 ? PALETTE.black : PALETTE.skinShade, 2);
    } else {
      const round = Math.abs(curve) < 0.001 && open > width * 0.6;
      const h = open, cy = round ? y - 0.009 : y;
      const upper = (u: number) => (round ? cy + (h / 2) * Math.sqrt(1 - u * u) : cy + curve * 0.35 + (curve * 0.35) * u * u * (curve > 0 ? 1 : -1) + 0.0035 * u * smile);
      const lower = (u: number) => (round ? cy - (h / 2) * Math.sqrt(1 - u * u) : upper(u) - h * (1 - u * u) ** 0.62);
      const us = Array.from({ length: 33 }, (_, i) => -Math.cos((i / 32) * Math.PI));
      const outline = (k: number): P2[] => [...us.map((u): P2 => [u * w * k, lower(u)]), ...us.slice(1, -1).reverse().map((u): P2 => [u * w * k, upper(u)])];
      this.patch(outline(1), PALETTE.black, 2);
      if (round) {
        const tongue = us.map((u): P2 => [u * 0.0118, Math.max(lower(u * 0.62) + 0.003, cy - h * 0.40 + 0) + 0]);
        this.patch([...tongue, ...us.slice(1, -1).reverse().map((u): P2 => [u * 0.0118, cy - h * 0.40 + 0.0095 * Math.sqrt(1 - u * u)])], PALETTE.tongue, 3);
        this.patch([...us.map((u): P2 => [u * w * 0.62, cy + h * 0.29]), ...us.slice(1, -1).reverse().map((u): P2 => [u * w * 0.62, Math.min(cy + h * 0.29 + 0.0055 * Math.sqrt(1 - u * u), upper(u * 0.62) - 0.003)])], PALETTE.white, 3);
      } else {
        // One plain band of teeth, inside a rim of line.
        const rim = 0.0034;
        const teeth = us.map((u) => u * 0.955).map((u): [number, number, number] => [u * w, Math.max(lower(u) + rim, upper(u) - h * 0.72), upper(u) - rim * 0.75]).filter(([, a, b]) => b > a + 1e-4);
        this.patch([...teeth.map(([x, a]): P2 => [x, a]), ...teeth.reverse().map(([x, , b]): P2 => [x, b])], PALETTE.white, 3);
        for (const s of [-1, 1]) this.stroke([[s * (w - 0.0045), upper(s) + 0.0056], [s * (w + 0.0008), upper(s) + 0.0024], [s * (w + 0.0034), upper(s) - 0.0026]], 0.0040, [0.35, 0.35]);
        this.stroke([[-0.0105, lower(0) - 0.0072], [-0.005, lower(0) - 0.0090], [0, lower(0) - 0.0095], [0.005, lower(0) - 0.0090], [0.0105, lower(0) - 0.0072]], 0.0034, [0.4, 0.4]);
      }
    }
  }

  private nose(): void {
    // The line runs down the far side. Once the nose stands clear of the cheek its own edge makes the
    // line, and only the hook under the tip is left to draw.
    const turned = Math.abs(this.view.head), way = this.view.head < -5 ? 1 : -1;
    const at = (x: number, seen: number): P2 => [x * -way, fromFront(seen, 0.105)];
    if (turned < 32) this.stroke([at(-0.0085, 0.8265), at(-0.0115, 0.815), at(-0.0142, 0.8025), at(-0.0125, 0.7945), at(-0.006, 0.7900), at(0.001, 0.7893), at(0.0065, 0.7920), at(0.0112, 0.7962)], 0.0044, [0.35, 0.12]);
    else this.stroke([at(-0.010, 0.7945), at(-0.004, 0.7903), at(0.002, 0.7895), at(0.0085, 0.7925)], 0.0040, [0.1, 0.3]);
    this.stroke([at(0.0128, 0.8050), at(0.0148, 0.8010), at(0.0130, 0.7965)], 0.0030, [0.45, 0.45]);
    const frown = Math.min(this.state!.browL.tilt, this.state!.browR.tilt) > 10 || Math.max(this.state!.browL.tilt, this.state!.browR.tilt) > 26;
    if (frown) for (const [x, y, dx] of [[-0.0045, 0.874, 0.0014], [0.0045, 0.875, -0.0014]] as const) {
      this.stroke([[x, fromFront(y - 0.009, 0.1)], [x + dx, fromFront(y, 0.1)], [x + dx * 0.2, fromFront(y + 0.009, 0.1)]], 0.0026, [0.4, 0.5]);
    }
  }
}
