import { curve, defineMove, mirrorPose, swingSideways, type Pose } from '../engine/kit.ts';

/**
 * Right arm: elbow out at the side, forearm up, palm to the front. The upper arm is turned about its
 * own length, so the elbow folds the way an elbow does, on the way up and down as well.
 */
const RAISED: Pose = { joints: { shoulderR: [-92, -31, -84], elbowR: [-112, 0, 0], wristR: [0, 0, 0] }, handTwist: { R: 0 }, hands: { R: 'open' } };
const SWING = 0.46, UP = 0.80, DOWN = 1.05;

export default defineMove({
  id: 'wave', says: 'raises one hand beside his head and waves; for hello, thanks, a new start', times: 3, needs: 'free',
  length: (times) => UP + times * SWING + DOWN,
  create({ side, times, strength: k, pose, face }) {
    const found = pose('wave') ?? RAISED, up = side === 'R' ? found : mirrorPose(found), m = side === 'R' ? -1 : 1, end = UP + times * SWING;
    // The arm unfolds from the shoulder: each part starts and arrives a little after the one before it.
    const part = (late: number, over: number) => curve([[late, 0], [late + 0.14, -0.04], [0.62 + late, 1 + over], [0.80 + late, 1], [end - 0.10 + late * 0.8, 1], [end + 0.04 + late, 1 + over * 0.4], [end + 0.68 + late, -0.03], [end + DOWN, 0]]);
    const shoulder = part(0, 0.05), elbow = part(0.07, 0.07), wrist = part(0.11, 0.08);
    // The swing grows out of the raising and dies down in the lowering.
    const much = curve([[0.50, 0], [0.92, 1], [end - 0.16, 1], [end + 0.20, 0]]), swing = (s: number) => much(s) * Math.sin((2 * Math.PI * (s - 0.62)) / SWING);
    const body = curve([[0, 0], [0.18, -0.25], [0.78, 1], [end, 1], [end + 0.80, 0]]), head = curve([[0.08, 0], [0.26, -0.2], [0.94, 1], [end + 0.10, 1], [end + 0.90, 0]]);
    const glad = curve([[0.16, 0], [0.42, 1], [end + 0.40, 1], [end + 0.76, 0]]), happy = face('bigSmile', 'grin'), a = `shoulder${side}` as const, b = `elbow${side}` as const, c = `wrist${side}` as const;
    return (s) => ({
      toward: {
        // Forearm and hand swing from side to side, the hand a little after the arm.
        pose: { ...up, joints: { ...up.joints, [b]: swingSideways(up, b, m * 17 * k * swing(s)), [c]: swingSideways(up, c, m * 15 * k * swing(s - 0.075)) } },
        share: { [a]: shoulder(s), [b]: elbow(s), [c]: wrist(s) },
      },
      hands: s > 0.34 && s < end + 0.42 ? { [side]: 'open' as const } : {},
      shift: [-m * 0.012 * k * body(s), 0, 0],
      joints: {
        hips: [0, 0, -m * 1.2 * k * body(s)], spine: [0, 0, m * 2.2 * k * body(s)], chest: [0, m * 3 * k * body(s), m * 0.8 * k * body(s)],
        neck: [0, 0, -m * 1.5 * k * head(s)], head: [-1.5 * k * head(s), 0, -m * (4.5 * k * head(s) + 1.2 * k * swing(s - 0.12))],
      },
      face: { ...(happy ? { to: happy, share: glad(s) } : {}), brows: 0.003 * k * glad(s) },
    });
  },
});
