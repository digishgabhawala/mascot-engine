/** Repeatable chance: the same seed and `use` always give the same row of numbers. */
export class Chance {
  private state: number;

  constructor(seed: number, use = '') {
    let h = 2166136261 ^ seed;
    for (const c of `${seed}/${use}`) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
    this.state = h >>> 0;
  }

  /** From 0 up to, but not including, 1. */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  between(low: number, high: number): number { return low + (high - low) * this.next(); }
  /** A whole number, both ends included. */
  whole(low: number, high: number): number { return Math.floor(this.between(low, high + 1)); }
  pick<T>(from: readonly T[]): T { return from[Math.floor(this.next() * from.length)]!; }
  shuffle<T>(from: readonly T[]): T[] {
    const list = [...from];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; }
    return list;
  }
}
