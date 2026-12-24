/**
 * The look, in one place. Line widths are pixels on a picture whose shorter
 * side is 1024; they scale with picture size and never with camera distance.
 */
export const LINE = {
  /** Around a whole mascot or prop. */
  outline: 9,
  /** Clothing hems, collar, chin over neck, arm over body. */
  heavy: 7,
  /** Hair against face, ear, fingers seen as separate shapes. */
  medium: 4.5,
  /** Seams, stitching, small folds. */
  thin: 2,
  none: 0,
} as const;
export type LineName = keyof typeof LINE;
export type LineWeight = LineName | number;

export const lineWidth = (w: LineWeight): number => (typeof w === 'number' ? w : LINE[w]);

export const STYLE = {
  ink: '#000000',
  /** Share of an object's outline that is drawn inside its own shape. */
  outlineInside: 0.35,
  /** Same-colour parts: a line starts when one is this far (metres) in front of the other... */
  foldStart: 0.012,
  /** ...and reaches full width at this distance, so the ends taper like a pen stroke. */
  foldFull: 0.05,
  /** An inward corner gets its `crease` line from this many degrees... */
  creaseStart: 50,
  /** ...and full width from here. */
  creaseFull: 100,
  /** Direction towards the light, seen from the camera: right, up, towards the camera. */
  light: [-0.5, 0.62, 0.8] as [number, number, number],
  /** A surface turns to its shadow colour where dot(normal, light) falls below this. */
  shadowAt: 0.12,
  /** Drawn this many times larger, then averaged down. */
  supersample: 3,
};
