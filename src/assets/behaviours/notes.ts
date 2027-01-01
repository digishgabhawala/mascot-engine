import * as THREE from 'three';
import { surface, z } from '../../engine/kit.ts';
import { ACCENT, PAPER, Sketch, drawing } from '../../drawings/index.ts';
import { Chance, tube } from '../../shapes/index.ts';
import { solidOf } from '../looks.ts';
import { behaviour } from './behaviour.ts';

const NOTES = [['#f9d25f', '#d9ac3a'], ['#8fc6f0', '#649fcd'], ['#f6a08a', '#d37b66'], ['#94d8d0', '#68b3aa']] as const;

export default behaviour({
  says: 'Notes, printed charts, or notes joined by threads, pinned to a board in a loose order that the seed decides.',
  settings: z.strictObject({
    content: z.enum(['notes', 'charts', 'threads']), count: z.int().min(1).max(40), width: z.number(), height: z.number(),
    /** Look of the board, and whether it has the flecks of cork. */
    look: z.string(), cork: z.boolean().default(false),
    /** Keeps notes away from the middle of this circle: x, y, radius. */
    free: z.tuple([z.number(), z.number(), z.number()]).optional(),
  }),
  looks: ['look'],
  create({ content, count, width: w, height: h, look, cork, free }, { seed, look: lookOf }) {
    const root = new THREE.Group(), chance = new Chance(seed, `wall ${content}`);
    if (cork) { // a few flecks, so it reads as cork
      const flecks = new Sketch();
      for (let i = 0; i < 46; i++) flecks.disc(chance.between(-0.47, 0.47) * w, chance.between(-0.45, 0.45) * h, chance.between(0.004, 0.008), i % 2 ? '#d2a673' : '#efcfaa');
      const all = flecks.build(lookOf(look).line.region);
      all.position.z = 0.0170;
      root.add(all);
    }

    // Places on a loose grid, in a shuffled order that still fills the middle first.
    const big = content === 'charts', size = big ? 0.34 : 0.215, tall = big ? 0.265 : 0.215;
    const across = Math.max(1, Math.floor((w - 0.16) / (size + 0.05))), down = Math.max(1, Math.floor((h - 0.12) / (tall + 0.05)));
    const cells = Array.from({ length: across * down }, (_, i) => {
      const cx = (i % across) - (across - 1) / 2, cy = Math.floor(i / across) - (down - 1) / 2;
      return {
        x: (cx * (w - 0.14)) / across + chance.between(-0.022, 0.022), y: (cy * (h - 0.10)) / down + chance.between(-0.018, 0.018),
        cx, cy,
        // Threads run between notes that touch corners, so those come first and no thread crosses a note on its way.
        order: chance.next() + (content === 'threads' && ((i % across) + Math.floor(i / across)) % 2 ? 1 : 0),
      };
    }).filter(({ x, y }) => !free || Math.hypot(x - free[0], y - free[1]) > free[2] + size * 0.6);
    const chosen = cells.sort((a, b) => a.order - b.order).slice(0, count);
    const colours = chance.shuffle(NOTES), designs = chance.shuffle(['line', 'bars', 'nodes', 'bars', 'falling'] as const);
    const pins: { x: number; y: number; cx: number; cy: number }[] = [];
    chosen.forEach(({ x, y, cx, cy }, i) => {
      const note = new THREE.Group(), [color, shade] = big ? [PAPER.light.card, '#cfd8e2'] : colours[i % colours.length]!;
      note.position.set(x, y, 0.020);
      note.rotation.z = (chance.between(-6, 6) * Math.PI) / 180;
      // Drops a small shadow and curls off the board at its lower edge.
      const paper = new THREE.PlaneGeometry(size, tall, 1, 8), p = paper.getAttribute('position');
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.max(0, 0.5 - (p.getY(k) + tall / 2) / tall) ** 2 * 0.055);
      paper.computeVertexNormals();
      note.add(new THREE.Mesh(paper, surface({ color, shade, region: `note ${i}`, edge: 0.0055, fold: 0.0055, shadowAt: -1 })));
      note.add(new THREE.Mesh(new THREE.PlaneGeometry(size, tall).translate(0.008, -0.010, -0.0015), surface({ color: '#3a2a1a', opacity: 0.20, shadowAt: -1, outline: 'none' })));
      const ink = new Sketch(), dark = '#4a5468';
      if (big) {
        const chart = drawing(designs[i % designs.length]!, { width: size - 0.03, height: tall - 0.045, seed: seed + i, sheet: '#ffffff' });
        chart.position.set(0, -0.004, 0.0145);
        note.add(chart);
      } else {
        const kind = chance.whole(0, 3);
        if (kind === 0) ink.box(0, 0.016, 0.115, 0.016, dark).box(-0.020, -0.020, 0.075, 0.016, dark);
        else if (kind === 1) ink.disc(0, -0.004, 0.038, dark).disc(0, -0.004, 0.022, color, 2);
        else if (kind === 2) ink.arrow([[-0.050, -0.032], [0.052, 0.024]], 0.014, dark, 1, 0.036);
        else ink.box(-0.036, -0.022, 0.024, 0.036, dark).box(0, -0.011, 0.024, 0.058, dark).box(0.036, 0, 0.024, 0.080, dark);
        const marks = ink.build(`note ${i}`);
        // Threads leave the pin to both sides; what is below it stays free.
        marks.position.set(0, content === 'threads' ? -0.034 : 0, content === 'threads' ? 0.026 : 0.010);
        if (content === 'threads') marks.scale.setScalar(0.72);
        note.add(marks);
      }
      root.add(note);
      pins.push({ x, y: y + tall / 2 - 0.024, cx, cy });
    });
    const red = solidOf(['#e2503f', '#ad352a'], 'pins', { edge: 0.005, inside: 0.1 });
    for (const { x, y } of pins) root.add(new THREE.Mesh(new THREE.SphereGeometry(0.015, 20, 14).translate(x, y, 0.034), red));
    if (content === 'threads') {
      const thread = surface({ color: ACCENT.coral, region: 'thread', edge: 'none', fold: 'none', outline: 'none', shadowAt: -1 });
      pins.forEach((a, i) => pins.slice(i + 1).forEach((b) => {
        if (Math.abs(a.cx - b.cx) !== 1 || Math.abs(a.cy - b.cy) !== 1) return;
        const sag = Math.hypot(b.x - a.x, b.y - a.y) * 0.05;
        root.add(new THREE.Mesh(tube([[a.x, a.y, 0.040], [(a.x + b.x) / 2, (a.y + b.y) / 2 - sag, 0.044], [b.x, b.y, 0.040]], 0.0055, { segments: 12, sides: 6 }), thread));
      }));
    }
    return { root };
  },
});
