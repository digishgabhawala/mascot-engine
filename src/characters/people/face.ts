import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface, type FaceState, type Side, type Surface, type ViewAngles } from '../../engine/kit.ts';
import { SurfaceProjector } from '../../shapes/index.ts';
import { ease, perVertex, ribbon, through, type P3 } from './form.ts';
import { lensPlate, onLens, slideAt, type Glasses } from './glasses.ts';
import { heavyJaw, type Head } from './head.ts';
import type { P2, Sheet } from './sheet.ts';
import { H, JOINT, PALETTE, fromFront, seat } from './size.ts';

const IRIS = { rx: 0.0107, ry: 0.0118, dy: 0.0002 };
/** Skin and beard as one surface to draw on. */
const together = (...parts: THREE.BufferGeometry[]): THREE.BufferGeometry =>
  mergeGeometries(parts.map((g) => { const own = new THREE.BufferGeometry().setIndex(g.index); for (const name of ['position', 'normal']) own.setAttribute(name, g.getAttribute(name)); return own; }));

/** How wide the near eye is at least in a turned head, as a share of its width from the front. */
const NEAR = through([[0, 1], [45, 0.96], [60, 0.86], [75, 0.72], [90, 0.60], [120, 0.42]]);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
/** The same, crowded towards both ends, for shapes with round ends. */
const rounded = (n: number) => steps(n).map((k) => -Math.cos(k * Math.PI));

/**
 * Everything drawn on the face that changes with the mood or the camera. Coordinates as seen from
 * the front. Whatever depends on the camera does so gradually: nothing appears or jumps when the
 * head turns.
 */
export class Face {
  readonly root = new THREE.Group();
  private readonly eyes: Record<Side, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private readonly on: SurfaceProjector;
  /** The lenses, for somebody with glasses: the eyes are drawn on these. */
  private readonly glass: Record<Side, SurfaceProjector> | undefined;
  private readonly sheet: Sheet;
  private readonly head: Head;
  private readonly eyeY: number;
  private readonly mouthY: number;
  private readonly line: Surface;
  private state: FaceState | undefined;
  private slide = 0;
  /** Without glasses: from a place across the drawn eye to the place across the face that is seen there. */
  private readonly seat: Record<Side, (x: number) => number> = { L: (x) => x, R: (x) => x };
  /** What is drawn on the far side of this line is drawn together, as the far half of a turned mouth is. */
  private squeeze = 0;
  private view: ViewAngles = { body: 0, head: 0, pitch: 0 };

  constructor(head: Head, sheet: Sheet, { glasses, beard }: { glasses?: Glasses | undefined; beard?: THREE.Mesh | undefined } = {}) {
    this.head = head;
    this.on = new SurfaceProjector(beard ? together(head.mesh.geometry, beard.geometry) : head.mesh.geometry);
    this.sheet = sheet;
    this.eyeY = fromFront(sheet.face.eye.y, 0.092);
    this.mouthY = fromFront(sheet.face.mouth, 0.095);
    this.line = head.mesh.material;
    if (!glasses || !sheet.glasses) return;
    const { lens, tint: color } = sheet.glasses, plates = { L: lensPlate(lens, 'L'), R: lensPlate(lens, 'R') };
    this.glass = { L: new SurfaceProjector(plates.L), R: new SurfaceProjector(plates.R) };
    const tint = surface({ color, region: 'glasses', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1, receives: false });
    for (const side of ['L', 'R'] as const) glasses.lens[side].add(new THREE.Mesh(plates[side], tint), this.eyes[side]);
  }

  /** Middle of the mouth on the face, in metres, before the head gets its scale. */
  get lips(): THREE.Vector3 { return this.on.point(0, (this.mouthY - JOINT.head[1]) * H)!.position; }

  set(state: FaceState): void { this.state = state; this.draw(); }
  look(view: ViewAngles): void {
    if (view.head === this.view.head) return;
    this.view = view;
    this.draw();
  }

  /** Across the face, in metres. An eye that is drawn on the skin is laid where it looks right from here. */
  private across(x: number, side?: Side): number {
    if (side && !this.glass) return this.seat[side](x) * H;
    return ((x * this.view.head < 0 ? x * (1 - this.squeeze) : x) + this.slide) * H;
  }

  private stroke(points: readonly P2[], width: number, taper: P2 = [0, 0], layer = 8, side?: Side, color?: string): void {
    if (width < 0.0004) return;
    const glass = side && this.glass?.[side];
    const mesh = (glass ?? this.on).stroke(points.map(([x, y]) => [this.across(x, side), (y - JOINT.head[1]) * H] as const), { host: this.line, width: width * H, taper, layer, ...(color ? { color } : {}) });
    if (!glass) this.head.turn(mesh.geometry, this.view.head);
    (glass ? this.eyes[side!] : this.root).add(mesh);
  }

