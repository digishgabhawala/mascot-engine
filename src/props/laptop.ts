import * as THREE from 'three';
import { defineProp, z } from '../engine/kit.ts';
import { ACCENT, DESIGNS, Sketch, livingDrawing } from '../drawings/index.ts';
import { extrude } from '../shapes/index.ts';
import { TONE, footShadow, marker, plate, solidOf } from './parts/looks.ts';

/** Laptop with its keys towards +Z: whoever uses it faces -Z. Its middle is at the origin. */
export default defineProp({
  id: 'laptop',
  options: z.strictObject({
    /** Degrees between lid and keys: 0 is closed. */
    open: z.number().min(0).max(150).default(108),
    design: z.enum(DESIGNS).default('terminal'),
    paper: z.enum(['light', 'dark']).default('dark'),
    body: z.enum(['steel', 'pale', 'slate', 'coral', 'blue']).default('steel'),
    /** How far the screen has drawn itself: 0 = blank, 1 = finished, 2 = wiped off again. */
    drawn: z.number().min(0).max(2).default(1),
  }),
  moving: ['open', 'drawn'],
  create({ open, design, paper, body, drawn }, seed) {
    const root = new THREE.Group(), w = 0.42, d = 0.29, base = 0.017, lid = 0.011, rim = 0.016;
    const shell = solidOf(body, 'laptop', { outline: 0.0125 }), top = solidOf(body, 'lid', { outline: 0.0125 });
    const flat = extrude(plate(w, d, 0.022), base, 0.004).rotateX(-Math.PI / 2).translate(0, base / 2, 0);
    root.add(new THREE.Mesh(flat, shell));
    // Keys: a dark field cut into rows of blocks, and a pad.
    const keys = new Sketch(), rows = 4, kw = w - 0.06, kh = 0.128;
    keys.box(0, 0.045, kw + 0.012, kh + 0.012, '#3f4a5c', { layer: 1, round: 0.008 });
    for (let r = 0; r < rows; r++) {
      const n = r === rows - 1 ? 5 : 11, widths = r === rows - 1 ? [1.6, 1.2, 5.4, 1.2, 1.6] : Array.from({ length: n }, () => 1);
      const unit = kw / widths.reduce((a, b) => a + b, 0), y = 0.045 + kh / 2 - (kh / rows) * (r + 0.5);
      let x = -kw / 2;
      for (const k of widths) { keys.box(x + (k * unit) / 2, y, k * unit - 0.006, kh / rows - 0.007, '#6b788e', { layer: 2, round: 0.004 }); x += k * unit; }
    }
    keys.box(0, -0.088, 0.13, 0.066, '#98a4b5', { layer: 1, round: 0.008 });
    const field = keys.build('laptop');
    field.rotation.x = -Math.PI / 2;
    field.position.y = base + 0.0004;
    if (open > 5) root.add(field);
    // The lid turns about the far edge. Its own +Z is the side with the screen.
    const hinge = new THREE.Group();
    hinge.position.set(0, base + 0.002, -d / 2 + 0.008);
    hinge.rotation.x = ((90 - open) * Math.PI) / 180;
    hinge.add(new THREE.Mesh(extrude(plate(w, d, 0.022), lid, 0.004).translate(0, d / 2 - 0.004, -lid / 2 + (open < 5 ? lid + 0.001 : 0)), top));
    // Two plain stickers and the line of the hinge tell a closed or turned lid from a sheet of card.
    const stickers = new Sketch().disc(-0.135, 0.075, 0.026, ACCENT.yellow).box(-0.080, 0.068, 0.040, 0.040, body === 'coral' ? ACCENT.blue : ACCENT.coral, { round: 0.008, turn: 12 })
      .box(0, d - 0.030, w - 0.10, 0.006, TONE[body][1]).build('lid');
    const outside = new THREE.Group();
    outside.add(stickers);
    outside.position.set(0, d - 0.008, -lid - 0.0006 + (open < 5 ? lid + 0.001 : 0));
    outside.rotation.set(Math.PI, 0, 0);
    hinge.add(outside);
    let show = (_share: number): void => {};
    if (open > 5) {
      const { root: picture, show: showScreen } = livingDrawing(design, { width: w - rim * 2, height: d - rim * 2 - 0.006, seed, paper });
      picture.position.set(0, d / 2 - 0.002, 0.0006);
      hinge.add(picture);
      show = showScreen;
      if (drawn !== 1) show(drawn);
    }
    root.add(hinge, footShadow(plate(w + 0.035, d + 0.035, 0.03), [0.004, 0.006]));
    // Carried closed by its front edge, it hangs down from the fist.
    const grip = new THREE.Object3D();
    grip.position.set(0, base * 0.8, d / 2 - 0.022);
    grip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)));
    root.add(grip);
    return {
      root, grip,
      change(now: { open: number; drawn: number }) { hinge.rotation.x = ((90 - now.open) * Math.PI) / 180; show(now.drawn); },
      top: open < 5 ? base + lid + 0.003 : undefined,
      contacts: {
        keys: { at: marker(root, [0, base, 0], [-90, 0]), area: [0.12, 0.05] },
        lid: { at: marker(hinge, [0, d - 0.006, 0]), area: [0.16, 0] },
      },
    };
  },
});
