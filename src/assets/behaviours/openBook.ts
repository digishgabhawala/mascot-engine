import * as THREE from 'three';
import { paintShadow, z, type HandAt, type Surface } from '../../engine/kit.ts';
import { ACCENT } from '../../drawings/index.ts';
import { SurfaceProjector, ellipse, extrude, lathe, mirrored, tube } from '../../shapes/index.ts';
import { decal, dim, group, lit, mesh, pen, put, swash, tint, type P2 } from '../finish.ts';
import { TONE, footShadow, mix, plate, solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';
import { reveal } from './writing.ts';

const EDGE = '#b7a684';

export default behaviour({
  says: 'An open book whose page turns, or a notebook with a sketch that draws itself. It can lie in both hands.',
  settings: z.strictObject({
    /** Names of two looks. */
    cover: z.string(), paper: z.string(),
    notebook: z.boolean(), held: z.boolean(), pen: z.enum(['lying', 'writing', 'none']),
    /** 0 = the page lies on the right, 1 = on the left, and how much of the sketch is there. */
    turn: z.number(), drawn: z.number(),
  }),
  looks: ['cover', 'paper'],
  parts: ['body', 'right', 'left', 'pen'],
  create({ cover: binding, paper: leaves, notebook: note, held, pen: pencil, turn, drawn }, { look }) {
    const root = new THREE.Group(), body = new THREE.Group(), cover = look(binding), paper = look(leaves), color = cover.options.color;
    root.add(body);
    // Each half is built as a page seen from the front (x across, y up the page, z out of it) and then laid down.
    const w = 0.205, d = 0.285, over = note ? 0.004 : 0.010, thick = 0.011;
    const height = note ? (x: number) => thick + 0.009 + 0.004 * Math.sin(Math.min(1, x / 0.05) * Math.PI / 2) : pageCurve(thick);
    const across = Array.from({ length: 25 }, (_, i) => (w * i) / 24);
    const block = paintShadow(extrude(new THREE.Shape([[0.001, thick - 0.002], [w + 0.003, thick - 0.002], ...across.toReversed().map((x) => [Math.max(0.001, x), height(x)] as P2)].map(([x, y]) => new THREE.Vector2(x, y))), d).rotateX(Math.PI / 2),
      (_, n) => (n.z < 0.35 ? 1 : 0)); // the cut edges of the pages are darker than the page itself
    const board = extrude(plate(w + over, d + over * 2, note ? 0.022 : 0.010), thick, 0.002).translate((w + over) / 2, 0, thick / 2 - 0.001);

    const halves = ([1, -1] as const).map((s) => {
      const half = new THREE.Group(), pages = s > 0 ? block : mirrored(block), face = new SurfaceProjector(pages), out = (y: number, share: number): THREE.Object3D =>
        // Lines between the leaves, on the cut edge below and beside the page.
        pen(paper, across.filter((x) => x > 0.004).map((x) => [s * x, y, thick + (height(x) - thick) * share] as const), { out: [0, Math.sign(y), 0], width: 0.0034, color: EDGE, taper: [0.15, 0.45] });
      half.add(mesh(s > 0 ? board : mirrored(board), cover), mesh(pages, paper));
      for (const share of note ? [0.5] : [0.30, 0.62]) half.add(out(-d / 2, share), out(d / 2, share));
      for (const end of [-1, 1]) half.add(pen(paper, across.map((x) => [s * Math.max(0.002, x), (end * d) / 2, height(x)] as const), { width: 0.0045, taper: [0, 0.02] }));
      half.add(pen(paper, [[s * w, -d / 2, height(w)], [s * w, d / 2, height(w)]], { width: 0.0045, taper: [0, 0] }));
      if (!note) {
        // The page dips into the fold: a long soft shadow, fuller at the reader's end.
        half.add(face.shape(swash([[s * 0.011, -d / 2 + 0.006], [s * 0.016, -0.03], [s * 0.009, d / 2 - 0.006]], 0.020, { peak: 0.35 }), dim(paper)));
        const grey = '#cdc2ab', rows = 9;
        for (let i = 0; i < rows; i++) {
          const y = d / 2 - 0.045 - i * 0.0245, short = (s > 0 && i === rows - 1) || (s < 0 && i === 3), from = 0.045, to = short ? 0.115 : 0.178 - ((i * 7) % 3) * 0.006;
          if (s < 0 && i > 3 && i < 8) continue; // room for the picture
          const a = s > 0 ? from : -to - 0.008 + (short ? -0.055 : 0), b = s > 0 ? to : -from - (short ? 0.055 : 0);
          half.add(face.shape(plate(b - a, 0.0052, 0.0026), tint(paper, grey, 2), { at: [(a + b) / 2, y] }));
        }
        if (s < 0) {
          const px = -0.113, py = -0.048;
          half.add(face.shape(plate(0.140, 0.088, 0.006), tint(paper, mix(TONE.blue[0], '#ffffff', 0.62), 2), { at: [px, py] }));
          half.add(face.shape(ellipse(0.013), tint(paper, ACCENT.yellow, 3), { at: [px + 0.034, py + 0.016] }));
          half.add(face.shape(new THREE.Shape([[-0.070, -0.044], [0.070, -0.044], [0.070, -0.020], [0.032, 0.004], [0.008, -0.016], [-0.026, 0.020], [-0.070, -0.014]].map(([x, y]) => new THREE.Vector2(x, y))), tint(paper, mix(TONE.blue[0], '#ffffff', 0.18), 3), { at: [px, py] }));
        }
      } else for (let i = 0; i < 8; i++) half.add(face.stroke([[s * 0.036, d / 2 - 0.040 - i * 0.030], [s * (w - 0.012), d / 2 - 0.040 - i * 0.030]], { host: paper, color: '#cfe0ea', width: 0.0028, layer: 1 }));
      // Outside, seen when somebody reads: a frame and a round mark on the front, plain bands at the back.
      const back = put(new THREE.Group(), [s * (w + over) / 2, 0, -0.0012], [0, 180, 0]), gold = tint(cover, mix(color, '#ffe2a0', 0.62));
      if (!note) {
        const rim = plate(w - 0.030, d - 0.020, 0.008), hole = new THREE.Path(plate(w - 0.040, d - 0.030, 0.005).getPoints(4));
        rim.holes.push(hole);
        back.add(decal(rim, gold));
        if (s < 0) back.add(decal(diamond(0.042, 0.058), gold), decal(diamond(0.024, 0.034), tint(cover, color, 2)));
        back.add(decal(swash([[-s * 0.088, 0.11], [-s * 0.092, 0], [-s * 0.088, -0.11]], 0.012), lit(cover, 0.3)));
      }
      half.add(back);
      const hinge = group(half);
      hinge.rotation.x = -Math.PI / 2;
      const arm = group(hinge); // tilts up when the book is held
      body.add(arm);
      return { arm, half, face, side: s };
    });

    if (note) {
      const wire = solidOf('steel', 'wire', { outline: 0.0055, edge: 0.0036, inside: 0.1 });
      for (let i = 0; i < 7; i++) {
        const at = (d / 2 - 0.026) * (1 - i / 3);
        body.add(mesh(tube(Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI * 1.06 - 0.09; return [0.016 * Math.cos(a), thick + 0.007 + 0.013 * Math.sin(a), at] as const; }), 0.0036, { sides: 10 }), wire));
      }
    } else {
      // Rounded back, with two raised bands.
      const back = extrude(new THREE.Shape([[-0.016, thick - 0.001], [-0.013, 0.001], [0.013, 0.001], [0.016, thick - 0.001]].map(([x, y]) => new THREE.Vector2(x, y))), d + over * 2, 0.001);
      body.add(mesh(back, cover));
      const ribbon = solidOf('yellow', 'ribbon', { outline: 0.007, edge: 0.0045, inside: 0.2 });
      body.add(mesh(tube([[0.004, 0.020, d / 2 - 0.05], [0.005, 0.019, d / 2 + 0.002], [0.010, 0.006, d / 2 + 0.018], [0.018, 0.005, d / 2 + 0.036]], 0.0042, { sides: 8 }), ribbon));
    }

    // One leaf on its way over. It bends, because the hand pulls it by the corner.
    const leaf = mesh(new THREE.BufferGeometry(), solidOf([paper.options.color, paper.options.shade!], 'leaf', { outline: 0.0115, edge: 0.006, fold: 0.006, inside: 0.2, shadowAt: -1 })), under = mesh(leaf.geometry, dim(leaf.material as Surface));
    body.add(leaf, under);
    const showLeaf = (share: number): void => {
      leaf.visible = under.visible = !note && share > 0.004 && share < 0.996;
      leaf.geometry.dispose();
      under.geometry.dispose();
      leaf.geometry = new THREE.BufferGeometry();
      under.geometry = new THREE.BufferGeometry();
      if (!leaf.visible) { for (const m of [leaf, under]) m.geometry.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); return; }
      const n = 22, p: number[] = [], index: number[] = [], angle = Math.PI * (0.04 + 0.92 * share), bend = 0.95 * Math.sin(Math.PI * share), line: [number, number][] = [];
      let x = 0, y = thick + 0.014;
      for (let i = 0; i <= n; i++) {
        line.push([x, y]);
        p.push(x, y, -d / 2 + 0.003, x, y, d / 2 - 0.003);
        if (i) { const c = i * 2; index.push(c - 2, c - 1, c, c, c - 1, c + 1); }
        const a = angle + bend * (0.55 - (1.35 * i) / n); // stands at the fold, and hangs over at the free end
        x += (Math.cos(a) * w) / n;
        y += (Math.sin(a) * w) / n;
      }
      leaf.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      leaf.geometry.setIndex(index);
      leaf.geometry.computeVertexNormals();
      // Shadow in the hollow of the bend, near the fold, on both sides of the leaf.
      const shadow: number[] = [];
      const m = 13, z0 = d / 2 - 0.003, far = (k: number) => z0 - 2 * z0 * Math.sqrt(Math.max(0, 1 - (k / m) ** 1.5));
      for (let i = 0; i < m; i++) {
        const [x0, y0] = line[i]!, [x1, y1] = line[i + 1]!, q = [[x0, y0, far(i)], [x0, y0, z0], [x1, y1, far(i + 1)], [x1, y1, z0]] as const;
        for (const k of [0, 1, 2, 2, 1, 3, 0, 2, 1, 2, 3, 1]) shadow.push(...q[k]!);
      }
      under.geometry.setAttribute('position', new THREE.Float32BufferAttribute(shadow, 3));
      under.geometry.computeVertexNormals();
    };

    const tray = halves[0]!.half, tool = new THREE.Group(); // the reader's right page
    let showSketch = (_share: number): void => {};
    if (note) {
      const { face } = halves[0]!, other = halves[1]!, ink = '#3b475b', blue = ACCENT.blue;
      // Left page: finished. Two boxes, a link and a round one, never letters.
      const pic = (x: number, y: number, shape: THREE.Shape, tone: string) => other.half.add(other.face.shape(shape, tint(paper, tone, 2), { at: [x, y] }));
      pic(-0.150, 0.062, plate(0.058, 0.042, 0.008), ACCENT.yellow);
      pic(-0.062, 0.062, plate(0.058, 0.042, 0.008), mix(ACCENT.teal, '#ffffff', 0.25));
      pic(-0.106, -0.034, ellipse(0.027), mix(ACCENT.coral, '#ffffff', 0.12));
      for (const l of [[[-0.119, 0.062], [-0.094, 0.064]], [[-0.150, 0.038], [-0.146, 0.008], [-0.126, -0.016]], [[-0.062, 0.038], [-0.064, 0.008], [-0.084, -0.016]]] as P2[][]) other.half.add(other.face.stroke(l, { host: paper, color: ink, width: 0.0048, layer: 3 }));
      for (const [y, to] of [[-0.088, -0.060], [-0.110, -0.100]] as const) other.half.add(other.face.stroke([[-0.178, y], [to, y]], { host: paper, color: '#9fb0bf', width: 0.0052, layer: 3 }));
      // Right page: the same hand draws a rising line, an arrow head, and a ring round its end.
      const strokes = ([[[[0.040, -0.070], [0.066, -0.028], [0.086, -0.046], [0.112, 0.014], [0.130, -0.002], [0.160, 0.058]], blue], [[[0.134, 0.056], [0.160, 0.058], [0.164, 0.032]], blue],
        [Array.from({ length: 13 }, (_, i): P2 => { const a = 2.2 + (i / 12) * 6.7; return [0.152 + 0.034 * Math.cos(a), 0.047 + 0.030 * Math.sin(a)]; }), ACCENT.coral]] as [P2[], string][]).map(([points, tone], i) => face.stroke(points, { host: paper, color: tone, width: 0.0062, layer: 3, taper: [0.03, 0.05], straight: i === 1 }));
      tray.add(...strokes);
      const long = 0.172;
      const barrel = solidOf('blue', 'pen', { outline: 0.0085, edge: 0.0045, inside: 0.25 }), steel = solidOf('steel', 'pen metal', { outline: 0.0085, edge: 0.0045, inside: 0.25 });
      tool.add(mesh(lathe([[0, 0], [0.0022, 0.003], [0.0062, 0.020], [0, 0.020]], { segments: 24 }), steel), mesh(lathe([[0, 0.020], [0.0076, 0.020], [0.0086, 0.050], [0.0086, long - 0.030], [0, long - 0.030]], { segments: 24 }), barrel),
        mesh(lathe([[0, long - 0.030], [0.0074, long - 0.030], [0.0074, long - 0.003], [0.0050, long], [0, long]], { segments: 24 }), steel), mesh(tube([[0.0074, long - 0.012, 0], [0.013, long - 0.014, 0], [0.012, long - 0.056, 0]], 0.0022, { sides: 8 }), steel));
      if (pencil !== 'none') tray.add(tool);
      if (pencil === 'lying') put(tool, [0.070, -0.120, height(0.1) + 0.0085], [0, 0, -62]);
      const show = reveal(strokes);
      showSketch = (share) => {
        const at = show(share);
        if (pencil === 'writing') put(tool, [at.x, at.y, at.z + 0.0005], [123, 0, -25]); // leans back over the writer's right hand
      };
      showSketch(drawn);
    }
    // Both hands hold it this far below its middle, and this far from the fold.
    const y = -0.06, edgeAt = w - 0.010;
    showLeaf(turn);

    const shade = footShadow(plate(w * 2 + 0.045, d + 0.035, 0.03), [0.004, 0.008]);
    root.add(shade);
    return {
      root, parts: { body, right: tray, left: halves[1]!.half, pen: tool },
      change(now) { showLeaf(now.turn); showSketch(now.drawn); },
      ...(held ? {
        follow({ L, R }: Record<'L' | 'R', HandAt>) {
          shade.visible = false;
          const right = R.at.clone().sub(L.at), far = right.length(), lift = Math.acos(Math.max(0.5, Math.min(0.99, far / 2 / edgeAt)));
          right.normalize();
          const reader = right.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), level = reader.clone().cross(right), tilt = 0.72;
          const up = level.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(reader, Math.sin(tilt)), down = right.clone().cross(up);
          for (const { arm, side } of halves) arm.rotation.z = side * lift;
          body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, down));
          body.position.copy(L.at).lerp(R.at, 0.5).addScaledVector(up, -Math.sin(lift) * edgeAt - 0.006).addScaledVector(down, y);
        },
      } : {}),
    };
  },
});

/** Pages rise steeply out of the fold, then run down to the outer edge. */
function pageCurve(low: number): (x: number) => number {
  const points = new THREE.SplineCurve([[0, 0.006], [0.010, 0.030], [0.034, 0.044], [0.078, 0.041], [0.140, 0.028], [0.205, 0.014]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(120);
  return (x) => { const i = Math.max(1, points.findIndex((p) => p.x >= x)), a = points[i - 1]!, b = points[i]!; return low + a.y + ((b.y - a.y) * (Math.min(x, b.x) - a.x)) / (b.x - a.x || 1); };
}

/** Four soft points: a mark that is no letter from any side. */
const diamond = (w: number, h: number): THREE.Shape => new THREE.Shape().moveTo(0, h).quadraticCurveTo(w * 0.28, h * 0.28, w, 0).quadraticCurveTo(w * 0.28, -h * 0.28, 0, -h).quadraticCurveTo(-w * 0.28, -h * 0.28, -w, 0).quadraticCurveTo(-w * 0.28, h * 0.28, 0, h) as THREE.Shape;
