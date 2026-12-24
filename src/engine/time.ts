/** Curves over time. Everything here is a pure function, so any moment can be drawn by itself. */

export type Curve = (t: number) => number;

/**
 * A curve through [time, value] points, the way an animator draws one: it comes to rest at both ends
 * and at every high and low point, and runs through the points between without stopping or overshooting.
 * Before the first and after the last point it holds still.
 */
export function curve(points: readonly (readonly [number, number])[]): Curve {
  const n = points.length, x = points.map((p) => p[0]), y = points.map((p) => p[1]);
  const slope = points.slice(1).map((_, i) => (y[i + 1]! - y[i]!) / (x[i + 1]! - x[i]!));
  const m = points.map((_, i) => {
    const a = slope[i - 1], b = slope[i];
    return a === undefined || b === undefined || a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (t) => {
    if (t <= x[0]!) return y[0]!;
    if (t >= x[n - 1]!) return y[n - 1]!;
    let i = 0;
    while (t > x[i + 1]!) i++;
    const h = x[i + 1]! - x[i]!, u = (t - x[i]!) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y[i]! + (u3 - 2 * u2 + u) * h * m[i]! + (3 * u2 - 2 * u3) * y[i + 1]! + (u3 - u2) * h * m[i + 1]!;
  };
}

/** How a change gets from its start (0) to its end (1). */
export const EASES = {
  /** Starts and stops gently. */
  soft: curve([[0, 0], [1, 1]]),
  /** Draws back a little, shoots past, settles: for a decided movement. */
  quick: curve([[0, 0], [0.20, -0.07], [0.62, 1.07], [0.84, 0.985], [1, 1]]),
  /** Arrives early and swings out: for something loose or light. */
  spring: curve([[0, 0], [0.38, 1.16], [0.60, 0.94], [0.80, 1.02], [1, 1]]),
  /** The same speed all the way. */
  even: (x: number) => Math.max(0, Math.min(1, x)),
  /** At once. */
  cut: (x: number) => (x < 0 ? 0 : 1),
} as const satisfies Record<string, Curve>;
export type Ease = keyof typeof EASES;
export const EASE_NAMES = Object.keys(EASES) as [Ease, ...Ease[]];

/** The time of a moving scene. */
export interface Clock {
  /** Seconds since the start. In a loop always below `duration`. */
  t: number;
  duration: number;
  loop: boolean;
  /**
   * Rounds made so far by something that comes round about every `seconds`: 2.25 = a quarter into
   * the third. In a loop the pace is adjusted so that a whole number of rounds fits.
   */
  rounds(seconds: number): number;
}
export function clockAt(t: number, duration: number, loop: boolean): Clock {
  const at = loop ? wrap(t, duration) : t;
  return { t: at, duration, loop, rounds: (seconds) => (at / duration) * roundsIn(seconds, duration, loop) };
}
export const roundsIn = (seconds: number, duration: number, loop: boolean): number => (loop ? Math.max(1, Math.round(duration / seconds)) : duration / seconds);

/** `t` brought into 0..length. */
export const wrap = (t: number, length: number): number => ((t % length) + length) % length;

/** One change in a track: from `at` seconds on the value moves to `to`, takes `take` seconds, and stays there until the next change. */
export interface Key<T> { at: number; to: T; take?: number | undefined; ease?: Ease | undefined }
/** Seconds a change takes when the scene does not say. */
export const TAKE = 0.5;

/** What a track holds at a moment: on the way from one value to the next. `share` can leave 0..1 when the ease overshoots. */
export interface Between<T> { from: T; to: T; share: number }

/**
 * Reads a track. In a loop the last value carries over into the start; otherwise the value before
 * the first change is `before`, what the scene shows without the track.
 */
export function readTrack<T>(keys: readonly Key<T>[], before: T, { t, duration, loop }: Clock): Between<T> {
  const last = keys.length - 1;
  let i = last;
  while (i >= 0 && keys[i]!.at > t) i--;
  if (i < 0 && !loop) return { from: before, to: before, share: 1 };
  const k = i < 0 ? last : i, key = keys[k]!, since = i < 0 ? t + duration - key.at : t - key.at;
  const next = k < last ? keys[k + 1]!.at : loop ? keys[0]!.at + duration : Infinity;
  const take = Math.min(key.take ?? TAKE, next - key.at);
  const from = k > 0 ? keys[k - 1]!.to : loop ? keys[last]!.to : before;
  return { from, to: key.to, share: take > 0 ? EASES[key.ease ?? 'soft'](since / take) : 1 };
}

/** For numbers and lists of numbers. Anything else changes at once. */
export function mixValues<T>({ from, to, share }: Between<T>): T {
  if (typeof from === 'number' && typeof to === 'number') return (from + (to - from) * share) as T;
  if (Array.isArray(from) && Array.isArray(to)) return to.map((v: unknown, i) => mixValues({ from: (from as unknown[])[i], to: v, share })) as T;
  return to;
}
