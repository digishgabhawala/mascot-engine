import { defineFace, type FaceState, type MouthShape } from '../engine/kit.ts';

const face = (mouth: MouthShape, over: Partial<FaceState> & { raise?: number; tilt?: number } = {}): FaceState => {
  const { raise = 0, tilt = 0, ...rest } = over;
  return {
    brows: { L: { raise, tilt }, R: { raise, tilt } }, eyes: 1, gaze: [0, 0], lids: { L: 0, R: 0 }, mouth, ...rest,
  };
};

export default [
  defineFace('neutral', face('flat')),
  defineFace('smile', face('smile', { raise: 0.2 })),
  defineFace('grin', face('grin', { raise: 0.5 })),
  defineFace('surprised', face('o', { raise: 1, eyes: 1.25 })),
  defineFace('worried', face('frown', { raise: 0.3, tilt: -0.9 })),
  defineFace('angry', face('frown', { raise: -0.6, tilt: 1, lids: { L: 0.2, R: 0.2 } })),
  defineFace('skeptical', face('smirk', { brows: { L: { raise: 1, tilt: 0 }, R: { raise: -0.6, tilt: 0.5 } }, lids: { L: 0, R: 0.3 } })),
  defineFace('asleep', face('flat', { lids: { L: 1, R: 1 } })),
];
