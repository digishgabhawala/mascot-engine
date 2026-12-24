import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { ACCENT, DESIGNS, Sketch, livingDrawing, ripple } from '../drawings/index.ts';
import { Chance, extrude } from '../shapes/index.ts';
import { marker, plate, slab, solidOf } from './parts/looks.ts';
import { screenMoves, screenOptions } from './parts/screen.ts';
import { rollingStand } from './parts/stand.ts';

/** Whiteboard facing +Z, on a rolling stand or as a framed panel. Its middle is above the origin. */
export default defineProp({
  id: 'whiteboard',
  options: z.strictObject({
    design: z.enum(DESIGNS).default('flow'),
    width: z.number().min(0.6).max(2).default(1.4),
    height: z.number().min(0.5).max(1.3).default(0.95),
    /** Height of the lower edge. */
    bottom: z.number().min(0).max(1.4).default(0.80),
    stand: z.boolean().default(true),
    /** Share of the drawing already wiped off, from the right. */
    wiped: z.number().min(0).max(0.8).default(0),
    frame: z.enum(['steel', 'slate', 'oak', 'birch']).default('steel'),
    /** A little less bright, for rooms in the evening. */
    dim: z.boolean().default(false),
    ...screenOptions,
  }),
  moving: screenMoves,
  create({ design, width: w, height: h, bottom, stand, wiped, frame, dim, drawn, pulse, pulseAt }, seed) {
    const root = new THREE.Group(), rim = 0.032, board = new THREE.Group();
    board.position.y = bottom + h / 2;
    const edge = solidOf(frame, 'board frame');
    board.add(new THREE.Mesh(extrude(plate(w, h, 0.03), 0.034, 0.006), edge));
    const iw = w - rim * 2, ih = h - rim * 2, sheet = dim ? '#ebe6f0' : '#fbfcfd';
    const { root: picture, show } = livingDrawing(design, { width: iw, height: ih, seed, sheet });
    picture.position.z = 0.0178;
    board.add(picture);
    const touched = ripple(ACCENT.coral, 0.065);
    picture.add(touched.root);
    const change = (now: { drawn: number; pulse: number; pulseAt: readonly [number, number] }) => { show(now.drawn); touched.show(now.pulse, now.pulseAt); };
    if (drawn !== 1 || pulse > 0) change({ drawn, pulse, pulseAt });
    // One soft gleam, and the marks a wiper leaves.
    const over = new Sketch(), chance = new Chance(seed, 'wiped');
    if (wiped > 0) {
      const from = iw / 2 - iw * wiped;
      for (let y = -ih / 2 + 0.055; y < ih / 2; y += 0.10) {
        const x = from + chance.between(-0.05, 0.06), end = iw / 2 - 0.004, top = Math.min(ih / 2 - 0.004, y + 0.056), low = Math.max(-ih / 2 + 0.004, y - 0.056);
        over.poly([[x, low], [end, low], [end, top], [x + 0.03, top]], sheet, 8);
        over.line([[x + 0.10, y], [x + 0.10 + chance.between(0.12, 0.4) * iw * wiped, y + 0.012]], 0.012, '#e3eaf1', 9);
      }
      const smear = over.build();
      smear.position.z = 0.0178;
      board.add(smear);
    }
    const tray = solidOf('slate', 'tray');
    board.add(slab([w * 0.42, 0.022, 0.060], [0, -h / 2 + 0.006, 0.040], tray, { lines: false }));
    const cap = (x: number, color: string, k: number) => {
      const pen = new THREE.Mesh(extrude(plate(0.115, 0.022, 0.011), 0.022, 0.006), solidOf([color, color], `pen ${k}`, { edge: 0.005, shadowAt: -1 }));
      pen.position.set(x, -h / 2 + 0.029, 0.046);
      board.add(pen);
    };
    cap(-w * 0.13, ACCENT.blue, 0);
    cap(-w * 0.13 + 0.14, ACCENT.coral, 1);
    board.add(slab([0.11, 0.04, 0.045], [w * 0.13, -h / 2 + 0.036, 0.042], solidOf('dark', 'wiper', { edge: 0.005 }), { lines: false }));
    root.add(board);
    if (stand) root.add(rollingStand(w, bottom, bottom + h));
    return { root, change, contacts: { surface: { at: marker(board, [0, 0, 0.018]), area: [iw / 2 - 0.05, ih / 2 - 0.05] } } };
  },
});
