import * as THREE from 'three';
import { defineProp, z, type Contact } from '../engine/kit.ts';
import { SurfaceProjector, extrude, lathe, roundedBox, tube } from '../shapes/index.ts';
import { clamp01, decal, flow, group, lit, mesh, pen, put, swash, tint, type P2, type P3 } from './parts/finish.ts';
import { footShadow, marker, plate, solidOf } from './parts/looks.ts';

const PAPER = ['#fcf7eb', '#dccfb6'] as const, RED = '#d8412f';

/** Friendly robot on a round foot, 1.35 m tall, facing +Z. It holds up a written page, or lets its arms hang. */
export default defineProp({
  id: 'robot',
  options: z.strictObject({
    color: z.enum(['pale', 'yellow', 'coral', 'blue']).default('pale'),
    holds: z.enum(['page', 'none']).default('page'),
    /** Corrected in red: 0 = clean, 1 = fully. */
    marked: z.number().min(0).max(1).default(0),
    /** A red pen, for a hand that meets `pen`. */
    pen: z.boolean().default(false),
    mood: z.enum(['happy', 'unsure']).default('happy'),
  }),
  moving: ['marked'],
  create({ color, holds, marked, pen: tool, mood }) {
    const root = new THREE.Group(), line = { outline: 0.0135, edge: 0.0065, fold: 0.0065 };
    const shell = solidOf(color, 'robot shell', { ...line, shadowAt: 0.2 }), skull = solidOf(color, 'robot head', { ...line, shadowAt: 0.2 }), dark = solidOf('slate', 'robot joints', line), screen = solidOf('dark', 'robot screen', { ...line, shadowAt: -1 }), lamp = solidOf('coral', 'robot lamp', { ...line, outline: 0.010 });

    // Foot, body and neck are turned on a lathe; the body is widest at the shoulders.
    root.add(mesh(lathe([[0, 0], ...flow([[0.165, 0], [0.190, 0.040], [0.165, 0.085], [0.080, 0.110]]), [0, 0.110]]), dark), mesh(lathe([[0, 0.08], [0.045, 0.08], [0.045, 0.24], [0, 0.24]]), dark));
    const trunk = lathe([[0, 0.20], ...flow([[0.075, 0.20], [0.135, 0.235], [0.185, 0.48], [0.200, 0.72], [0.165, 0.850], [0.070, 0.885]], 40), [0, 0.885]]), front = new SurfaceProjector(trunk);
    root.add(mesh(trunk, shell), mesh(lathe([[0, 0.87], [0.050, 0.87], [0.050, 0.96], [0, 0.96]]), dark));
    root.add(front.shape(swash([[-0.125, 0.76], [-0.140, 0.62], [-0.128, 0.46]], 0.026), lit(shell, 0.65)));

    // Head: a soft box with a dark screen for a face.
    const head = put(new THREE.Group(), [0, 1.10, 0], [0, 0, mood === 'happy' ? -4 : 5]);
    const box = roundedBox(0.40, 0.30, 0.27, 0.085);
    head.add(mesh(box, skull), put(mesh(extrude(plate(0.315, 0.205, 0.065), 0.016, 0.004), screen), [0, -0.004, 0.137]));
    for (const s of [-1, 1]) head.add(put(mesh(lathe([[0, 0], ...flow([[0.050, 0], [0.056, 0.012], [0.048, 0.034]], 12), [0, 0.034]]), dark), [s * 0.196, -0.005, 0], [0, 0, -s * 90]));
    head.add(mesh(tube([[0, 0.14, 0], [0, 0.215, 0]], 0.0095), dark), mesh(new THREE.SphereGeometry(0.029, 32, 24).translate(0, 0.232, 0), lamp));
    head.add(new SurfaceProjector(box).shape(swash([[-0.172, 0.040], [-0.160, 0.100], [-0.095, 0.124]], 0.013), lit(skull, 0.65)));
    const glow = tint(screen, '#8fe3dc'), at = 0.1456;
    for (const s of [-1, 1]) {
      head.add(decal(plate(0.034, 0.056, 0.017), glow, [s * 0.066, 0.018, at]));
      if (mood === 'unsure') head.add(pen(screen, [[s * 0.040, 0.066, at], [s * 0.092, 0.058, at]], { out: [0, 0, 1], width: 0.008, color: '#8fe3dc', taper: [0.05, 0.05] }));
    }
    head.add(pen(screen, mood === 'happy' ? [[-0.040, -0.042, at], [0, -0.062, at], [0.040, -0.042, at]] : [[-0.034, -0.052, at], [-0.010, -0.044, at], [0.012, -0.054, at], [0.036, -0.046, at]], { out: [0, 0, 1], width: 0.009, color: '#8fe3dc', taper: [0.08, 0.08] }));
    root.add(head);

    const contacts: Record<string, Contact> = { head: { at: marker(head, [0, 0.15, 0.05], [-90, 0]) }, shoulder: { at: marker(root, [-0.19, 0.80, 0], [0, -90]) } };
    const arm = (s: number, path: readonly P3[]) => {
      const end = path.at(-1)!;
      root.add(put(mesh(new THREE.SphereGeometry(0.058, 32, 24), dark), [s * 0.196, 0.765, 0]), mesh(tube(path.map(([x, y, z]) => [s * x, y, z] as const), 0.026), dark));
      return put(mesh(new THREE.SphereGeometry(0.050, 32, 24).scale(1, 1, 0.9), shell), [s * end[0], end[1], end[2]]);
    };
    let change = (_now: { marked: number }): void => {};
    if (holds === 'none') for (const s of [-1, 1]) root.add(arm(s, [[0.21, 0.76, 0], [0.275, 0.60, 0.01], [0.265, 0.44, 0.05]]));
    else {
      // The page leans back a little, so that the light and the viewer both reach it.
      const w = 0.40, h = 0.50, page = put(new THREE.Group(), [0, 0.665, 0.285], [-6, 0, 0]), paper = solidOf(PAPER, 'robot page', { outline: 0.0125, edge: 0.006, shadowAt: -1 }), up = 0.0062;
      page.add(mesh(extrude(plate(w, h, 0.012), 0.012, 0.002), paper));
      const grey = tint(paper, '#b9c2cc'), bar = (x0: number, x1: number, y: number, tall: number, look = grey) => page.add(decal(plate(x1 - x0, tall, tall / 2), look, [(x0 + x1) / 2, y, up + 0.0004]));
      bar(-0.150, 0.045, 0.190, 0.024, tint(paper, '#5b8fc9'));
      ([[0.150, 0.135], [0.135, 0.095], [0.150, 0.055], [0.060, 0.015], [0.150, -0.045], [0.140, -0.085], [0.150, -0.125], [0.020, -0.165]] as const).forEach(([to, y]) => bar(-0.150, to, y, 0.0125));
      for (const s of [-1, 1]) root.add(arm(s, [[0.21, 0.76, 0], [0.300, 0.640, 0.09], [0.262, 0.545, 0.215], [0.208, 0.535, 0.285]]));
      root.add(page);
      // The corrections: one line struck out, then a ring round another.
      const ring = Array.from({ length: 21 }, (_, i): P2 => { const a = 2.6 + (i / 20) * 6.9; return [-0.040 + (0.128 + i * 0.0006) * Math.cos(a), 0.055 + (0.040 + i * 0.0003) * Math.sin(a)]; });
      const strokes = [[[-0.165, -0.088], [-0.02, -0.080], [0.155, -0.089]] as P2[], ring].map((points) => pen(paper, points.map(([x, y]) => [x, y, up + 0.0012] as const), { out: [0, 0, 1], width: 0.0095, color: RED, taper: [0.03, 0.05] }));
      page.add(...strokes);
      const counts = strokes.map((s) => s.geometry.getAttribute('position').count / 2), all = counts.reduce((a, b) => a + b, 0), long = 0.235;
      const barrel = solidOf('red', 'robot pen', { outline: 0.0090, edge: 0.0045, inside: 0.25 }), steel = solidOf('steel', 'robot pen tip', { outline: 0.0090, edge: 0.0045, inside: 0.25 });
      const pencil = group(mesh(lathe([[0, 0], [0.0028, 0.003], [0.0085, 0.026], [0, 0.026]], { segments: 24 }), steel), mesh(lathe([[0, 0.026], [0.0105, 0.026], [0.0118, 0.055], [0.0118, long - 0.012], [0.008, long], [0, long]], { segments: 24 }), barrel));
      contacts.page = { at: marker(page, [0, 0, up]), area: [w * 0.4, h * 0.4] };
      if (tool) { page.add(pencil); contacts.pen = { at: marker(pencil, [0, 0.080, 0]) }; }
      const spot = new THREE.Vector3(), next = new THREE.Vector3(), lean = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.60, 0.42, 0.68).normalize());
      change = (now) => {
        const done = clamp01(now.marked) * all;
        let before = 0;
        strokes.forEach((s, i) => {
          const mine = Math.max(0, Math.min(counts[i]!, done - before)), p = s.geometry.getAttribute('position'), whole = Math.floor(mine);
          s.geometry.setDrawRange(0, whole * 2);
          s.visible = whole > 0;
          if (mine > 0 || i === 0) { const k = Math.min(whole, counts[i]! - 1); spot.fromBufferAttribute(p, k * 2).lerp(next.fromBufferAttribute(p, k * 2 + 1), Math.min(1, mine - k)); }
          before += counts[i]!;
        });
        pencil.position.copy(spot);
        pencil.quaternion.copy(lean);
      };
      change({ marked });
    }
    root.add(footShadow([0.24, 0.20]));
    return { root, contacts, change };
  },
});
