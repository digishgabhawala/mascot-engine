/** What a mascot, pose, prop or backdrop file may import. */
export * from './types.ts';
export * from './define.ts';
export { applyPose, blendFaces, blendPoses, jointRotation } from './pose.ts';
export { createRig, type RigPlan } from './rig.ts';
export { LINE, STYLE, type LineName, type LineWeight } from './style.ts';
export { Ink, Surface, shadeOf, surface, type SurfaceOptions } from './surface.ts';
