import * as THREE from 'three';
import { defineProp, surface, z } from '../engine/kit.ts';
import { ACCENT, DESIGNS, PAPER, livingDrawing, ripple } from '../drawings/index.ts';
import { extrude } from '../shapes/index.ts';
import { footShadow, marker, plate, slab, solidOf } from './parts/looks.ts';
import { screenMoves, screenOptions } from './parts/screen.ts';

/** Computer screen on a foot, facing +Z, standing at the origin. */
export default defineProp({
  id: 'monitor',
  options: z.strictObject({
    design: z.enum(DESIGNS).default('line'),
    paper: z.enum(['light', 'dark']).default('light'),
    /** Degrees the screen leans back. */
    tilt: z.number().min(-5).max(20).default(6),
    body: z.enum(['dark', 'steel', 'pale']).default('dark'),
    /** Glow on the desk in front of a bright screen, for dark rooms. */
    glow: z.boolean().default(false),
    ...screenOptions,
  }),
  moving: screenMoves,
  create({ design, paper, tilt, body, glow, drawn, pulse, pulseAt }, seed) {
    const root = new THREE.Group(), w = 0.64, h = 0.42, thick = 0.036, lift = 0.10, rim = 0.020;
    const shell = solidOf(body, 'monitor'), foot = solidOf('steel', 'foot');
    const head = new THREE.Group();
    head.position.set(0, lift + h / 2, 0);
    head.rotation.x = (-tilt * Math.PI) / 180;
    head.add(new THREE.Mesh(extrude(plate(w, h, 0.022), thick, 0.005), shell));
    const front = plate(w - 0.004, h - 0.004, 0.02);
    front.holes.push(new THREE.Path(plate(w - rim * 2, h - rim * 2 - 0.012, 0.004).getPoints(6).map((p) => p.setY(p.y + 0.006))));
    head.add(new THREE.Mesh(extrude(front, 0.008).translate(0, 0, thick / 2 + 0.002), shell));
    head.add(slab([w * 0.5, h * 0.5, 0.020], [0, -0.01, -thick / 2 - 0.004], solidOf(body, 'monitor back', { edge: 'fine' }), { lines: false, round: 0.011 }));
    const { root: picture, show } = livingDrawing(design, { width: w - rim * 2, height: h - rim * 2 - 0.012, seed, paper });
    picture.position.set(0, 0.006, thick / 2 + 0.0008);
    head.add(picture);
    const touched = ripple(ACCENT.coral, 0.050);
    picture.add(touched.root);
    const change = (now: { drawn: number; pulse: number; pulseAt: readonly [number, number] }) => { show(now.drawn); touched.show(now.pulse, now.pulseAt); };
    if (drawn !== 1 || pulse > 0) change({ drawn, pulse, pulseAt });
    // Neck and foot in one bent piece of metal.
    root.add(head, slab([0.075, lift + 0.12, 0.018], [0, (lift + 0.12) / 2 + 0.006, -thick / 2 - 0.026], foot, { lines: false }), slab([0.25, 0.014, 0.17], [0, 0.007, 0.005], foot, { lines: false, round: 0.006 }));
    root.add(footShadow([0.19, 0.125], [0, 0.005]));
    if (glow && design !== 'off') {
      const light = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.27, 0.02], [0.27, 0.02], [0.36, 0.26], [-0.36, 0.26]].map(([x, y]) => new THREE.Vector2(x, -y!)))).rotateX(-Math.PI / 2),
        surface({ color: PAPER.light.fill.blue, opacity: 0.35, shadowAt: -1, outline: 'none' }));
      light.position.y = 0.001;
      root.add(light);
    }
    return { root, change, contacts: { screen: { at: marker(head, [0, 0.006, thick / 2 + 0.004]), area: [w / 2 - 0.06, h / 2 - 0.05] } } };
  },
});
