import type { BrowState, FaceState, MouthState } from '../../engine/kit.ts';

const line = (width: number, curve: number): MouthState => ({ kind: 'line', width, curve, open: 0 });
const open = (width: number, curve: number, height: number): MouthState => ({ kind: 'open', width, curve, open: height });
const both = (raise: number, tilt: number): Pick<FaceState, 'browL' | 'browR'> => ({ browL: { raise, tilt }, browR: { raise, tilt } });
const brow = (raise: number, tilt: number): BrowState => ({ raise, tilt });
const lids = (l: number, r = l): Pick<FaceState, 'lidL' | 'lidR'> => ({ lidL: l, lidR: r });

/**
 * Sizes are shares of his height. Each face is pushed until it reads without its name: a different
 * brow line and a different mouth for every one.
 */
export const DEV_FACES: Record<string, FaceState> = {
  neutral: { ...both(0, 0), ...lids(1), gaze: [0, 0], mouth: line(0.052, 0.0016) },
  smile: { ...both(0.002, -2), ...lids(1), gaze: [0, 0], mouth: line(0.074, 0.0092) },
  bigSmile: { ...both(0.006, -5), ...lids(1.02), gaze: [0, 0], mouth: open(0.084, 0.013, 0.029) },
  laugh: { ...both(0.010, -8), ...lids(1.04), gaze: [0, 0], mouth: open(0.062, 0.0105, 0.034) },
  focused: { ...both(-0.001, 13), ...lids(0.86), gaze: [0, -0.003], mouth: line(0.044, -0.0010) },
  determined: { ...both(-0.003, 19), ...lids(0.90), gaze: [0, 0], mouth: line(0.066, 0.0062) },
  thoughtful: { browR: brow(0.010, -10), browL: brow(0.001, 3), ...lids(1), gaze: [0.0055, 0.0050], mouth: line(0.036, -0.0025) },
  sceptical: { browR: brow(-0.008, 10), browL: brow(0.015, -12), lidR: 0.58, lidL: 0.84, gaze: [0.002, 0], mouth: line(0.046, -0.0035) },
  surprised: { ...both(0.013, -16), ...lids(1.45), gaze: [0, 0], mouth: open(0.036, 0, 0.036) },
  frustrated: { ...both(-0.006, 27), ...lids(0.74), gaze: [0, -0.001], mouth: line(0.062, -0.0135) },
  strained: { ...both(-0.006, 25), ...lids(0.52), gaze: [0, 0], mouth: open(0.066, -0.005, 0.021) },
  tired: { ...both(0.001, -17), ...lids(0.52), gaze: [0, -0.004], mouth: line(0.044, -0.0055) },
};
