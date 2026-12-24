/**
 * The look, in one place. Line widths are metres on the mascot, so lines grow with the figure in a
 * close-up, though not quite as fast (see `closeUp`). Within one picture a width is the same
 * everywhere: it is measured at the mascot's distance and does not thin out for things further away.
 */
export const LINE = {
  /** 0.009 of a 1.75 m mascot: silhouettes, hems, limbs over the body. */
  heavy: 0.0158,
  /** 0.004: lids, nose, mouth, hair against face. */
  medium: 0.007,
  /** 0.0024: seams, folds, between fingers. */
  fine: 0.0042,
  none: 0,
} as const;
export type LineName = keyof typeof LINE;
export type LineWeight = LineName | number;

export const lineWidth = (w: LineWeight): number => (typeof w === 'number' ? w : LINE[w]);

export const STYLE = {
  ink: '#000000',
  /**
   * An illustrator does not enlarge the pen together with the figure. Where the picture shows less
   * than `fullFrom` metres of height, widths are multiplied by (height / fullFrom) ^ power: 1 for a
   * full figure, about 0.72 for head and shoulders.
   */
  closeUp: { fullFrom: 1.9, power: 0.35 },
  /** Outlines are this share heavier on the side away from the light and this share lighter on the lit side. */
  lineSwell: 0.16,
  /** Light trim: where it comes from in the picture (right, up), and how far (metres) it reaches in from the edge. */
  trimFrom: [-0.6, 0.8],
  trimWidth: 0.0125,
  /** The trim is drawn only where whatever lies beyond the edge is this far (metres) behind. */
  trimClear: 0.02,
  /**
   * Share of an outline drawn inside the shape it belongs to. Some must be, or the line would pinch
   * where two shapes nearly touch. Thin parts can set their own `inside`.
   */
  outlineInside: 0.35,
  /** Same-colour parts: a line starts when one is this far (metres) in front of the other... */
  foldStart: 0.012,
  /** ...and reaches full width at this distance, so the ends taper like a pen stroke. */
  foldFull: 0.035,
  /** An inward corner gets its `crease` line from this many degrees... */
  creaseStart: 50,
  /** ...and full width from here. */
  creaseFull: 100,
  /** The light is fixed to the camera: this many degrees above it and to the left of the picture. */
  lightAbove: 35,
  lightLeft: 15,
  /** A surface turns to its shadow colour where dot(normal, light) falls below this. */
  shadowAt: 0.4,
  /**
   * A part with `casts` drops shadow only on what is within this distance (metres): sleeve on arm,
   * chin on neck. Longer shadows, such as an arm across the trousers, only make a drawing look dirty.
   */
  shadowReach: 0.09,
};

/**
 * Smoothness. The picture is drawn `scale` times larger, `shifts` times over with sub-pixel
 * shifts, and averaged. Shifts smooth nearly level lines far better than a larger scale does.
 */
export const QUALITY = {
  draft: { scale: 2, shifts: 1 },
  normal: { scale: 2, shifts: 4 },
  /** For loops: each picture is seen for a 24th of a second, and half the shifts look the same. */
  film: { scale: 2, shifts: 2 },
  fine: { scale: 3, shifts: 8 },
} as const;
export type Quality = keyof typeof QUALITY;