  private patch(points: readonly P2[], color: string, layer: number, side?: Side): void {
    if (points.length < 3) return;
    const glass = side && this.glass?.[side], s = surface({ color, region: glass ? 'glasses' : 'head', edge: 'none', fold: 'none', shadowAt: -1, receives: false, layer });
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(this.across(x, side), (y - JOINT.head[1]) * H)));
    // On the side of a turned head a small step across the drawing is a long way over the cheek.
    const mesh = (glass ?? this.on).shape(shape, s, side && !glass ? { fineness: 0.0022 } : {});
    if (!glass) { heavyJaw(mesh.geometry); this.head.turn(mesh.geometry, this.view.head); }
    (glass ? this.eyes[side!] : this.root).add(mesh);
  }

  /** The area between two curves over the same x. */
  private between(xs: readonly number[], up: (x: number) => number, down: (x: number) => number, color: string, layer: number, side?: Side): void {
    const inside = xs.filter((x) => up(x) > down(x) + 1e-5);
    this.patch([...inside.map((x): P2 => [x, down(x)]), ...[...inside].reverse().map((x): P2 => [x, up(x)])], color, layer, side);
  }

  private draw(): void {
    if (!this.state) return;
    for (const group of [this.root, this.eyes.L, this.eyes.R]) {
      group.traverse((n) => { (n as THREE.Mesh).geometry?.dispose(); });
      group.clear();
    }
    this.shades();
    for (const side of ['L', 'R'] as const) { this.eye(side); this.brow(side); }
    this.lines(); // the eyes have their places now
    // A drawing cheat: past three quarters the mouth slides towards the viewer, as in the side drawings.
    this.slide = Math.sign(this.view.head) * ease(Math.abs(this.view.head), 34, 88) * 0.028 * (this.sheet.face.mouthWide ?? 1) ** 2;
    this.squeeze = this.state.mouth.kind === 'open' ? 0.50 * ease(Math.abs(this.view.head), 34, 74) : 0;
    this.mouth();
    this.slide = this.squeeze = 0;
    this.nose();
  }

  /** Drawn shadows that belong to the front of the face. */
  private shades(): void {
    const { head } = this.view;
    // A sliver of shade down the cheek on the light side; the other side gets it from the light.
    const thick = 0.0066 * ease(head, -20, -4) * (1 - ease(head, 12, 34)), { cheek: side } = this.sheet.face;
    if (side && thick > 0.0003) {
      const cheek = through(side);
      const ys = steps(14).map((k) => 0.744 + 0.068 * k);
      this.patch([...ys.map((y): P2 => [-cheek(y) * 0.985, y]), ...ys.map((y, i): P2 => [-cheek(y) * 0.985 + thick * Math.sin((Math.PI * i) / 14) ** 0.6, y]).reverse().slice(1, -1)], this.sheet.skin.shade, 1);
    }
  }

  /** Friendly lines round the eyes and beside the mouth. On the far side of a turned head they run out. */
  private lines(): void {
    const { lines } = this.sheet.face;
    if (lines) for (const m of [-1, 1] as const) for (const { at, width, eye } of lines.strokes) {
      const left = 1 - ease(-m * this.view.head, 22, 44);
      this.stroke(at.map(([x, y]): P2 => [m * x, fromFront(y, 0.09)]), width * left, [0.45, 0.45], 7, eye && !this.glass ? (m > 0 ? 'L' : 'R') : undefined, lines.color);
    }
  }

  private eye(side: Side): void {
    const state = this.state!, m = side === 'L' ? 1 : -1, EYE = this.sheet.face.eye;
    const open = side === 'L' ? state.lidL : state.lidR, brow = side === 'L' ? state.browL : state.browR;
    const wide = ease(open, 1.05, 1.45);
    const { w, cx } = this.glass ? this.behindGlass(side) : this.onSkin(side), h = EYE.h * (1 + 0.30 * wide), cy = this.eyeY;
    const thin = 0.35 + 0.65 * (w / EYE.w), irisWide = IRIS.rx * thin;
    if (w < 0.0045) return;
    const beam = state.mouth.kind === 'open' ? ease(state.mouth.curve, 0.004, 0.010) : 0; // a real smile lifts the cheeks
    const squeeze = ease(brow.tilt, 12, 20) * ease(-open, -0.80, -0.55);
    // Pointed towards its corners like an almond, and the outer corner higher or lower than the inner one.
    const full = (u: number) => h * (Math.max(0, 1 - Math.abs(u) ** 2.4) ** (0.60 + 0.30 * EYE.almond - 0.10 * wide) + EYE.slant * u);
    const lid = EYE.h * (2 * open - 1); // height of the upper lid above the middle of the eye
    const slant = -clamp(brow.tilt, -24, 24) * 0.00011; // an angry lid drops towards the nose, a tired one away from it
    const top = (u: number): number => (open >= 1 ? full(u) : Math.min(full(u), lid - EYE.h * 0.30 * u * u - slant * -u * m * m));
    const low = (u: number): number => -h * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - 0.10 * (1 - wide) * u * u) * (1 - 0.14 * EYE.almond) + EYE.slant * h * u + Math.max(beam, squeeze) * h * 0.38 * (1 - u * u);
    const at = (x: number) => clamp(((x - cx) * m) / w, -1, 1);
    const whiteTop = (x: number) => cy + top(at(x)), whiteLow = (x: number) => cy + low(at(x));
    const xs = (from: number, to: number, n = 40) => rounded(n).map((k) => cx + (from + to) / 2 + ((to - from) / 2) * k);
    if (open > 0.12) {
      this.between(xs(-w, w), whiteTop, whiteLow, PALETTE.white, 2, side);
      const ix = clamp(state.gaze[0], -w * 0.55, w * 0.55), iy = clamp(state.gaze[1] + IRIS.dy, -h * 0.42, h * 0.42);
      const disc = (rx: number, ry: number, dx: number, dy: number, color: string, layer: number) => {
        const x0 = cx + ix + dx, y0 = cy + iy + dy, arc = (x: number) => ry * Math.sqrt(Math.max(0, 1 - ((x - x0) / rx) ** 2));
        this.between(xs(ix + dx - rx, ix + dx + rx, 30), (x) => Math.min(y0 + arc(x), whiteTop(x)), (x) => Math.max(y0 - arc(x), whiteLow(x)), color, layer, side);
      };
      disc(irisWide, IRIS.ry, 0, 0, PALETTE.black, 3);
      // A thin warm crescent low in the iris, and two highlights.
      const bowl = (k: number) => (x: number) => cy + iy - IRIS.ry * k * Math.sqrt(Math.max(0, 1 - ((x - cx - ix) / (irisWide * 0.80)) ** 2));
      this.between(xs(ix - irisWide * 0.76, ix + irisWide * 0.76, 24), (x) => Math.min(bowl(0.56)(x) + 0.0002, whiteTop(x)), (x) => Math.max(bowl(0.84)(x), whiteLow(x)), this.sheet.face.iris, 4, side);
      const up = Math.min(0.0046, whiteTop(cx + ix - 0.0040 * thin) - cy - iy - 0.0042);
      if (up > -0.004) disc(0.0033 * thin, 0.0035, -0.0040 * thin, up, PALETTE.white, 5);
      disc(0.0013 * thin, 0.0013, 0.0042 * thin, -0.0040, PALETTE.white, 5);
    }
    // The lid itself, a shade darker, where it has come down.
    if (open < 0.98) this.between(xs(-w, w), (x) => cy + full(at(x)), whiteTop, this.sheet.face.lid, 2, side);
    // Upper lid: a pen arch that runs a little past the white on the outer side.
    const arch = steps(20).map((k): P2 => {
      const u = -0.98 + 2.13 * k, bound = Math.abs(u) < 0.985 ? u : 0.985 * Math.sign(u);
      const y = open > 0.12 ? top(bound) + (Math.abs(u) - Math.abs(bound)) * (u > 0 ? EYE.flick : -0.026) : -0.004 - 0.005 * (1 - u * u);
      return [cx + u * w * m, cy + y + 0.0010];
    });
    this.stroke(arch, EYE.lash * (1 - 0.55 * wide), [0.34, 0.14], 8, side);
    if (open < 0.98 && open > 0.12) this.stroke(steps(12).map((k): P2 => { const u = -0.80 + 1.62 * k; return [cx + u * w * m, cy + full(u) + 0.0022]; }), 0.0022, [0.4, 0.4], 8, side);
    // Lower lid: drawn when it matters, squinting, beaming or tired.
    const squint = open > 0.12 ? Math.max(beam, ease(-open, -0.93, -0.75)) : 0;
    this.stroke(steps(12).map((k): P2 => { const u = -0.72 + 1.5 * k; return [cx + u * w * m, cy + low(u) - 0.0008]; }), 0.0030 * squint, [0.35, 0.35], 8, side);
    const bag = ease(-open, -0.66, -0.50) * ease(-brow.tilt, 4, 12);
    this.stroke(steps(10).map((k): P2 => { const u = -0.62 + 1.1 * k; return [cx + u * w * m, cy + low(u) - 0.0046]; }), 0.0024 * bag, [0.4, 0.4], 8, side);
  }

  /** How wide an eye looks behind its lens, and where its middle is. The far eye stays on the face: it moves towards the nose and gets narrower as the cheek comes in. */
  private behindGlass(side: Side): { w: number; cx: number } {
    const EYE = this.sheet.face.eye, LENS = this.sheet.glasses!.lens, cheek = this.cheek(side), inner = 0.0245, room = cheek ? cheek(this.eyeY - LENS.y) - 0.0036 : Infinity;
    const w = Math.min(EYE.w, (room + inner) / 2);
    if (cheek) this.clearGlass(side, cheek);
    return { w, cx: Math.min(EYE.x, LENS.x + room - w) * (side === 'L' ? 1 : -1) };
  }

  /**
   * The same for somebody without glasses. The eye is drawn on the skin itself, as wide as an eye is
   * drawn from this angle, so nothing floats in front of the face: the near one never gets as narrow as
   * it would be, and the far one comes up to the nose and ends at the cheek.
   */
  private onSkin(side: Side): { w: number; cx: number } {
    const { x, w: whole } = this.sheet.face.eye, m = side === 'L' ? 1 : -1, turned = Math.abs(this.view.head), { of, at, low, high } = this.seen(m, this.eyeY);
    let inner: number, w: number;
    if (m * this.view.head >= 0) {
      inner = Math.max(of(x - whole), low + 0.0085 * ease(turned, 55, 88));
      w = Math.max((of(x + whole) - of(x - whole)) / 2, whole * NEAR(turned)) * (1 - ease(turned, 98, 118));
    } else {
      inner = of(x - whole + (0.0130 - x + whole) * ease(turned, 12, 40));
      w = Math.min((of(x + whole) - of(x - whole)) / 2 + 0.005 * ease(turned, 10, 30), (high - 0.0004 - inner) / 2);
    }
    this.seat[side] = (across) => m * at(inner + w + m * across - x);
    return { w, cx: m * x };
  }

  /**
   * The face at one height as it is seen from here, on one side of its middle: how far out a place appears
   * that lies `x` from the middle, the way back, and the nearest and furthest that can be seen.
   */
  private seen(m: 1 | -1, y: number): { of: (x: number) => number; at: (out: number) => number; low: number; high: number } {
    const angle = (this.view.head * Math.PI) / 180, cos = Math.cos(angle), sin = m * Math.sin(angle), xs: number[] = [], outs: number[] = [];
    for (let x = 0.004; x <= 0.0712; x += 0.0016) {
      const hit = this.on.point(m * x * H, (y - JOINT.head[1]) * H);
      if (hit) { xs.push(x); outs.push(x * cos - (hit.position.z / H) * sin); }
    }
    // What turns away from the viewer lies before the lowest of these on the near side and after the highest on the far one.
    const first = sin > 0 ? outs.indexOf(Math.min(...outs)) : 0, last = sin > 0 ? outs.length - 1 : outs.indexOf(Math.max(...outs));
    const between = (from: readonly number[], to: readonly number[], v: number): number => {
      let i = first;
      while (i < last - 1 && v > from[i + 1]!) i++;
      const a = from[i]!, b = from[i + 1] ?? a + 1, k = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return to[i]! + ((to[i + 1] ?? to[i]!) - to[i]!) * k;
    };
    return { of: (x) => between(xs, outs, x), at: (out) => between(outs, xs, out), low: outs[first]!, high: outs[last]! };
  }

  /** Where the far glass stands clear of the face one looks through it: clear glass, and the line of the cheek runs on behind it. */
  private clearGlass(side: Side, cheek: (v: number) => number): void {
    const LENS = this.sheet.glasses!.lens, m = side === 'L' ? 1 : -1, reach = LENS.rx - 0.0030, high = LENS.ry - 0.0030;
    const rim = (v: number) => reach * Math.sqrt(Math.max(0, 1 - (v / high) ** 2)), at = (o: number, v: number): P2 => [m * (LENS.x + o), LENS.y + v];
    const pen = 0.0080 * ease(reach - cheek(0), 0, 0.009);
    const beyond = rounded(30).map((k) => k * high * 0.998).filter((v) => cheek(v) < rim(v)), line = beyond.filter((v) => cheek(v) > -rim(v));
    if (beyond.length > 3) this.patch([...beyond.map((v) => at(Math.max(-rim(v), cheek(v)), v)), ...[...beyond].reverse().map((v) => at(rim(v), v))], PALETTE.glass, 6, side);
    if (line.length > 3) this.stroke(line.map((v) => at(cheek(v), v)), pen, [0, 0], 8, side);
  }

  /** From a place in the head to the same place on a lens that has turned with its hinge. */
  private onHinge(side: Side): (p: THREE.Vector3) => THREE.Vector3 {
    const lens = this.eyes[side].parent!, hinge = lens.parent!, middle = new THREE.Vector3(...JOINT.head);
    lens.updateMatrix();
    hinge.updateMatrix();
    return (p) => p.sub(middle).multiplyScalar(H).applyMatrix4(lens.matrix).applyMatrix4(hinge.matrix).divideScalar(H).add(middle);
  }

  /** On the lens of a turned head: how far out from its middle the edge of the face lies behind it, by height above the middle. Undefined on the near side. */
  private cheek(side: Side): ((v: number) => number) | undefined {
    const LENS = this.sheet.glasses!.lens, m = side === 'L' ? 1 : -1, angle = (this.view.head * Math.PI) / 180;
    if (-m * this.view.head < 3 || -m * this.view.head > 110) return undefined;
    const placed = this.onHinge(side), out = (p: THREE.Vector3) => m * (p.x * Math.cos(angle) - p.z * Math.sin(angle));
    const middle = out(placed(onLens(LENS, side, 0, 0))), rim = out(placed(onLens(LENS, side, m * LENS.rx, 0)));
    const reach = (v: number): number => {
      let most = -Infinity;
      for (let x = 0; x <= 0.072; x += 0.002) {
        const at = this.on.point(m * x * H, (LENS.y + v - JOINT.head[1]) * H);
        if (at) most = Math.max(most, out(at.position.clone().divideScalar(H)));
      }
      return most;
    };
    const known = through([-1, -0.6, -0.2, 0.2, 0.6, 1].map((k) => [k * LENS.ry, reach(k * LENS.ry)] as const));
    // In a head that has hardly turned the line would only double the frame, so there it stays out of the glass.
    const late = 0.022 * (1 - ease(Math.abs(this.view.head), 11, 26));
    return (v) => ((known(v) - middle) / Math.max(0.0005, rim - middle)) * LENS.rx + late;
  }

  /** How far from the middle, on one side, the turned face can be seen at this height. */
  private edge(m: 1 | -1, y: number): number {
    const angle = (this.view.head * Math.PI) / 180;
    let best = 0, most = -Infinity;
    for (let x = 0; x <= 0.072; x += 0.002) {
      const at = this.on.point(m * x * H, (y - JOINT.head[1]) * H);
      const out = at ? m * (at.position.x * Math.cos(angle) - at.position.z * Math.sin(angle)) : -Infinity;
      if (out > most) { most = out; best = x; }
    }
    return best;
  }

  /** Thick at the nose, running out to a point. The far one shortens, and turns to the viewer together with its lens. */
  private brow(side: Side): void {
    const m = side === 'L' ? 1 : -1, away = -m * this.view.head;
    const left = 1 - ease(away, 58, 69);
    if (left < 0.03) return;
    const { raise, tilt } = side === 'L' ? this.state!.browL : this.state!.browR;
    const { brow } = this.sheet.face, calm = through(brow.line);
    const slope = Math.tan((clamp(tilt, -45, 45) * Math.PI) / 180);
    const bend = ease(tilt, 14, 30) * 0.0035; // a hard frown becomes an S
    const arch = ease(-tilt, 6, 26) * 0.0030;
    // The far one keeps its shape and simply ends where the forehead turns out of sight.
    const first = brow.from + 0.012 * ease(-away, 55, 90), whole = brow.to - 0.020 * ease(-away, 15, 60), slide = slideAt(this.view.head);
    const last = away > 0 ? Math.min(whole, Math.max(first + 0.004, this.edge(m, 0.872) + Math.abs(slide) - 0.004)) : whole;
    const front = 1 - ease(Math.abs(this.view.head), 30, 70);
    const shape = (x: number) => { const u = (x - 0.040) / 0.026; return calm(x) + raise + (x - 0.040) * slope * 0.8 + bend * Math.sin(u * Math.PI * 0.9) + arch * (1 - u * u); };
    const pen = (path: P3[], part: number) => {
      const wide = through(brow.thick), out = new THREE.Vector3(Math.sin((this.view.head * Math.PI) / 180), 0.1, Math.cos((this.view.head * Math.PI) / 180));
      const b = ribbon({ path, width: (t) => wide(t * part) * left * (part < 0.98 ? 1 - 0.55 * ease(t, 0.55, 1) : 1), thick: (t) => 0.003 + 0.003 * Math.min(1, t * 8, (1 - t) * 3), out: () => out, segments: 34, sides: 14 });
      perVertex(b.geometry, 'lineScale', () => 0);
      const { color = PALETTE.black } = brow, black = surface({ color, shade: color, region: 'brow', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
      this.root.add(new THREE.Mesh(seat(b.geometry, JOINT.head), black));
    };
    if (!this.sheet.glasses) {
      // Painted on the forehead as it is seen from here; the far one ends where that turns out of sight.
      const turned = Math.abs(this.view.head), { of, at, low, high } = this.seen(m, fromFront(0.866, 0.09)), angle = (this.view.head * Math.PI) / 180;
      const from = away < 0 ? Math.max(of(brow.from), low + 0.007 * ease(turned, 55, 88)) : of(brow.from), to = away < 0 ? of(brow.to) : Math.min(of(brow.to), high - 0.0035);
      if (to - from < 0.006) return;
      const lift = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(0.004);
      pen(steps(9).map((k) => {
        const x = at(from + (to - from) * k), y = fromFront(shape(x), 0.09), on = this.on.point(x * m * H, (y - JOINT.head[1]) * H);
        return new THREE.Vector3(x * m, y, on ? on.position.z / H : 0).add(lift).toArray();
      }), (at(to) - brow.from) / (brow.to - brow.from));
      return;
    }
    const LENS = this.sheet.glasses.lens, rides = ease(-away, 58, 86), carried = this.onHinge(side);
    let before: readonly [number, number] | undefined;
    const path = steps(9).map((k) => {
      const x = first + (last - first) * k, y = fromFront(shape(x), 0.09), on = this.on.point((x * m + slide) * H, (y - JOINT.head[1]) * H);
      // On the face itself; a brow that sinks to the lid is drawn over the glass.
      // Where the forehead falls away to the temple it goes round no faster than this, also past the edge
      // that can be seen from the front, or its tip would jump as the head turns.
      const least = before ? before[1] - 2.0 * Math.abs(x - before[0]) : -1, z = Math.max(on ? on.position.z / H + 0.004 : -1, least);
      before = [x, z];
      const face = new THREE.Vector3(x * m + slide, y, Math.max(z, 0.1135 * ease(-raise, 0.004, 0.010) * front));
      // From the side the forehead shows no width to draw it on; there it keeps to the lens below it.
      return (rides > 0 ? face.lerp(carried(new THREE.Vector3((LENS.x + (k - 0.42) * 0.052) * m, y, 0.1090)), rides) : face).toArray();
    });
    pen(path, (last - first) / (whole - first));
  }

  private mouth(): void {
    const { mouth: { kind, width: plain, curve, open }, browL, browR } = this.state!, width = plain * (this.sheet.face.mouthWide ?? 1), y = this.mouthY, w = width / 2;
    const smile = ease(curve, 0.002, 0.007);
    // One brow up pulls the mouth to that side, and lifts its corner.
    const wry = clamp((browL.raise - browR.raise) / 0.020, -1, 1) * (1 - smile);
    const lift = 0.0030 * smile + 0.0050 * wry, shift = 0.0065 * wry;
    const bow = (u: number) => y - curve * (1 - u * u) + curve * 0.55 + lift * u * Math.abs(u);
    const at = (x: number) => clamp((x - shift) / w, -1, 1);
    const { lips } = this.sheet.face;
    if (kind === 'line') {
      if (lips) {
        const full = (u: number) => Math.max(0, 1 - (u / 0.90) ** 2), xs = rounded(36).map((u) => shift + u * w * 0.90), thin = 1 - 0.25 * smile;
        this.between(xs, (x) => bow(at(x)) + lips.upper * thin * full(at(x)) ** 0.75 * (1 - 0.34 * Math.exp(-((at(x) / 0.15) ** 2))), (x) => bow(at(x)) - lips.lower * thin * full(at(x)) ** 0.62, lips.color, 2);
      }
      // Turned away, the far end is out of sight: the line starts later, in the same bend.
      const { head } = this.view, cut = 0.62 * ease(Math.abs(head), 34, 74), from = head > 0 ? cut - 1 : -1, to = head < 0 ? 1 - cut : 1;
      this.stroke(steps(26).map((k): P2 => { const u = from + (to - from) * k; return [shift + u * w, bow(u)]; }), curve < -0.007 ? 0.0052 : 0.0046, [0.16, 0.10]);
      // Dimples: the corners of a smile turn up into a short stroke, those of a frown down.
      if (smile > 0.05) for (const s of [-1, 1]) {
        const k = smile * (s === 1 ? 1 : 0.7) * (1 - 0.45 * ease(s * head, 35, 85)) * (1 - ease(-s * head, 34, 50));
        if (k < 0.05) continue;
        this.stroke([[s * (w - 0.0040 * k), bow(s) + 0.0050 * k], [s * (w + 0.0006), bow(s) + 0.0014], [s * (w + 0.0024), bow(s) - 0.0030 * k]], 0.0036 * k, [0.45, 0.45]);
      } else if (curve < -0.006) for (const s of [-1, 1]) if (-s * head < 42) {
        this.stroke([[shift + s * (w + 0.0002), bow(s) + 0.0012], [shift + s * (w + 0.0018), bow(s) - 0.0034]], 0.0034, [0.3, 0.5]);
      }
      // Lower lip: a small dark crescent under a smile, a dab of shade otherwise.
      if (this.sheet.beard) return;
      const lip = y - 0.0118 - (lips?.lower ?? 0) * 0.5 - Math.max(0, curve) * 0.25 + Math.max(0, -curve) * 0.1, lw = 0.0095 + 0.0030 * smile;
      const xs = rounded(16).map((k) => shift * 0.8 + k * lw), hang = (x: number) => 1 - ((x - shift * 0.8) / lw) ** 2;
      this.between(xs, (x) => lip - 0.0018 * hang(x), (x) => lip - (0.0018 + 0.0036) * hang(x), smile > 0.3 && !lips ? PALETTE.black : this.sheet.skin.shade, 2);
      return;
    }
    if (Math.abs(curve) < 0.001 && open > width * 0.6) { this.gasp(y, w, open); return; }
    if (curve < 0) { this.grit(y, w, open, curve); return; }
    // A grin: teeth from corner to corner inside a black rim, and the tongue when the mouth is wide open.
    const h = open, upper = (x: number) => { const u = at(x); return y + 0.0062 - curve * 0.40 * (1 - u * u) + 0.0025 * u; };
    const lower = (x: number) => upper(x) - h * Math.max(0, 1 - at(x) ** 2) ** 0.60;
    const xs = (k: number) => rounded(44).map((u) => u * w * k), rim = 0.0036;
    this.between(xs(1), upper, lower, PALETTE.black, 2);
    const jaw = ease(h, 0.0295, 0.0345), bite = (x: number) => Math.max(lower(x) + rim, upper(x) - h * (1 - 0.52 * jaw));
    this.between(xs(0.955), (x) => upper(x) - rim * 0.85, bite, PALETTE.white, 3);
    if (jaw > 0.2) this.between(xs(0.60), (x) => lower(0) + rim * 0.6 + h * 0.34 * Math.sqrt(Math.max(0, 1 - (x / (w * 0.60)) ** 2)), (x) => lower(x) + rim * 0.8, PALETTE.tongue, 4);
    for (const s of [-1, 1]) this.stroke([[s * (w - 0.0052), upper(s * w) + 0.0062], [s * (w + 0.0008), upper(s * w) + 0.0024], [s * (w + 0.0038), upper(s * w) - 0.0032]], 0.0046, [0.4, 0.4]);
    this.stroke(steps(8).map((k): P2 => { const u = 2 * k - 1; return [u * 0.0110, lower(0) - 0.0092 + 0.0024 * u * u]; }), 0.0038, [0.4, 0.4]);
  }

  /** Round with surprise. */
  private gasp(y: number, w: number, open: number): void {
    const cy = y - 0.0075, h = open / 2, half = (x: number) => Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
    const top = (x: number) => cy + h * half(x), bottom = (x: number) => cy - h * half(x) * 1.04, xs = (k: number) => rounded(36).map((u) => u * w * k);
    this.between(xs(1), top, bottom, PALETTE.black, 2);
    this.between(xs(0.74), (x) => cy - h * 0.30 + h * 0.34 * Math.sqrt(Math.max(0, 1 - (x / (w * 0.74)) ** 2)), (x) => bottom(x) + 0.0034, PALETTE.tongue, 3);
    this.between(xs(0.70), (x) => top(x) - 0.0034, () => cy + h * 0.52, PALETTE.white, 3);
  }

  /** Clenched teeth, corners pulled down. */
  private grit(y: number, w: number, open: number, curve: number): void {
    const u = (x: number) => clamp(x / w, -1, 1), square = (x: number) => Math.max(0, 1 - Math.abs(u(x)) ** 5) ** 0.5;
    const mid = (x: number) => y - 0.002 - curve * (0.45 - u(x) ** 2), top = (x: number) => mid(x) + (open / 2) * square(x), bottom = (x: number) => mid(x) - (open / 2) * square(x);
    const xs = (k: number) => rounded(44).map((a) => a * w * k), rim = 0.0036;
    this.between(xs(1), top, bottom, PALETTE.black, 2);
    this.between(xs(0.93), (x) => top(x) - rim, (x) => bottom(x) + rim, PALETTE.white, 3);
    this.stroke(steps(20).map((k): P2 => { const x = (2 * k - 1) * w * 0.92; return [x, mid(x)]; }), 0.0022);
    for (const k of [-0.60, -0.20, 0.20, 0.60]) this.stroke([[k * w, top(k * w) - 0.002], [k * w, bottom(k * w) + 0.002]], 0.0018);
    for (const s of [-1, 1]) this.stroke([[s * (w + 0.0030), mid(s * w) + open * 0.55], [s * (w + 0.0052), mid(s * w)], [s * (w + 0.0040), mid(s * w) - open * 0.45]], 0.0034, [0.4, 0.4]);
  }

  private nose(): void {
    // A soft hook. The line up the far side lengthens as the head turns, until the nose stands
    // clear of the cheek and its own edge takes over.
    const { head } = this.view, { drawn: { wide, rise: tall, base: low } } = this.sheet.head.nose, turned = Math.abs(head), k = ease(head, -16, 10);
    const y = (seen: number) => fromFront(seen + low - 0.7888, 0.105);
    const fade = ease(turned, 28, 42); // the shape's own edge has taken over from here
    const slide = Math.sin((head * Math.PI) / 180) * 0.003;
    const half = (side: 1 | -1, reach: number): P2[] => steps(16).map((share): P2 => {
      // The wing towards the viewer opens out as the head turns: its line then stops at the end of the base.
      const s = share * (1 - 0.48 * ease(side * head, 22, 42));
      // Along the base, round the wing, and up the side.
      const a = s * Math.PI * 0.5 * 1.25, base = Math.min(1, s / 0.55), rise = Math.max(0, (s - 0.45) / 0.55);
      return [slide * (1 - rise) + side * wide * (0.0122 * Math.sin(Math.min(Math.PI / 2, a * 1.1)) + 0.0026 * Math.sin(Math.PI * rise) - 0.0030 * rise * reach), y(0.7888 + 0.0058 * base ** 3 + 0.0200 * tall * reach * rise ** 1.15)];
    });
    this.stroke([...half(-1, 0.12 + 0.88 * k * (1 - fade)).reverse(), ...half(1, 0.12 + 0.88 * (1 - k) * (1 - fade)).slice(1)], 0.0046 * (1 - ease(turned, 47, 58)), [0.30, 0.30]);
    // From the side the tip and the base are edges of the shape; what is left to draw is the wing.
    const near = head < 0 ? -1 : 1, wing = ease(turned, 47, 58);
    this.stroke([[near * wide * 0.0010, y(0.7893)], [near * wide * 0.0060, y(0.7885)], [near * wide * 0.0112, y(0.7898)]], 0.0044 * wing * (1 - ease(turned, 64, 73)), [0.10, 0.60]);
    this.stroke([[near * wide * 0.0128, y(0.7900)], [near * wide * 0.0168, y(0.7935)], [near * wide * 0.0178, y(0.7985)], [near * wide * 0.0160, y(0.8030)]], 0.0040 * wing, [0.30, 0.55]);
    const shade = 1 - ease(turned, 36, 56);
    if (shade > 0.05) this.between(rounded(18).map((u) => slide + u * 0.0125 * wide), (x) => y(0.7900) + 0.0040 * ((x - slide) / (0.0125 * wide)) ** 2, (x) => y(0.7900) + 0.0040 * ((x - slide) / (0.0125 * wide)) ** 2 - 0.0062 * shade * (1 - ((x - slide) / (0.0125 * wide)) ** 2), this.sheet.skin.shade, 1);

    // Creases between the brows.
    const { browL, browR } = this.state!, frown = ease(Math.max(Math.min(browL.tilt, browR.tilt) - 9, Math.max(browL.tilt, browR.tilt) - 20), 0, 10);
    for (const s of [-1, 1]) this.stroke([[s * 0.0052, fromFront(0.862, 0.1)], [s * 0.0036, fromFront(0.871, 0.1)], [s * 0.0050, fromFront(0.882, 0.1)]], 0.0032 * frown, [0.35, 0.55]);
  }
}
