import type { Pose } from '../../engine/kit.ts';
import { pose } from './posing.ts';

/** Written as directions to an actor; `posing.ts` turns them into joint angles. */
export const DEV_POSES: Record<string, Pose> = {
  /** At ease: weight on his right leg, that hip pushed out and up, shoulders tilted the other way, one hand in his pocket. */
  stand: pose({
    hips: [0, 6, -5], spine: [-3, -2, 5], chest: [2, -4, 5], head: [2, 3, -4], shift: [-0.040, 0.010], bend: 4,
    feet: { R: { at: [-0.070, 0], out: 24 }, L: { at: [0.140, 0.060], out: 34 } },
    hands: {
      R: { at: [-0.042, -0.478, 0.070], elbow: [-0.45, 0, -1], fingers: [0.16, -1, 0.22], palm: [1, 0, -0.55] },
      L: { from: 'floor', at: [0.156, 0.700, 0.066], elbow: [1, 0, -0.75], fingers: [-0.30, -1, -0.10], palm: [-1, 0, -0.45] },
    },
  }),
  /** Leaning into it, chest open to the viewer, his left arm out and ahead with the elbow soft. */
  point: pose({
    hips: [6, 18, 4], spine: [6, -10, -8], chest: [4, -20, -9], head: [2, 2, 3], shift: [0.095, 0.075], bend: 9,
    feet: { L: { at: [0.170, 0.150], out: 34 }, R: { at: [-0.150, -0.130], out: -8, heel: 18 } },
    hands: {
      L: { shape: 'point', at: [0.330, 0.030, 0.355], elbow: [0.3, -1, -0.2], fingers: [0.7, 0.16, 0.70], palm: [0.4, -0.7, -0.4], stretch: 1.06 },
      R: { shape: 'open', from: 'floor', at: [-0.148, 0.739, 0.000], elbow: [-1, 0, -0.7], fingers: [0.22, -0.45, 0.85], palm: [0.95, 0, -0.20] },
    },
  }),
  /** Here it is: weight and shoulders go towards the open palm, the head stays with the viewer. */
  present: pose({
    hips: [0, 10, 7], spine: [2, -4, -9], chest: [-3, -10, -8], head: [1, -14, 9], shift: [0.060, 0], bend: 6,
    feet: { L: { at: [0.085, 0.030], out: 26 }, R: { at: [-0.185, 0.010], out: 38, heel: 6 } },
    hands: {
      L: { shape: 'open', at: [0.335, 0.030, 0.215], elbow: [0.2, -1, -0.3], fingers: [0.95, 0.35, 0.25], palm: [-0.3, 1, 0.45] },
      R: { shape: 'open', from: 'floor', at: [-0.192, 0.747, -0.010], elbow: [-1, 0, -0.7], fingers: [0.50, -0.50, 0.68], palm: [0.80, 0.05, -0.55] },
    },
  }),
  /** Got it: one fist up beside his head, the other pulled in at his waist. */
  fistPump: pose({
    hips: [-2, -8, 4], spine: [-6, 6, -6], chest: [-6, 12, -8], head: [-6, -6, 6], shift: [0.040, 0.010], bend: 8,
    feet: { L: { at: [0.100, 0.050], out: 28 }, R: { at: [-0.150, -0.030], out: 36, heel: 16 } },
    hands: {
      R: { shape: 'fist', at: [-0.170, 0.150, 0.130], elbow: [-0.8, -0.8, 0.3], fingers: [0.12, 1, 0.05], palm: [1, 0, 0.45] },
      L: { shape: 'fist', at: [0.080, -0.270, 0.170], elbow: [0.8, -0.2, -1], fingers: [-0.5, 0.2, 1], palm: [-1, 0, -0.4] },
    },
  }),
  /** A long stride with a closed laptop tucked under his left arm, fingers round its lower edge: left heel lands, right arm swings forward. */
  carry: pose({
    hips: [5, -10, 3], spine: [1, 8, -4], chest: [0, 12, -3], head: [2, 22, 4], shift: [0, 0.030], bend: 10,
    feet: { L: { at: [0.070, 0.290], out: 12, heel: -20 }, R: { at: [-0.075, -0.270], out: 16, heel: 46 } },
    hands: {
      L: { shape: 'grip', at: [0.035, -0.400, 0.135], elbow: [0.8, -0.3, -1], fingers: [-0.10, -0.85, 0.45], palm: [-1, 0, 0.05] },
      R: { at: [-0.080, -0.385, 0.230], elbow: [-0.8, 0, -1], fingers: [0.20, -1, 0.65], palm: [1, 0, -0.4] },
    },
  }),
  /** The middle of a walk, both sides alike: what `walkOnSpot` swings to and fro. By itself he just stands there. */
  stroll: pose({
    hips: [4, 0, 0], spine: [0, 0, 0], chest: [1, 0, 0], head: [3, 0, 0], bend: 6,
    feet: { L: { at: [0.080, 0], out: 10 }, R: { at: [-0.080, 0], out: 10 } },
    hands: {
      L: { at: [0.060, -0.488, 0.048], elbow: [0.5, 0, -1], fingers: [-0.12, -1, 0.06], palm: [-0.85, 0, -0.7] },
      R: { at: [-0.060, -0.488, 0.048], elbow: [-0.5, 0, -1], fingers: [0.12, -1, 0.06], palm: [0.85, 0, -0.7] },
    },
  }),
  /** A long stride with a mug held at his chest, the other arm swinging. */
  strollMug: pose({
    hips: [3, -8, 3], spine: [0, 6, -4], chest: [0, 8, -3], head: [1, 14, 4], shift: [0, 0.030], bend: 9,
    feet: { L: { at: [0.070, 0.270], out: 12, heel: -18 }, R: { at: [-0.075, -0.250], out: 16, heel: 42 } },
    hands: {
      R: { shape: 'grip', by: 'grip', at: [-0.010, -0.170, 0.310], elbow: [-0.8, -1, -0.2], fingers: [0.42, 0.10, 1], palm: [1, 0, -0.42] },
      L: { at: [0.105, -0.440, -0.120], elbow: [0.6, 0, -1], fingers: [0.05, -1, -0.10], palm: [-1, 0, -0.3] },
    },
  }),
  /** Turned to a page that somebody holds up at his left, pen in his left hand, the other hand on his hip. */
  mark: pose({
    hips: [4, 16, 5], spine: [5, 6, -5], chest: [4, 8, -5], head: [10, 14, 2], shift: [0.045, 0.010], bend: 6,
    feet: { L: { at: [0.120, 0.080], out: 34 }, R: { at: [-0.110, -0.060], out: 10 } },
    hands: {
      L: { shape: 'pen', from: 'floor', at: [0.360, 0.888, 0.380], elbow: [0.7, -1, -0.2], fingers: [0.70, 0.10, 0.45], palm: [0.55, -0.65, -0.50] },
      R: { shape: 'open', from: 'floor', at: [-0.192, 0.747, -0.010], elbow: [-1, 0, -0.7], fingers: [0.50, -0.50, 0.68], palm: [0.80, 0.05, -0.55] },
    },
  }),
  /** At a desk with its top at 0.61 m, seat at 0.31 m. */
  typing: pose({
    hips: [6, 0, 0], spine: [10, 4, 1], chest: [8, 6, 2], head: [14, 8, -5], height: 0.390, shift: [0, -0.020],
    feet: { L: { at: [0.135, 0.300], out: 18 }, R: { at: [-0.120, 0.180], out: 12, heel: 22 } },
    hands: {
      L: { from: 'floor', at: [0.115, 0.690, 0.375], elbow: [1, -0.6, -0.4], fingers: [-0.28, -0.22, 1], palm: [0.05, -1, -0.2] },
      R: { from: 'floor', at: [-0.105, 0.698, 0.365], elbow: [-1, -0.6, -0.4], fingers: [0.28, -0.30, 1], palm: [-0.05, -1, -0.25] },
    },
  }),
  /** Leaning over a desk, one fist round each end of what he untangles. A `cable` on the desk follows the fists. */
  holdCable: pose({
    hips: [12, 10, 3], spine: [8, 4, -3], chest: [6, 6, -4], head: [10, 22, -5], shift: [0.030, -0.010], bend: 8,
    feet: { L: { at: [0.150, 0.060], out: 20 }, R: { at: [-0.110, -0.090], out: 14, heel: 14 } },
    hands: {
      R: { shape: 'grip', from: 'floor', by: 'grip', at: [-0.075, 1.045, 0.475], elbow: [-1, -0.7, -0.3], fingers: [0.35, 0.10, 1], palm: [1, 0, -0.3] },
      L: { shape: 'grip', from: 'floor', by: 'grip', at: [0.120, 0.930, 0.430], elbow: [1, -0.5, -0.5], fingers: [-0.45, -0.05, 1], palm: [-1, 0, -0.4] },
    },
  }),
  /** Up, ahead and to his left, as at something on a high shelf; the whole body stretches after the finger. */
  pointUp: pose({
    hips: [-2, 8, -7], spine: [-4, 2, 9], chest: [-5, 6, 10], head: [-9, 18, 5], shift: [-0.050, 0.010], bend: 5,
    feet: { R: { at: [-0.085, 0], out: 26 }, L: { at: [0.165, 0.040], out: 34, heel: 16 } },
    hands: {
      L: { shape: 'point', at: [0.300, 0.350, 0.200], elbow: [0.5, -1, -0.2], fingers: [0.66, 0.70, 0.30], palm: [-0.2, -0.45, 1], stretch: 1.05 },
      R: { at: [-0.150, -0.430, 0.060], elbow: [-1, 0, -0.8], fingers: [0.05, -1, 0.40], palm: [0.9, 0, -0.6] },
    },
  }),
  /** Yes! One fist straight up, the other arm flung wide, one foot off the ground. */
  cheer: pose({
    hips: [-3, -8, 7], spine: [-6, 2, -6], chest: [-8, 4, -8], head: [-10, -4, 8], shift: [0.020, 0], bend: 8,
    feet: { L: { at: [0.060, 0.020], out: 22, heel: 24 }, R: { at: [-0.215, 0.180, -0.140], out: 30, heel: 48, knee: [-0.7, 0, 1] } },
    hands: {
      R: { shape: 'fist', at: [-0.150, 0.440, 0.070], elbow: [-1, -0.3, 0.2], fingers: [0.10, 1, 0.05], palm: [0.3, 0, 1] },
      L: { shape: 'open', at: [0.400, 0.120, 0.120], elbow: [0.3, -1, -0.4], fingers: [0.95, 0.65, 0.15], palm: [-0.3, 0.3, 1] },
    },
  }),
  /** Hello! Right hand open beside his head, elbow well out, leaning a little into it; the other arm hangs. */
  wave: pose({
    hips: [0, 8, 6], spine: [-2, -2, -6], chest: [-2, 2, -5], head: [0, 2, 8], shift: [0.040, 0], bend: 5,
    feet: { L: { at: [0.070, 0], out: 26 }, R: { at: [-0.155, 0.050], out: 32, heel: 6 } },
    hands: {
      R: { shape: 'open', at: [-0.235, 0.120, 0.150], elbow: [-0.55, -1, -0.1], fingers: [-0.22, 1, 0.05], palm: [0.15, 0, 1] },
      L: { at: [0.045, -0.478, 0.060], elbow: [0.5, 0, -1], fingers: [-0.14, -1, 0.20], palm: [-1, 0, -0.75] },
    },
  }),
  /** A mug held at his chest, the other hand in his pocket: the calm of a job done. */
  holdMug: pose({
    hips: [0, 4, -5], spine: [-3, -2, 5], chest: [1, 2, 5], head: [3, 4, -6], shift: [-0.040, 0.010], bend: 4,
    feet: { R: { at: [-0.070, 0], out: 24 }, L: { at: [0.140, 0.060], out: 34 } },
    hands: {
      R: { shape: 'grip', by: 'grip', at: [-0.010, -0.150, 0.310], elbow: [-0.8, -1, -0.2], fingers: [0.42, 0.10, 1], palm: [1, 0, -0.42] },
      L: { from: 'floor', at: [0.156, 0.700, 0.066], elbow: [1, 0, -0.75], fingers: [-0.30, -1, -0.10], palm: [-1, 0, -0.45] },
    },
  }),
  /** A finger on a screen that stands on a desk ahead of him, the other hand on his hip; his arm stays bent. */
  tap: pose({
    hips: [11, 6, 5], spine: [10, -2, -6], chest: [8, -8, -5], head: [9, 4, 4], shift: [0.045, 0.020], bend: 8,
    feet: { L: { at: [0.095, 0.110], out: 22 }, R: { at: [-0.130, -0.170], out: 30, heel: 24 } },
    hands: {
      L: { shape: 'point', from: 'floor', at: [0.140, 1.015, 0.485], elbow: [0.7, -1, -0.2], fingers: [-0.05, 0.04, 1], palm: [-0.45, -1, 0] },
      R: { shape: 'open', from: 'floor', at: [-0.210, 0.739, -0.023], elbow: [-1, 0, -0.7], fingers: [0.22, -0.45, 0.85], palm: [0.95, 0, -0.20] },
    },
  }),
  /** Leaning over a desk of 0.72 m: right fist round what he sets, left hand flat on the desk. */
  adjust: pose({
    hips: [12, 4, -4], spine: [8, -2, 4], chest: [7, -4, 5], head: [14, -8, -6], shift: [-0.030, 0.010], bend: 8,
    feet: { R: { at: [-0.090, 0.070], out: 18 }, L: { at: [0.140, -0.090], out: 26, heel: 14 } },
    hands: {
      R: { shape: 'grip', from: 'floor', by: 'grip', at: [-0.160, 0.975, 0.480], elbow: [-1, -0.8, -0.2], fingers: [0.20, 0.05, 1], palm: [1, 0, -0.2] },
      L: { shape: 'open', from: 'floor', at: [0.300, 0.772, 0.300], elbow: [0.7, 0, -1], fingers: [0.10, -0.06, 1], palm: [0, -1, -0.10] },
    },
  }),
  /** Sunk back in an armchair with its seat at 0.31 m: legs out, ankles crossed, one arm along the side of the chair, the other hand on his belly. */
  lounge: pose({
    hips: [-28, 2, 4], spine: [4, 2, -7], chest: [8, 3, -5], head: [0, 10, 9], height: 0.365, shift: [0, 0],
    feet: { L: { at: [-0.010, 0.510], out: 22, heel: -16 }, R: { at: [-0.040, 0.410], out: 20, heel: -6, knee: [-0.5, 0.4, 1] } },
    hands: {
      R: { from: 'floor', at: [-0.345, 0.590, 0.120], elbow: [-0.8, -0.5, -0.8], fingers: [0.05, -0.35, 1], palm: [0, -1, -0.3] },
      L: { from: 'floor', at: [0.190, 0.560, 0.205], elbow: [1, -0.2, -0.4], fingers: [-0.9, -0.15, 0.35], palm: [-0.2, -0.6, -0.8] },
    },
  }),
  /** Reading something small and round in his right hand, a compass or a watch: head bent over it, weight on that leg, the left hand on his hip. */
  consult: pose({
    hips: [-1, 6, -8], spine: [-2, 0, 8], chest: [2, 0, 7], head: [11, -10, -8], shift: [-0.052, 0.010], bend: 5,
    feet: { R: { at: [-0.075, 0], out: 24 }, L: { at: [0.170, 0.070], out: 36 } },
    hands: {
      R: { shape: 'grip', by: 'grip', at: [0.030, -0.205, 0.330], elbow: [-0.8, -1, -0.2], fingers: [0.35, 0.15, 1], palm: [1, 0, -0.35] },
      L: { shape: 'open', from: 'floor', at: [0.200, 0.735, 0.010], elbow: [1, 0, -0.6], fingers: [-0.70, -0.45, 0.55], palm: [-0.6, 0.2, -0.75] },
    },
  }),
  /** Behind a pair of scales on a desk of 0.72 m: a pan lies in his right palm, the left hand on the desk; he looks from one side to the other. */
  weigh: pose({
    hips: [8, 4, -6], spine: [6, 2, 6], chest: [5, 4, 6], head: [15, -8, -9], shift: [-0.045, 0], bend: 8,
    feet: { R: { at: [-0.090, 0.020], out: 18 }, L: { at: [0.150, -0.040], out: 28, heel: 10 } },
    hands: {
      R: { shape: 'cup', from: 'floor', by: 'grip', at: [-0.265, 0.945, 0.420], elbow: [-1, -0.15, -0.7], fingers: [0.72, 0.05, 0.70], palm: [0, 1, 0.05] },
      L: { shape: 'open', from: 'floor', at: [0.330, 0.772, 0.300], elbow: [0.7, 0, -1], fingers: [0.05, -0.06, 1], palm: [0, -1, -0.10] },
    },
  }),
  /** Bent over a desk of 0.62 to 0.72 m: his right finger gives something small a push towards his left, the other hand on his hip. */
  nudge: pose({
    hips: [12, 6, -3], spine: [9, 4, 3], chest: [8, 6, 4], head: [20, 14, -4], shift: [-0.030, 0.010], bend: 8,
    feet: { R: { at: [-0.110, 0.070], out: 18 }, L: { at: [0.130, -0.070], out: 28, heel: 10 } },
    hands: {
      R: { shape: 'point', from: 'floor', at: [-0.360, 0.960, 0.450], elbow: [-1, 0.1, -0.5], fingers: [0.95, -0.30, -0.15], palm: [0, -0.8, -0.5] },
      L: { shape: 'open', from: 'floor', at: [0.225, 0.730, 0.020], elbow: [1, 0, -0.7], fingers: [-0.35, -0.45, 0.80], palm: [-0.90, 0.05, -0.35] },
    },
  }),
  /** Here is one thing worth looking at: a big block on his flat right hand, the left beside it. */
  holdUp: pose({
    hips: [0, 6, -5], spine: [-3, 0, 5], chest: [-2, -2, 4], head: [3, 4, -6], shift: [-0.040, 0], bend: 4,
    feet: { R: { at: [-0.075, 0], out: 24 }, L: { at: [0.135, 0.050], out: 34 } },
    hands: {
      R: { shape: 'open', from: 'floor', by: 'grip', at: [-0.035, 0.820, 0.300], elbow: [-1, -0.6, -0.5], fingers: [0.45, 0, 0.9], palm: [0, 1, 0] },
      L: { shape: 'open', from: 'floor', by: 'grip', at: [0.112, 0.985, 0.330], elbow: [1, -0.7, -0.3], fingers: [-0.12, 0.72, 0.60], palm: [-0.97, 0, -0.24] },
    },
  }),
  /** Both palms up and out, elbows at his sides; the weight on his left leg, that hip out, the shoulders tilted the other way. */
  juggle: pose({
    hips: [-1, -8, 8], spine: [-3, 2, -8], chest: [-4, 5, -7], head: [-9, 2, 6], shift: [0.050, 0], bend: 13,
    feet: { L: { at: [0.090, 0.000], out: 28 }, R: { at: [-0.175, 0.060], out: 38, heel: 10 } },
    hands: {
      L: { shape: 'cup', from: 'floor', by: 'grip', at: [0.395, 0.945, 0.260], elbow: [0.5, -1, -0.4], fingers: [0.72, 0.16, 0.62], palm: [-0.05, 1, 0.30] },
      R: { shape: 'cup', from: 'floor', by: 'grip', at: [-0.375, 0.925, 0.260], elbow: [-0.5, -1, -0.4], fingers: [-0.72, 0.16, 0.62], palm: [0.05, 1, 0.30] },
    },
  }),
  /** Turning a crank on a desk to his right front, his fist over the handle with the fingers down its front; the left hand flat on the desk. Show it from 30 to 40 degrees on his right. */
  crank: pose({
    hips: [9, 2, -3], spine: [7, -4, 4], chest: [6, -6, 4], head: [13, -14, -5], shift: [-0.030, 0], bend: 8,
    feet: { R: { at: [-0.090, 0.050], out: 16 }, L: { at: [0.140, -0.100], out: 26, heel: 14 } },
    hands: {
      R: { shape: 'grip', from: 'floor', by: 'grip', at: [-0.190, 1.010, 0.440], elbow: [-1, -0.9, -0.2], fingers: [0.05, -0.28, 1], palm: [0, -1, -0.28] },
      L: { shape: 'open', from: 'floor', at: [0.290, 0.772, 0.310], elbow: [0.7, 0, -1], fingers: [0.05, -0.06, 1], palm: [0, -1, -0.10] },
    },
  }),
  /** A finger at his chin, that elbow resting on the other forearm. */
  think: pose({
    hips: [0, 6, -5], spine: [-2, 2, 6], chest: [4, 2, 4], head: [-5, 12, -9], shift: [-0.045, 0], bend: 4,
    feet: { R: { at: [-0.080, 0], out: 22 }, L: { at: [0.120, 0.060], out: 34 } },
    hands: {
      R: { shape: 'point', from: 'floor', at: [-0.004, 1.163, 0.222], elbow: [-0.6, -1, 0.35], fingers: [0.16, 1, -0.30], palm: [0.55, -0.20, -1] },
      L: { shape: 'cup', from: 'floor', at: [-0.085, 0.900, 0.245], elbow: [1, -0.6, 0], fingers: [-1, 0.10, 0.05], palm: [-0.1, 0.3, -1] },
    },
  }),
  /** On hands and feet, not knees: back arched, head up, one foot ahead of the other. */
  crawl: pose({
    hips: [64, 0, -4], spine: [12, 4, 3], chest: [10, 6, 5], head: [14, 16, -6], height: 0.500, shift: [0, -0.060],
    feet: { L: { at: [0.120, -0.330], out: 12, heel: 38 }, R: { at: [-0.110, 0.060], out: 14, heel: 10 } },
    hands: {
      L: { shape: 'open', from: 'floor', at: [0.175, 0.060, 0.660], elbow: [1, 0, -0.6], fingers: [0.15, -0.10, 1], palm: [0, -1, -0.1] },
      R: { shape: 'open', from: 'floor', at: [-0.215, 0.060, 0.470], elbow: [-1, 0, -0.6], fingers: [-0.25, -0.10, 1], palm: [0, -1, -0.1] },
    },
  }),
  /** Seated at a desk of 0.61 m, elbows on it, head sunk into both hands, fingers in his hair. */
  headInHands: pose({
    hips: [20, 0, 0], spine: [19, 0, 3], chest: [16, 3, 4], head: [28, 4, -7], height: 0.390, shift: [0, -0.050],
    feet: { L: { at: [0.150, 0.300], out: 20 }, R: { at: [-0.130, 0.200], out: 14, heel: 18 } },
    hands: {
      L: { from: 'floor', at: [0.172, 0.892, 0.500], elbow: [0.5, -1, 0.1], fingers: [-0.34, 1, -0.22], palm: [-1, -0.30, -0.10], stretch: 1.14 },
      R: { from: 'floor', at: [-0.158, 0.880, 0.480], elbow: [-0.5, -1, 0.1], fingers: [0.34, 1, -0.22], palm: [1, -0.30, -0.10], stretch: 1.14 },
    },
  }),
};
