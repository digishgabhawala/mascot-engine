import { z } from '../../engine/kit.ts';
import { ACCENT, DESIGNS, Sketch, livingDrawing, ripple } from '../../drawings/index.ts';
import { Chance } from '../../shapes/index.ts';
import { behaviour } from './behaviour.ts';

export default behaviour({
  says: 'A drawing on a screen or a board that can draw itself, with a ring that runs out from a touch.',
  settings: z.strictObject({
    design: z.enum(DESIGNS), width: z.number().min(0.05), height: z.number().min(0.05), paper: z.enum(['light', 'dark']).default('light'),
    /** Colour of the sheet, instead of the paper's own. */
    sheet: z.string().optional(),
    /** 0 = blank, 1 = finished, and on to 2 = wiped off again from where it began. */
    drawn: z.number().default(1),
    /** The ring, 0 to 1, where it starts, and how large it grows. */
    pulse: z.number().default(0), pulseAt: z.tuple([z.number(), z.number()]).default([0, 0]), ring: z.number().default(0.05),
    /** Share wiped off by hand, from the right, with the marks that leaves. */
    wiped: z.number().default(0),
  }),
  create({ design, width: w, height: h, paper, sheet, drawn, pulse, pulseAt, ring, wiped }, { seed }) {
    const { root, show } = livingDrawing(design, { width: w, height: h, seed, paper, ...(sheet ? { sheet } : {}) }), touched = ripple(ACCENT.coral, ring);
    root.add(touched.root);
    const change = (now: { drawn: number; pulse: number; pulseAt: readonly [number, number] }): void => { show(now.drawn); touched.show(now.pulse, now.pulseAt); };
    if (drawn !== 1 || pulse > 0) change({ drawn, pulse, pulseAt });
    if (wiped > 0) {
      const over = new Sketch(), chance = new Chance(seed, 'wiped'), from = w / 2 - w * wiped;
      for (let y = -h / 2 + 0.055; y < h / 2; y += 0.10) {
        const x = from + chance.between(-0.05, 0.06), end = w / 2 - 0.004, top = Math.min(h / 2 - 0.004, y + 0.056), low = Math.max(-h / 2 + 0.004, y - 0.056);
        over.poly([[x, low], [end, low], [end, top], [x + 0.03, top]], sheet ?? '#ffffff', 8);
        over.line([[x + 0.10, y], [x + 0.10 + chance.between(0.12, 0.4) * w * wiped, y + 0.012]], 0.012, '#e3eaf1', 9);
      }
      root.add(over.build());
    }
    return { root, change };
  },
});
