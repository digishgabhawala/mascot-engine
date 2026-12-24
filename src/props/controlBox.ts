import * as THREE from 'three';
import { defineProp, z, type Contact } from '../engine/kit.ts';
import { ACCENT, Sketch, arc } from '../drawings/index.ts';
import { extrude, lathe, tube } from '../shapes/index.ts';
import { footShadow, marker, plate, slab, solidOf } from './parts/looks.ts';

/** Table-top control box, its front towards +Z. The part that moves is a lever on top, a dial, or a lock. */
export default defineProp({
  id: 'controlBox',
  options: z.strictObject({
    control: z.enum(['lever', 'dial', 'lock']).default('lever'),
    /** How far the part has moved: 0 to 1. The gauge and the lamps follow. */
    value: z.number().min(0).max(1).default(0.7),
    /** Where the needle points, 0 to 1, when it lags behind the lever. Default: the same as `value`. */
    needle: z.number().min(-0.05).max(1.05).optional(),
    color: z.enum(['blue', 'yellow', 'pale', 'slate']).default('blue'),
  }),
  moving: ['value', 'needle'],
  create({ control, value, needle, color }) {
    const root = new THREE.Group(), w = 0.32, h = control === 'lever' ? 0.22 : 0.30, d = 0.20;
    const line = 0.013, shell = solidOf(color, 'box', { outline: line }), metal = solidOf('steel', 'metal', { outline: line }), dark = solidOf('dark', 'slot', { edge: 0.005, outline: line });
    root.add(new THREE.Mesh(extrude(plate(w, h, 0.035), d, 0.010).translate(0, h / 2 + 0.012, 0), shell));
    for (const x of [-1, 1]) for (const z of [-1, 1]) root.add(slab([0.05, 0.02, 0.04], [x * (w / 2 - 0.05), 0.010, z * (d / 2 - 0.035)], dark, { lines: false }));
    root.add(footShadow(plate(w + 0.03, d + 0.03, 0.04), [0.004, 0.006]));
    const contacts: Record<string, Contact> = {};
    const front = new Sketch(), face = '#f7f3ea', ink = '#3b475b';
    const front0 = d / 2 + 0.0008, middle = h / 2 + 0.012;
    let change = (_now: { value: number; needle?: number | undefined }): void => {};
    const pointing = (share: number) => ((170 - 160 * share) * Math.PI) / 180, swing = (share: number) => ((share - 0.5) * -56 * Math.PI) / 180;
    /** Half-round scale: three coloured fields and a needle. */
    const gauge = (y: number, r: number): THREE.Object3D => {
      front.poly([...arc(0, y, r + 0.016, 0, 180), [-r - 0.016, y - 0.020], [r + 0.016, y - 0.020]], face, 1);
      ([[0, 60, ACCENT.coral], [60, 120, ACCENT.yellow], [120, 180, ACCENT.teal]] as const).forEach(([a, b, c]) => front.line(arc(0, y, r - 0.010, a + 6, b - 6, 25), 0.018, c, 2));
      const a = pointing(needle ?? value), hand = new Sketch().line([[0, 0], [Math.cos(a) * (r - 0.004), Math.sin(a) * (r - 0.004)]], 0.011, ink, 4).disc(0, 0, 0.014, ink, 4).build('front');
      hand.position.set(0, y, front0);
      root.add(hand);
      return hand;
    };
    if (control === 'lever') {
      const hand = gauge(middle - 0.020, 0.080), lamps = [-0.118, 0.118].map((x) => {
        front.disc(x, middle + 0.052, 0.017, ink, 1);
        const [on, off] = [ACCENT.yellow, '#7f93ad'].map((c) => new Sketch().disc(x, middle + 0.052, 0.0125, c, 2).build('front')) as [THREE.Group, THREE.Group];
        for (const l of [on, off]) { l.position.z = front0; root.add(l); }
        return { on, off };
      });
      // The slot runs along the top; the stick swings in it.
      const top = h + 0.012;
      root.add(slab([0.20, 0.016, 0.075], [0, top + 0.004, 0], dark, { lines: false }));
      const stick = new THREE.Group();
      stick.position.set(0, top - 0.02, 0);
      stick.add(new THREE.Mesh(tube([[0, 0, 0], [0, 0.20, 0]], 0.013), metal), new THREE.Mesh(new THREE.SphereGeometry(0.036, 32, 24).translate(0, 0.225, 0), solidOf('red', 'knob', { outline: line })));
      root.add(stick);
      change = (now) => {
        stick.rotation.z = swing(now.value);
        hand.rotation.z = pointing(now.needle ?? now.value) - pointing(needle ?? value);
        lamps.forEach(({ on, off }, i) => { on.visible = (now.value >= 0.5) === (i === 1); off.visible = !on.visible; });
      };
      contacts.lever = { at: marker(stick, [0, 0.145, 0]) };
      contacts.knob = { at: marker(stick, [0, 0.225, 0]) };
    } else if (control === 'dial') {
      const y = middle - 0.020, r = 0.074, dots: { on: THREE.Object3D; off: THREE.Object3D }[] = [];
      front.disc(0, y, r + 0.038, face, 1);
      for (let i = 0; i <= 8; i++) {
        const a = ((225 - (270 * i) / 8) * Math.PI) / 180;
        const [on, off] = [i > 6 ? ACCENT.coral : ACCENT.teal, '#c3ccd6'].map((c) => new Sketch().disc(Math.cos(a) * (r + 0.024), y + Math.sin(a) * (r + 0.024), 0.0085, c, 2).build('front')) as [THREE.Group, THREE.Group];
        for (const l of [on, off]) { l.position.z = front0; root.add(l); }
        dots.push({ on, off });
      }
      front.box(-0.05, h + 0.012 - 0.034, 0.05, 0.020, ACCENT.yellow, { round: 0.01 }).box(0.03, h + 0.012 - 0.034, 0.07, 0.020, ink, { round: 0.01 });
      const knob = new THREE.Group();
      knob.position.set(0, y, d / 2);
      const red = solidOf('red', 'knob', { outline: line });
      knob.add(new THREE.Mesh(lathe([[0, 0], [r, 0], [r, 0.012], [r * 0.90, 0.046], [r * 0.82, 0.052], [0, 0.052]]).rotateX(Math.PI / 2), red));
      knob.add(slab([0.022, r * 0.66, 0.012], [0, r * 0.46, 0.053], solidOf('cream', 'mark', { edge: 0.005 }), { lines: false }));
      root.add(knob);
      change = (now) => {
        knob.rotation.z = ((135 - 270 * now.value) * Math.PI) / 180;
        dots.forEach(({ on, off }, i) => { on.visible = i / 8 <= (now.needle ?? now.value) + 0.01; off.visible = !on.visible; });
      };
      contacts.dial = { at: marker(knob, [0, 0, 0.052]) };
    } else {
      // A shackle on top makes the whole box a padlock; `value` lifts it open.
      const r = 0.082, top = h + 0.012, shackle = new THREE.Group();
      shackle.add(new THREE.Mesh(tube([[-r, -0.05, 0], [-r, 0.07, 0], ...arc(0, 0.07, r, 165, 15, 8).map(([x, y]) => [x, y, 0] as const), [r, 0.07, 0], [r, value > 0.5 ? 0.045 : -0.05, 0]], 0.020), metal));
      change = (now) => { shackle.position.set(0, top + now.value * 0.075, 0); };
      root.add(shackle);
      front.disc(0, middle, 0.074, face, 1).disc(0, middle + 0.016, 0.026, ink, 2).poly([[-0.012, middle + 0.01], [0.012, middle + 0.01], [0.022, middle - 0.046], [-0.022, middle - 0.046]], ink, 2);
      front.disc(0.118, h - 0.022, 0.013, value > 0.5 ? ACCENT.yellow : '#7f93ad', 2);
      contacts.shackle = { at: marker(shackle, [0, 0.07 + r, 0]) };
    }
    const drawn = front.build('front');
    drawn.position.z = front0;
    root.add(drawn);
    change({ value, needle });
    return { root, contacts, change };
  },
});
