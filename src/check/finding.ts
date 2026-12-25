/** What the checks look at: the file itself, hands and what they touch, joints, what things stand on, things inside each other, and the picture. */
export type Check = 'file' | 'reach' | 'joint' | 'stand' | 'overlap' | 'picture';

export interface Finding {
  /** `error`: clearly broken. `warning`: worth a look. */
  level: 'error' | 'warning';
  check: Check;
  /** The things it is about, such as "mug and laptop". */
  what: string;
  problem: string;
  /** How much, in `unit`. Left out where nothing can be measured. */
  amount?: number;
  unit?: 'cm' | '%' | 'degrees';
  /** One change to the scene file, such as: set props[1].position to [0.1, 0, 0.7] */
  try: string;
  /** In a moving scene: the second at which it is worst. */
  at?: number;
}

/** `props[1].position` for ['props', 1, 'position']. */
export const pathOf = (path: readonly PropertyKey[]): string => path.map((p, i) => (typeof p === 'number' ? `[${p}]` : i ? `.${String(p)}` : String(p))).join('');
const round = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : Array.isArray(v) ? v.map(round) : v);
/** The usual form of a suggestion. */
export const set = (path: readonly PropertyKey[], to: unknown): string => `set ${pathOf(path)} to ${JSON.stringify(round(to)).replaceAll(',', ', ')}`;

/** "the mug runs", but "the blocks run". */
export const the = (name: string, verb: string): string => `the ${name} ${/[^s]s( \d+)?$/.test(name) ? (verb === 'is' ? 'are' : verb.slice(0, -1)) : verb}`;

/** How many letters must change to get from one word to the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((next, up, j) => [...next, j ? Math.min(up + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row[b.length]!;
}

/** Moods people and models ask for by another word than the library uses. */
const MOODS: Readonly<Record<string, readonly string[]>> = {
  smile: ['satisfied', 'happy', 'relaxed', 'content', 'calm', 'pleased', 'proud', 'friendly', 'relieved', 'warm', 'peaceful'],
  bigSmile: ['excited', 'joyful', 'delighted', 'thrilled', 'celebrating', 'triumphant', 'cheerful', 'grateful', 'enthusiastic', 'ecstatic'],
  determined: ['confident', 'serious', 'resolute', 'motivated', 'bold'],
  worried: ['stressed', 'anxious', 'nervous', 'sad', 'concerned', 'scared', 'disappointed', 'upset', 'overwhelmed'],
  thoughtful: ['curious', 'pondering', 'reflective', 'thinking', 'unsure', 'confused'],
  surprised: ['shocked', 'amazed', 'astonished'],
  frustrated: ['annoyed', 'irritated'],
  tired: ['exhausted', 'bored', 'sleepy'],
};

/** The names most like `word`, best first. Shared parts count too: "holdingMug" is like "holdMug", and "coffeeMug" like "mug". */
export function nearest(word: string, names: readonly string[], count = 3): string[] {
  const mood = Object.keys(MOODS).find((m) => names.includes(m) && MOODS[m]!.includes(word.toLowerCase()));
  if (mood) return [mood];
  const w = word.toLowerCase(), parts = (s: string) => s.split(/(?=[A-Z])|[^A-Za-z]+/).map((p) => p.toLowerCase()).filter((p) => p.length > 2);
  const far = (name: string): number => {
    const n = name.toLowerCase(), shared = parts(name).filter((p) => parts(word).some((q) => q.startsWith(p) || p.startsWith(q))).length;
    return distance(w, n) / Math.max(w.length, n.length) - 0.35 * shared - (w.includes(n) || n.includes(w) ? 0.3 : 0);
  };
  return names.map((name) => ({ name, d: far(name) })).filter(({ d }) => d < 0.6).sort((a, b) => a.d - b.d).slice(0, count).map(({ name }) => name);
}
