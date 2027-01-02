import { pose } from '../people/posing.ts';
import type { FallSheet, Lock, Seam, Sheet } from '../people/sheet.ts';
import { over, type Slice } from '../people/form.ts';
import { fromFront } from '../people/size.ts';

// A bob: it stands off from the cheeks, widest at the height of the mouth, and turns in below.
const CAP: readonly Slice[] = [
  { y: 0.7400, w: 0.0700, front: 0.040, back: -0.0500, n: 2.3 }, { y: 0.7520, w: 0.0825, front: 0.052, back: -0.0580, n: 2.3 },
  { y: 0.7700, w: 0.0910, front: 0.066, back: -0.0665, n: 2.3 }, { y: 0.8000, w: 0.0945, front: 0.080, back: -0.0755, n: 2.3 },
  { y: 0.8400, w: 0.0940, front: 0.093, back: -0.0815, n: 2.3 }, { y: 0.8713, w: 0.0930, front: 0.1010, back: -0.0818, n: 2.3 },
  { y: 0.9003, w: 0.0915, front: 0.1040, back: -0.0807, n: 2.25 }, { y: 0.9243, w: 0.0845, front: 0.1010, back: -0.0757, n: 2.25 },
  { y: 0.9450, w: 0.0735, front: 0.0930, back: -0.0685, n: 2.2 }, { y: 0.9620, w: 0.0570, front: 0.0780, back: -0.0540, n: 2.1 },
  { y: 0.9735, w: 0.0385, front: 0.0570, back: -0.034, n: 2 }, { y: 0.9800, w: 0.0195, front: 0.0350, back: -0.012, n: 2 }, { y: 0.9825, w: 0.0005, front: 0.0165, back: 0.0155, n: 2 },
];

