/** What a mascot, pose, prop or backdrop file may import. */
export * from './types.ts';
export * from './define.ts';
export type { Moment, Put } from './moment.ts';
export { curve, wrap, type Clock, type Curve } from './time.ts';
export { applyPose, blendFaces, blendPoses, mirrorPose, readPoses, swingSideways } from './pose.ts';
export { createRig, type RigPlan } from './rig.ts';
export { LINE, QUALITY, STYLE, type LineName, type LineWeight, type Quality } from './style.ts';
export { Ink, Surface, lineScale, paintShadow, shadeOf, shadowPatch, surface, type SurfaceOptions } from './surface.ts';
/** For the `options` of props and backdrops. */
export { z } from 'zod';
