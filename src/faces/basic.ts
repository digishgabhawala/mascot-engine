import { defineFace, type FaceState, type MouthState } from '../engine/kit.ts';

// Sizes are shares of the mascot's height; see `FaceState`.
const line = (width: number, curve: number): MouthState => ({ kind: 'line', width, curve, open: 0 });
const open = (width: number, curve: number, height: number): MouthState => ({ kind: 'open', width, curve, open: height });

const face = (mouth: MouthState, over: Partial<FaceState> & { raise?: number; tilt?: number; lids?: number } = {}): FaceState => {
  const { raise = 0, tilt = 0, lids = 1, ...rest } = over;
  return { browL: { raise, tilt }, browR: { raise, tilt }, lidL: lids, lidR: lids, gaze: [0, 0], mouth, ...rest };
};

export default [
  defineFace('neutral', face(line(0.036, 0))),
  defineFace('smile', face(line(0.046, 0.009), { raise: 0.001 })),
  defineFace('grin', face(open(0.05, 0.008, 0.015), { raise: 0.004, lids: 1.1 })),
  defineFace('surprised', face(open(0.017, 0, 0.022), { raise: 0.009, tilt: -12, lids: 1.4 })),
  defineFace('worried', face(line(0.04, -0.008), { raise: 0.003, tilt: -22 })),
  defineFace('angry', face(line(0.04, -0.007), { raise: -0.004, tilt: 24, lids: 0.8 })),
  defineFace('skeptical', face(line(0.036, -0.003), { browL: { raise: 0.009, tilt: 8 }, browR: { raise: -0.004, tilt: 12 }, lidR: 0.6 })),
  defineFace('asleep', face(line(0.03, 0.002), { lids: 0 })),
];