/** Designer, mid 20s, the youngest: bob with a fringe, large coral glasses, open denim jacket. Quick and curious. A round face with a small nose. */
export const TARA: Sheet = {
  id: 'tara',
  about: 'designer, mid 20s: bob, red glasses, denim jacket',
  height: 0.93,
  skin: { color: '#e2a877', shade: '#bb7a50', light: '#f8cf9f' },
  head: {
    neck: 0.84,
    // Round: full cheeks low down, and a small soft chin.
    skull: [
      { y: 0.7440, w: 0.0180, front: 0.0820, back: 0.054, n: 2.2 },
      { y: 0.7480, w: 0.0300, front: 0.0880, back: 0.044, n: 2.2 },
      { y: 0.7560, w: 0.0438, front: 0.0920, back: 0.028, n: 2.25 },
      { y: 0.7660, w: 0.0552, front: 0.0935, back: 0.016, n: 2.3 },
      { y: 0.7780, w: 0.0642, front: 0.0945, back: 0.006, n: 2.4 },
      { y: 0.7900, w: 0.0700, front: 0.0950, back: -0.002, n: 2.5 },
      { y: 0.8020, w: 0.0732, front: 0.0955, back: -0.010, n: 2.55 },
      { y: 0.8158, w: 0.0745, front: 0.0955, back: -0.028, n: 2.7 },
      { y: 0.8366, w: 0.0742, front: 0.0950, back: -0.050, n: 2.8 },
      { y: 0.8746, w: 0.0735, front: 0.0960, back: -0.062, n: 2.6 },
      { y: 0.9185, w: 0.0700, front: 0.0930, back: -0.060, n: 2.3 },
      { y: 0.9340, w: 0.0540, front: 0.0700, back: -0.043, n: 2.1 },
      { y: 0.9420, w: 0.0280, front: 0.0360, back: -0.018, n: 2 },
    ],
    nose: { ridge: [[0, 0.8580, 0.0905], [0, 0.8380, 0.0950], [0, 0.8210, 0.1010]], r: [0.0036, 0.0042, 0.0066], wing: [[0.0060, 0.8180, 0.0960], [0.0046, 0.0046, 0.0058]], out: 0.0068, drawn: { wide: 0.70, rise: 0.45, base: 0.7915 } },
    ear: { at: [0.0830, 0.8220, -0.013], size: 0.84, covered: true },
  },
  face: {
    eye: { x: 0.0370, y: 0.8330, w: 0.0192, h: 0.0150, almond: 0.12, slant: 0.06, lash: 0.0060, flick: 0.012 }, iris: '#5a3a24', lid: '#cc8d5f', mouth: 0.7710, mouthWide: 0.84,
    lips: { color: '#c96a55', upper: 0.0046, lower: 0.0068 },
    brow: {
      line: [[0.0150, 0.8705], [0.022, 0.8740], [0.034, 0.8775], [0.045, 0.8775], [0.056, 0.8735], [0.066, 0.8655]],
      thick: [[0, 0.0050], [0.08, 0.0074], [0.35, 0.0078], [0.65, 0.0062], [0.88, 0.0034], [1, 0.0010]], from: 0.0155, to: 0.0630,
    },
    cheek: [[0.748, 0.0330], [0.758, 0.0470], [0.770, 0.0580], [0.784, 0.0660], [0.798, 0.0705], [0.812, 0.0720]],
  },
  glasses: { lens: { x: 0.0412, y: fromFront(0.8315, 0.105), z: 0.1040, rx: 0.0330, ry: 0.0305, sweep: 13, frame: 0.0050 }, tint: '#eab78a', tone: { color: '#d9453f', shade: '#a82e2f', light: '#ff9c8c' }, arms: 0.90 },
  hair: {
    tone: { color: '#33222c', shade: '#1c1218', light: '#704c5c' },
    cap: CAP,
    edge: [
      [-180, 0.7420], [-150, 0.7430], [-120, 0.7460], [-100, 0.7480], [-84, 0.7500], [-75, 0.7540], [-70, 0.7680], [-66, 0.8100], [-62, 0.8560], [-56, 0.8840], [-48, 0.8930], [-30, 0.8990], [-10, 0.9020], [10, 0.9020],
      [30, 0.8990], [48, 0.8930], [56, 0.8840], [62, 0.8560], [66, 0.8100], [70, 0.7680], [75, 0.7540], [84, 0.7500], [100, 0.7480], [120, 0.7460], [150, 0.7430], [180, 0.7420],
    ],
    lining: 0.05,
    shade: [[0, 0.72], [180, 0.72]],
    streaks: [], locks: [], tufts: [],
    fall: { wave: { size: 0.0020, length: 0.120, from: 0.900 }, strands: strands() },
  },
  // A striped top, and over it a short denim jacket that hangs open, its sleeves turned up once.
  top: {
    tone: { color: '#f6efe2', shade: '#d3c8b8', light: '#ffffff' }, region: 'shirt', hem: 0.3800,
    collar: { at: 0.7040, front: 0.86, back: 0.30, band: [0.0095, 0.0030] }, armhole: 0.1000,
    trunk: [
      { y: 0.3650, w: 0.0950, front: 0.0735, back: -0.0625 }, { y: 0.3900, w: 0.0945, front: 0.0735, back: -0.0620 }, { y: 0.4200, w: 0.0920, front: 0.0725, back: -0.0600 }, { y: 0.4600, w: 0.0895, front: 0.0715, back: -0.0585 },
      { y: 0.5000, w: 0.0890, front: 0.0720, back: -0.0580 }, { y: 0.5500, w: 0.0915, front: 0.0740, back: -0.0605 }, { y: 0.5800, w: 0.0945, front: 0.0735, back: -0.0630 }, { y: 0.6100, w: 0.0990, front: 0.0695, back: -0.0635 },
      { y: 0.6350, w: 0.1040, front: 0.0615, back: -0.0615 }, { y: 0.6500, w: 0.1050, front: 0.0545, back: -0.0580 }, { y: 0.6660, w: 0.1000, front: 0.0485, back: -0.0530 }, { y: 0.6780, w: 0.0875, front: 0.0445, back: -0.0485 },
      { y: 0.6890, w: 0.0700, front: 0.0415, back: -0.0440 }, { y: 0.6990, w: 0.0545, front: 0.0395, back: -0.0410 }, { y: 0.7085, w: 0.0460, front: 0.0385, back: -0.0390 }, { y: 0.7280, w: 0.0420, front: 0.0380, back: -0.0380 },
    ],
    flank: [[60, 0.30], [180, 0.30]], folds: [],
    stripes: { tone: { color: '#d8584a', shade: '#a83f38' }, from: 0.4060, to: 0.6300, every: 0.0270, high: 0.0110, half: 0.0780 },
  },
  over: {
    tone: { color: '#6d97c9', shade: '#4b71a0', light: '#a9c8ea' }, region: 'jacket', hem: 0.4020, waistband: 0.0190,
    collar: { at: 0.7110, front: 0.70, back: 0.20 }, cuff: [0.0860, 0], armhole: 0.1020,
    open: [[0.380, 0.0500], [0.440, 0.0455], [0.520, 0.0400], [0.600, 0.0345], [0.650, 0.0300], [0.690, 0.0270], [0.720, 0.0270]],
    trunk: [
      { y: 0.3850, w: 0.1020, front: 0.0815, back: -0.0690 }, { y: 0.4020, w: 0.1025, front: 0.0820, back: -0.0690 }, { y: 0.4250, w: 0.1035, front: 0.0825, back: -0.0690 }, { y: 0.4600, w: 0.1005, front: 0.0810, back: -0.0665 },
      { y: 0.5000, w: 0.0990, front: 0.0810, back: -0.0650 }, { y: 0.5500, w: 0.1000, front: 0.0825, back: -0.0665 }, { y: 0.5800, w: 0.1020, front: 0.0820, back: -0.0690 }, { y: 0.6100, w: 0.1060, front: 0.0775, back: -0.0700 },
      { y: 0.6350, w: 0.1105, front: 0.0690, back: -0.0680 }, { y: 0.6500, w: 0.1125, front: 0.0615, back: -0.0645 }, { y: 0.6660, w: 0.1080, front: 0.0550, back: -0.0595 }, { y: 0.6780, w: 0.0955, front: 0.0505, back: -0.0550 },
      { y: 0.6890, w: 0.0785, front: 0.0470, back: -0.0500 }, { y: 0.6990, w: 0.0625, front: 0.0445, back: -0.0465 }, { y: 0.7085, w: 0.0525, front: 0.0430, back: -0.0440 }, { y: 0.7280, w: 0.0470, front: 0.0420, back: -0.0420 },
    ],
    sleeve: [
      { y: 0.0180, w: 0.0175, x: -0.0170, front: 0.0270, back: -0.0280 }, { y: 0.0040, w: 0.0250, x: -0.0125, front: 0.0340, back: -0.0350 },
      { y: -0.0300, w: 0.0290, x: -0.0048, front: 0.0355, back: -0.0360 }, { y: -0.0600, w: 0.0310, x: 0.0005, front: 0.0335, back: -0.0340 }, { y: -0.0860, w: 0.0280, x: 0.0008, front: 0.0290, back: -0.0290 },
    ],
    long: {
      rings: [
        { at: 0.055, r: [0.0288, 0.0325], shift: [-0.0005, 0] }, { at: 0.078, r: [0.0310, 0.0342] }, { at: 0.120, r: [0.0298, 0.0312], shift: [0.001, 0] }, { at: 0.164, r: [0.0286, 0.0296], shift: [0.001, -0.001] },
        { at: 0.200, r: [0.0280, 0.0280], shift: [0.0012, 0] }, { at: 0.240, r: [0.0268, 0.0268], shift: [0.001, 0] },
      ], lines: [], turnUp: { tone: { color: '#b9d1ea', shade: '#8cabcd', light: '#dcebfa' }, from: 0.2130 },
    },
    flank: [[60, 0.36], [70.9, 0.36], [71, 0.560], [78, 0.545], [90, 0.512], [104, 0.488], [114, 0.492], [120, 0.470], [127, 0.430], [134, 0.36]],
    folds: [
      { on: 'back', look: 'shade', upright: true, curves: [[[-0.0950, 0.500], [-0.070, 0.466], [-0.030, 0.446], [-0.060, 0.446], [-0.0950, 0.460]]] },
      { on: 'back', look: 'shade', upright: true, curves: [[[0.0950, 0.500], [0.070, 0.466], [0.030, 0.446], [0.060, 0.446], [0.0950, 0.460]]] },
    ],
    // Yoke, a pocket with its flap and button, and the seam below it; behind, the yoke and two seams that run together.
    seams: [
      ...[1, -1].flatMap((m): Seam[] => [
        { on: 'front', straight: true, points: [[m * 0.0505, 0.6030], [m * 0.0505, 0.5870], [m * 0.0680, 0.5780], [m * 0.0855, 0.5870], [m * 0.0855, 0.6030], [m * 0.0505, 0.6030]], width: 0.0026 },
        { on: 'front', straight: true, points: [[m * 0.0664, 0.5862], [m * 0.0696, 0.5862]], width: 0.0060, taper: [0, 0] },
        { on: 'front', points: [[m * 0.0560, 0.5830], [m * 0.0590, 0.5100], [m * 0.0640, 0.4260]], width: 0.0024 }, { on: 'front', points: [[m * 0.0800, 0.5840], [m * 0.0790, 0.5100], [m * 0.0780, 0.4260]], width: 0.0024 },
        { on: 'back', points: [[m * 0.0560, 0.6180], [m * 0.0500, 0.5200], [m * 0.0400, 0.4240]], width: 0.0024 },
      ]),
      { on: 'back', points: [[-0.0980, 0.6220], [-0.0500, 0.6160], [0, 0.6140], [0.0500, 0.6160], [0.0980, 0.6220]], width: 0.0024 },
    ],
    leaves: {
      fold: [[0, 0.7240, -0.0460], [0.0300, 0.7230, -0.0380], [0.0490, 0.7160, -0.0080], [0.0440, 0.7040, 0.0240], [0.0290, 0.6900, 0.0440]],
      edge: [[0, 0.6930, -0.0620], [0.0420, 0.6920, -0.0520], [0.0740, 0.6860, -0.0100], [0.0760, 0.6680, 0.0300], [0.0640, 0.6420, 0.0600]], thick: 0.0042, region: 'jacket collar',
    },
  },
  trousers: {
    tone: { color: '#2e8c86', shade: '#1f6964', light: '#62b9b1' }, ride: 0.0060, girth: 0.90, seat: [0.95, 0.95],
    leg: [
      { at: -0.004, r: [0.0470, 0.0500], shift: [-0.0060, 0] }, { at: 0.028, r: [0.0466, 0.0455], shift: [-0.0058, 0] }, { at: 0.040, r: [0.0442, 0.0430], shift: [-0.0040, 0] }, { at: 0.0515, r: [0.0416, 0.0408], shift: [-0.0017, 0.001] }, { at: 0.1025, r: [0.0358, 0.0348], shift: [0.0012, 0.001] },
      { at: 0.1475, r: [0.0310, 0.0314], shift: [0.003, -0.002] }, { at: 0.194, r: [0.0296, 0.0302], shift: [0.003, -0.005] }, { at: 0.246, r: [0.0280, 0.0282], shift: [0.003, -0.0065] }, { at: 0.2960, r: [0.0276, 0.0276], shift: [0.003, -0.0060] },
    ],
  },
  shoes: { kind: 'slip-on', upper: { color: '#f2eadb', shade: '#cdc2b0', light: '#ffffff' }, sole: { color: '#d8cdbb', shade: '#b5a996' } },
  poses: {
    /** About to ask something: leaning in a little, weight on her left leg, the other foot on its toes, a hand at the edge of the jacket, head to one side. */
    stand: pose({
      hips: [3, 8, 5], spine: [3, -4, -4], chest: [1, -4, -4], head: [1, -2, 9], shift: [0.034, 0.012], bend: 3,
      feet: { L: { at: [0.062, 0.020], out: 24 }, R: { at: [-0.088, -0.060], out: 20, heel: 24, knee: [0.10, 0, 1] } },
      hands: {
        R: { shape: 'relaxed', from: 'floor', at: [-0.112, 0.905, 0.170], elbow: [-1, -0.4, -0.5], fingers: [0.75, 0.45, 0.10], palm: [0.15, 0.05, -1] },
        L: { at: [0.085, -0.462, 0.020], elbow: [0.6, 0, -1], fingers: [0.06, -1, 0.12], palm: [-1, 0, -0.35] },
      },
    }),
  },
  faces: {
    // Bright and a little lopsided: one brow up, one corner higher.
    smile: { browL: { raise: 0.010, tilt: -6 }, browR: { raise: 0.003, tilt: -2 }, lidL: 1.06, lidR: 1.06, gaze: [0, 0], mouth: { kind: 'line', width: 0.070, curve: 0.0118, open: 0 } },
  },
};

