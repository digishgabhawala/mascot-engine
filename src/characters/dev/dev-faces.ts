import type { BrowState, FaceState, MouthState } from '../../engine/kit.ts';

const line = (width: number, curve: number): MouthState => ({ kind: 'line', width, curve, open: 0 });
const open = (width: number, curve: number, height: number): MouthState => ({ kind: 'open', width, curve, open: height });
const both = (raise: number, tilt: number): Pick<FaceState, 'browL' | 'browR'> => ({ browL: { raise, tilt }, browR: { raise, tilt } });
const brow = (raise: number, tilt: number): BrowState => ({ raise, tilt });

/** Sizes are shares of his height. Changes are measured from `smile`, his everyday face. */
export const DEV_FACES: Record<string, FaceState> = {
  neutral: { ...both(0, 0), lidL: 1, lidR: 1, gaze: [0, 0], mouth: line(0.046, -0.003) },
  smile: { ...both(0, 0), lidL: 1, lidR: 1, gaze: [0, 0], mouth: line(0.066, 0.0064) },
  bigSmile: { ...both(0.002, 0), lidL: 1.1, lidR: 1.1, gaze: [0, 0], mouth: open(0.074, 0.010, 0.020) },
  focused: { ...both(0.003, 16), lidL: 1, lidR: 1, gaze: [0, -0.003], mouth: line(0.048, 0.001) },
  sceptical: { browR: brow(-0.018, -3), browL: brow(0.010, 30), lidR: 0.60, lidL: 0.66, gaze: [0, -0.001], mouth: line(0.041, -0.0075) },
  surprised: { ...both(0.012, -26), lidL: 1.45, lidR: 1.45, gaze: [0, 0], mouth: open(0.038, 0, 0.037) },
  frustrated: { browR: brow(-0.002, 14), browL: brow(0.003, 30), lidR: 0.78, lidL: 0.9, gaze: [0.003, 0], mouth: line(0.063, -0.012) },
};
