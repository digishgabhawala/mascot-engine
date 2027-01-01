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
/** As a person would write it on one line. */
export const json = (v: unknown): string => (Array.isArray(v) ? `[${v.map(json).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, w]) => `${JSON.stringify(k)}: ${json(w)}`).join(', ')}}` : JSON.stringify(v));
/** A whole file, as the recipes in assets are written: what is short stays on one line. */
export const pretty = (v: unknown, before = ''): string => {
  const line = json(v), deeper = `${before}  `;
  if (line.length + before.length <= 160 || !v || typeof v !== 'object') return line;
  const [open, close, all] = Array.isArray(v) ? ['[', ']', v.map((w) => pretty(w, deeper))] : ['{', '}', Object.entries(v).map(([k, w]) => `${JSON.stringify(k)}: ${pretty(w, deeper)}`)];
  return `${open}\n${all.map((w) => deeper + w).join(',\n')}\n${before}${close}`;
};
/** The usual form of a suggestion. */
export const set = (path: readonly PropertyKey[], to: unknown): string => `set ${pathOf(path)} to ${json(round(to))}`;

/** "the mug runs", but "the blocks run". */
export const the = (name: string, verb: string): string => `the ${name} ${/[^s]s( \d+)?$/.test(name) ? (verb === 'is' ? 'are' : verb.slice(0, -1)) : verb}`;

/** Longer words are compared by their first letters. */
const LETTERS = 40;
/** How many letters must change to get from one word to the other. Two that changed places count once: "widht". */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), before = row;
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2]! + 1 : Infinity));
    [before, row] = [row, next];
  }
  return row[b.length]!;
}

/** Fields and kinds by the names that other programs give them. The first that fits the place counts. */
const MEANT: Readonly<Record<string, readonly string[]>> = {
  at: ['position', 'pos', 'location', 'translate', 'translation', 'offset', 'origin', 'center', 'centre'], size: ['dimensions', 'dimension', 'dims', 'extents'], turn: ['rotation', 'rotate', 'angle', 'angles', 'orientation'],
  look: ['material', 'color', 'colour', 'tone', 'style', 'texture'], tone: ['color', 'colour', 'material'], color: ['colour', 'fill', 'hex'], kind: ['type'], type: ['kind'], parts: ['children', 'elements', 'members'], if: ['visible', 'when', 'condition', 'show'],
  thick: ['thickness', 'depth'], round: ['radius', 'corner', 'corners', 'cornerRadius', 'bevel', 'rounding'], profile: ['points', 'outline', 'path'], path: ['points', 'curve'], points: ['path', 'vertices'], repeat: ['copies', 'count', 'instances'],
  of: ['options', 'choices', 'values', 'enum'], with: ['options', 'settings', 'params', 'arguments'], do: ['behaviour', 'behavior', 'action'], what: ['title', 'name', 'description', 'label'], words: ['tags', 'keywords', 'synonyms'], about: ['description'], default: ['value', 'initial'],
  box: ['cube', 'cuboid', 'block'], ball: ['sphere'], disc: ['cylinder', 'circle'], ring: ['torus', 'donut'], lathe: ['cone', 'revolve', 'vase'], tube: ['pipe', 'cable', 'wire'], plate: ['extrude', 'slab', 'panel', 'polygon'], pen: ['line', 'stroke'], patch: ['decal', 'highlight'],
  table: ['desk', 'tabletop', 'counter'], floor: ['ground'], air: ['sky'],
  'yes/no': ['boolean', 'bool', 'toggle'], choice: ['string', 'enum', 'select'], number: ['float', 'int', 'integer', 'range'], numbers: ['array', 'vector'],
};

/** Moods people and models ask for by another word than the library uses. The first match counts, so the finer moods come first; the broad ones at the end also serve a mascot with few faces. */
const MOODS: Readonly<Record<string, readonly string[]>> = {
  excited: ['thrilled', 'enthusiastic', 'ecstatic', 'elated', 'energized', 'energetic', 'eager'],
  hopeful: ['optimistic', 'inspired', 'expectant', 'dreaming', 'visionary', 'encouraged'],
  curious: ['exploratory', 'interested', 'intrigued', 'engaged', 'inquisitive'],
  proud: ['accomplished', 'fulfilled'],
  relieved: ['calm', 'relaxed', 'peaceful', 'serene'],
  determined: ['confident', 'serious', 'resolute', 'motivated', 'bold'],
  focused: ['analytical', 'concentrated', 'attentive', 'iterative'],
  confused: ['puzzled', 'baffled', 'lost', 'unsure', 'uncertain', 'perplexed'],
  thoughtful: ['pondering', 'reflective', 'thinking', 'contemplative', 'curious', 'confused', 'unsure'],
  sceptical: ['doubtful', 'suspicious', 'cautious'],
  sad: ['disappointed', 'upset', 'regretful', 'discouraged', 'defeated', 'lonely'],
  worried: ['stressed', 'anxious', 'nervous', 'concerned', 'scared', 'overwhelmed', 'afraid', 'tense', 'sad', 'disappointed', 'upset'],
  embarrassed: ['awkward', 'guilty', 'ashamed', 'sheepish', 'apologetic'],
  surprised: ['shocked', 'amazed', 'astonished'],
  frustrated: ['annoyed', 'irritated', 'impatient'],
  angry: ['furious', 'outraged', 'mad'],
  tired: ['exhausted', 'bored', 'sleepy', 'drained'],
  smile: ['satisfied', 'happy', 'content', 'pleased', 'friendly', 'warm', 'calm', 'relaxed', 'peaceful', 'relieved', 'proud', 'hopeful', 'optimistic'],
  bigSmile: ['joyful', 'delighted', 'celebrating', 'triumphant', 'cheerful', 'grateful', 'victorious', 'excited', 'thrilled', 'enthusiastic', 'ecstatic'],
};

/** The names most like `word`, best first. Shared parts count too: "holdingMug" is like "holdMug", and "coffeeMug" like "mug". */
export function nearest(word: string, names: readonly string[], count = 3): string[] {
  for (const other of [MOODS, MEANT]) { const meant = Object.keys(other).find((m) => names.includes(m) && other[m]!.some((o) => o.toLowerCase() === word.toLowerCase())); if (meant) return [meant]; }
  word = word.slice(0, LETTERS);
  const w = word.toLowerCase(), parts = (s: string) => s.split(/(?=[A-Z])|[^A-Za-z]+/).map((p) => p.toLowerCase()).filter((p) => p.length > 2);
  const far = (name: string): number => {
    const n = name.slice(0, LETTERS).toLowerCase(), shared = parts(name.slice(0, LETTERS)).filter((p) => parts(word).some((q) => q.startsWith(p) || p.startsWith(q))).length;
    return distance(w, n) / Math.max(w.length, n.length) - 0.35 * shared - (w.includes(n) || n.includes(w) ? 0.3 : 0);
  };
  return names.map((name) => ({ name, d: far(name) })).filter(({ d }) => d < 0.6).sort((a, b) => a.d - b.d).slice(0, count).map(({ name }) => name);
}