/** The fringe, swept a little to her right, and what hangs at the sides and behind, each lying over the next. */
function strands(): FallSheet['strands'] {
  type Streaks = Lock['streaks'];
  const pen = { rim: [0.16, 0.97, 0.0040], under: 1 } as const;
  const fringe = ([[46, 52, 0.886, 0.030], [-46, -56, 0.884, 0.032], [30, 24, 0.889, 0.034], [-30, -40, 0.886, 0.034], [12, 2, 0.885, 0.036], [-10, -22, 0.890, 0.036]] as const).map(([from, to, low, width], i) => ({
    path: over(CAP, [[from * 0.9, 0.9740, -0.012], [from, 0.9640, -0.001], [from, 0.9450, 0.004], [(2 * from + to) / 3, 0.9250, 0.005], [(from + 2 * to) / 3, 0.9080, 0.004], [to, low, 0.002]]),
    width, lean: 2, over: 0.006 + 0.001 * i, narrow: 0.55, root: 0.5, shaded: 0.30, ...pen, streaks: (i % 2 ? [[-0.2, 0.22, 0.60, 0.0036]] : [[-0.1, 0.18, 0.52, 0.0040], [-0.5, 0.34, 0.70, 0.0024]]) as Streaks,
  }));
  const sides = [1, -1].flatMap((m) => ([[72, 72, 0.744, 0.036], [90, 92, 0.740, 0.040], [112, 114, 0.737, 0.042], [136, 138, 0.735, 0.042], [160, 162, 0.734, 0.042]] as const).map(([from, to, low, width], i) => ({
    path: over(CAP, [[m * from * 0.9, 0.9720, -0.012], [m * from, 0.9580, -0.001], [m * from, 0.9300, 0.003], [m * from, 0.8900, 0.003], [m * from, 0.8400, 0.003], [m * to, 0.7950, 0.002], [m * to, 0.7620, 0], [m * to, low, -0.004]]),
    width, lean: 0.9, over: 0.003 - 0.0005 * i, narrow: 0.80, root: 0.45, shaded: 0.28, under: (m > 0 ? 1 : -1) as 1 | -1, rim: pen.rim, streaks: (i % 2 ? [[-0.1, 0.20, 0.46, 0.0040]] : [[-0.1, 0.20, 0.46, 0.0040], [-0.5, 0.52, 0.74, 0.0026]]) as Streaks,
  })));
  const middle = { path: over(CAP, [[180, 0.9640, -0.012], [180, 0.9480, 0.002], [180, 0.9200, 0.003], [180, 0.8800, 0.003], [180, 0.8300, 0.003], [180, 0.7800, 0.001], [180, 0.734, -0.004]]), width: 0.046, lean: 0.9, over: 0.0035, narrow: 0.80, root: 0.45, shaded: 0.28, ...pen, streaks: [[-0.2, 0.18, 0.44, 0.0040], [0.3, 0.50, 0.72, 0.0026]] as Streaks };
  return [...sides, middle, ...fringe];
}
