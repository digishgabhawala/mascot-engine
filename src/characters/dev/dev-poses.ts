import type { Pose } from '../../engine/kit.ts';
import { pose } from './posing.ts';

/** Written as directions to an actor; `posing.ts` turns them into joint angles. */
export const DEV_POSES: Record<string, Pose> = {
  /** At ease: weight on his right leg, that hip pushed out and up, shoulders tilted the other way, one hand in his pocket. */
  stand: pose({
    hips: [0, 6, -5], spine: [-3, -2, 5], chest: [2, -4, 5], head: [2, 3, -4], shift: [-0.040, 0.010], bend: 4,
    feet: { R: { at: [-0.070, 0], out: 24 }, L: { at: [0.140, 0.060], out: 34 } },
    hands: {
      R: { at: [-0.105, -0.470, 0.060], elbow: [-0.7, 0, -1], fingers: [0.20, -1, 0.25], palm: [0.8, 0, -1] },
      L: { from: 'floor', at: [0.180, 0.668, 0.062], elbow: [1, 0, -0.7], fingers: [-0.22, -1, -0.36], palm: [-1, 0, -0.35] },
    },
  }),
  /** Leaning into it, chest open to the viewer, his left arm out and ahead with the elbow soft. */
  point: pose({
    hips: [6, 18, 4], spine: [6, -10, -8], chest: [4, -20, -9], head: [2, 2, 3], shift: [0.095, 0.075], bend: 9,
    feet: { L: { at: [0.170, 0.150], out: 34 }, R: { at: [-0.150, -0.130], out: -8, heel: 18 } },
    hands: {
      L: { shape: 'point', at: [0.330, 0.030, 0.355], elbow: [0.3, -1, -0.2], fingers: [0.7, 0.16, 0.70], palm: [0.4, -0.7, -0.4], stretch: 1.06 },
      R: { from: 'floor', shape: 'fist', at: [-0.165, 0.735, -0.030], elbow: [-1, 0, -0.7], fingers: [0.8, -0.6, 0.35], palm: [0.4, 0.4, -1] },
    },
  }),
  present: pose({
    hips: [0, 8, 5], spine: [0, -4, -5], chest: [-2, -10, -5], head: [0, -12, 5], shift: [0.045, 0], bend: 5,
    feet: { L: { at: [0.085, 0.020], out: 26 }, R: { at: [-0.150, 0.030], out: 34 } },
    hands: {
      L: { shape: 'open', at: [0.330, -0.040, 0.210], elbow: [0.2, -1, -0.3], fingers: [0.95, 0.25, 0.25], palm: [-0.2, 1, 0.35] },
      R: { at: [-0.110, -0.430, 0.120], elbow: [-1, 0, -0.7], fingers: [0.35, -1, 0.35], palm: [1, 0, -0.6] },
    },
  }),
  fistPump: pose({
    hips: [-2, -8, 4], spine: [-6, 6, -6], chest: [-6, 12, -8], head: [-6, -6, 6], shift: [0.040, 0.010], bend: 8,
    feet: { L: { at: [0.100, 0.050], out: 28 }, R: { at: [-0.150, -0.030], out: 36, heel: 16 } },
    hands: {
      R: { shape: 'fist', at: [-0.170, 0.150, 0.130], elbow: [-0.8, -0.8, 0.3], fingers: [0.12, 1, 0.05], palm: [1, 0, 0.45] },
      L: { shape: 'fist', at: [0.080, -0.270, 0.170], elbow: [0.8, -0.2, -1], fingers: [-0.5, 0.2, 1], palm: [-1, 0, -0.4] },
    },
  }),
  /** Walking along with a closed laptop tucked under his left arm, fingers round its lower edge. */
  carry: pose({
    hips: [2, -6, -4], spine: [0, 8, 5], chest: [-1, 8, 4], head: [2, 12, -5], shift: [-0.030, 0.030], bend: 7,
    feet: { R: { at: [-0.075, 0.110], out: 16 }, L: { at: [0.095, -0.120], out: 20, heel: 26 } },
    hands: {
      L: { shape: 'grip', at: [0.035, -0.400, 0.135], elbow: [0.8, -0.3, -1], fingers: [-0.10, -0.85, 0.45], palm: [-1, 0, 0.05] },
      R: { at: [-0.120, -0.450, 0.110], elbow: [-1, 0, -0.8], fingers: [0.15, -1, 0.35], palm: [0.9, 0, -0.8] },
    },
  }),
  /** At a desk with its top at 0.61 m, seat at 0.31 m. */
  typing: pose({
    hips: [6, 0, 0], spine: [10, 4, 1], chest: [8, 6, 2], head: [6, 10, -4], height: 0.390, shift: [0, -0.020],
    feet: { L: { at: [0.135, 0.300], out: 18 }, R: { at: [-0.120, 0.180], out: 12, heel: 22 } },
    hands: {
      L: { from: 'floor', at: [0.115, 0.690, 0.375], elbow: [1, -0.6, -0.4], fingers: [-0.28, -0.22, 1], palm: [0.05, -1, -0.2] },
      R: { from: 'floor', at: [-0.105, 0.698, 0.365], elbow: [-1, -0.6, -0.4], fingers: [0.28, -0.30, 1], palm: [-0.05, -1, -0.25] },
    },
  }),
  /** Leaning over a desk, one fist round each end of what he untangles. The fists are at `CABLE_GRIPS` of the cable. */
  holdCable: pose({
    hips: [12, 10, 3], spine: [8, 4, -3], chest: [6, 6, -4], head: [10, 22, -5], shift: [0.030, -0.010], bend: 8,
    feet: { L: { at: [0.150, 0.060], out: 20 }, R: { at: [-0.110, -0.090], out: 14, heel: 14 } },
    hands: {
      R: { shape: 'grip', from: 'floor', by: 'grip', at: [-0.075, 1.045, 0.475], elbow: [-1, -0.7, -0.3], fingers: [0.35, 0.10, 1], palm: [1, 0, -0.3] },
      L: { shape: 'grip', from: 'floor', by: 'grip', at: [0.120, 0.930, 0.430], elbow: [1, -0.5, -0.5], fingers: [-0.45, -0.05, 1], palm: [-1, 0, -0.4] },
    },
  }),
  /** Up, ahead and to his left, as at something on a high shelf; the other hand on his hip. */
  pointUp: pose({
    hips: [-2, 6, -4], spine: [-4, 2, 6], chest: [-5, 6, 7], head: [-8, 16, -5], shift: [-0.045, 0.010], bend: 5,
    feet: { R: { at: [-0.085, 0], out: 26 }, L: { at: [0.140, 0.050], out: 32, heel: 8 } },
    hands: {
      L: { shape: 'point', at: [0.270, 0.310, 0.220], elbow: [0.5, -1, -0.2], fingers: [0.62, 0.70, 0.36], palm: [-0.2, -0.45, 1] },
      R: { from: 'floor', shape: 'fist', at: [-0.215, 0.740, 0.010], elbow: [-1, 0, -0.5], fingers: [0.75, -0.6, 0.30], palm: [0.4, 0.4, -1] },
    },
  }),
  /** A leap that has just landed: arms flung up and out, one foot still in the air. */
  cheer: pose({
    hips: [-3, -8, 5], spine: [-6, 2, -4], chest: [-8, 4, -5], head: [-9, -4, 5], shift: [0.020, 0], bend: 8,
    feet: { L: { at: [0.060, 0.020], out: 22, heel: 24 }, R: { at: [-0.200, 0.170, -0.150], out: 30, heel: 48, knee: [-0.7, 0, 1] } },
    hands: {
      L: { shape: 'open', at: [0.300, 0.340, 0.060], elbow: [0.6, -1, -0.4], fingers: [0.55, 1, 0.10], palm: [-0.2, 0.1, 1] },
      R: { shape: 'open', at: [-0.390, 0.200, 0.090], elbow: [-0.4, -1, -0.4], fingers: [-0.75, 0.90, 0.10], palm: [0.3, 0.2, 1] },
    },
  }),
  /** One hand at his chin, that elbow resting on the other forearm. */
  think: pose({
    hips: [0, 6, -5], spine: [-2, 2, 6], chest: [4, 2, 4], head: [-4, 14, -9], shift: [-0.045, 0], bend: 4,
    feet: { R: { at: [-0.080, 0], out: 22 }, L: { at: [0.120, 0.060], out: 34 } },
    hands: {
      R: { shape: 'fist', from: 'floor', at: [-0.030, 1.180, 0.245], elbow: [-0.5, -1, 0.1], fingers: [0.20, 1, -0.10], palm: [0.6, 0.1, -1] },
      L: { from: 'floor', at: [-0.085, 0.915, 0.240], elbow: [1, -0.6, 0], fingers: [-1, 0.10, 0.05], palm: [-0.1, 0.3, -1] },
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
  /** Seated at a desk of 0.61 m, elbows on it, head sunk into both hands. */
  headInHands: pose({
    hips: [16, 0, 0], spine: [16, 0, 2], chest: [14, 3, 3], head: [30, 4, -5], height: 0.390, shift: [0, -0.040],
    feet: { L: { at: [0.150, 0.300], out: 20 }, R: { at: [-0.130, 0.200], out: 14, heel: 18 } },
    hands: {
      L: { from: 'floor', at: [0.160, 0.905, 0.455], elbow: [0.4, -1, 0.1], fingers: [-0.22, 1, -0.02], palm: [-1, -0.2, -0.35], stretch: 1.12 },
      R: { from: 'floor', at: [-0.165, 0.890, 0.430], elbow: [-0.4, -1, 0.1], fingers: [0.22, 1, -0.02], palm: [1, -0.2, -0.35], stretch: 1.12 },
    },
  }),
};
