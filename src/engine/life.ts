import { Chance } from '../shapes/chance.ts';
import type { Moment } from './moment.ts';
import { clockAt, curve, roundsIn, wrap, type Clock } from './time.ts';

export interface LifeOptions {
  /** 0 = none, 1 = lively. */
  strength: number;
  seed: number;
  duration: number;
  loop: boolean;
  /** Sitting: the hips stay on the seat. */
  sits: boolean;
  /** Hands with nothing to hold on to, which swing a little after the body. */
  free: { L: boolean; R: boolean };
}

/** In faster than out, with a rest when the air is out. 0 = empty, 1 = full. */
const BREATH = curve([[0, 0], [0.40, 1], [0.46, 1], [0.92, 0], [1, 0]]);
/** Eyelids: down in two frames, up in three. */
const BLINK = curve([[0, 1], [0.085, 0], [0.125, 0], [0.27, 1]]);
const BLINK_LONG = 0.27;

/**
 * What a figure does when it does nothing: it breathes, blinks, shifts its weight, looks about.
 * Head and arms come a little after the body, and the eyes go before the head.
 */
export function lifeOf({ strength: k, seed, duration, loop, sits, free }: LifeOptions): (t: number) => Moment {
  if (k <= 0) return () => ({});
  const chance = new Chance(seed, 'life');
  const sway = { a: chance.next(), b: chance.next(), c: chance.next(), d: chance.next() }, side = chance.next() < 0.5 ? 1 : -1;
  const wave = (clock: Clock, seconds: number, phase: number) => Math.sin(2 * Math.PI * (clock.rounds(seconds) + phase));
  const breathe = (clock: Clock) => BREATH(wrap(clock.rounds(3.8) + 0.1, 1));

  // Blinks come at uneven times, about every 2.4 seconds, now and then two in a row.
  const blinks: number[] = [], many = roundsIn(2.4, duration, true), each = duration / many;
  for (let i = 0; i < many; i++) {
    const at = (i + chance.between(0.25, 0.80)) * each;
    blinks.push(at);
    if (chance.next() < 0.22 && each > 1.6) blinks.push(at + 0.34);
  }
  // A few looks, each held for a while. The first belongs to a blink, as with people.
  const turns = Math.max(2, roundsIn(1.7, duration, true));
  const looks = Array.from({ length: turns }, (_, i) => ({
    at: i === 0 ? blinks[0]! + 0.04 : wrap(blinks[0]! + ((i + chance.between(-0.18, 0.18)) * duration) / turns, duration),
    x: i === 0 ? 0 : chance.between(0.0008, 0.0024) * (i % 2 ? side : -side), y: i === 0 ? 0 : chance.between(-0.0012, 0.0006),
  })).sort((a, b) => a.at - b.at);
  /** Where the eyes are; `take` seconds to get there: the eyes dart, the head follows. */
  const looking = (t: number, take: number): [number, number] => {
    const now = loop ? wrap(t, duration) : t;
    let i = looks.length - 1;
    while (i >= 0 && looks[i]!.at > now) i--;
    const to = looks[i < 0 ? looks.length - 1 : i]!, from = looks[(i < 0 ? looks.length - 1 : i) - 1] ?? looks.at(-1)!;
    const since = i < 0 ? now + duration - to.at : now - to.at, u = Math.min(1, since / take), share = u * u * (3 - 2 * u);
    return [from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share];
  };

  return (t) => {
    const clock = clockAt(t, duration, loop), later = (delay: number) => clockAt(t - delay, duration, loop);
    const air = breathe(clock), airLater = breathe(later(0.16)), lean = (c: Clock) => wave(c, 5, sway.a), weight = lean(clock), weightLater = lean(later(0.22));
    const [gx, gy] = looking(t, 0.10), [hx, hy] = looking(t - 0.05, 0.55);
    const lids = blinks.reduce((low, at) => { const since = loop ? wrap(t - at, duration) : t - at; return since >= 0 && since < BLINK_LONG ? Math.min(low, BLINK(since)) : low; }, 1);
    const body = sits ? 0.35 : 1;
    const arm = (s: 1 | -1): NonNullable<Moment['joints']>[keyof NonNullable<Moment['joints']>] => [-0.9 * k * airLater + 0.8 * k * weightLater * body, 0, s * 1.5 * k * airLater - 0.9 * k * weightLater * body];
    return {
      // The weight goes from one leg to the other: the hips go across, the chest tips back over them.
      shift: sits ? [0, 0, 0] : [0.011 * k * weight, 0, 0.003 * k * wave(clock, 5, sway.b)],
      stretch: { chest: 1 + 0.022 * k * air, neck: 1 + 0.012 * k * air },
      joints: {
        hips: sits ? [0, 0, 0] : [0, 0.7 * k * weight, 0.8 * k * weight],
        spine: [0.5 * k * wave(clock, 5, sway.b) * body, 0, -1.3 * k * weight * body],
        chest: [-1.1 * k * air, 0.8 * k * weightLater * body, -0.3 * k * weight * body],
        neck: [0.7 * k * airLater, 90 * k * hx, 0.6 * k * weightLater * body],
        // Drift, a nod with the breath, and following the eyes.
        head: [0.5 * k * airLater + 0.7 * k * wave(clock, 2.6, sway.c) - 260 * k * hy, 0.5 * k * wave(clock, 5, sway.d) + 480 * k * hx, 1.1 * k * wave(clock, 5, sway.c + 0.2)],
        ...(free.L ? { shoulderL: arm(1), elbowL: [-1.8 * k * breathe(later(0.30)), 0, 0], wristL: [0, 0, 1.4 * k * lean(later(0.42))] } : {}),
        ...(free.R ? { shoulderR: arm(-1), elbowR: [-1.8 * k * breathe(later(0.30)), 0, 0], wristR: [0, 0, 1.4 * k * lean(later(0.42))] } : {}),
      },
      face: { lids, gaze: [gx * k * 1.2, gy * k * 1.2], brows: 0.0010 * k * wave(clock, 5, sway.d) - 0.0012 * (1 - lids) },
    };
  };
}
