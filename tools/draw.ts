import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { SceneInput } from '../src/engine/scene.ts';
import type { Finding } from '../src/check/index.ts';

/** Sends one question to a text model and returns its answer. `seed` makes a second try differ from the first. */
export type Ask = (messages: Message[], options: { seed: number; maxTokens: number; temperature: number }) => Promise<string>;
export interface Message { role: 'system' | 'user' | 'assistant'; content: string }
export type Cards = Record<string, string>;
export interface Choice { name: string; score: number; missing: string[] }
export interface Changes { backdrop?: unknown; face?: unknown; options?: Record<string, unknown> }
type Dict = Record<string, unknown>;

const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const folder = (name: string) => fileURLToPath(new URL(`../scenes/${name}`, import.meta.url));
export const readCards = async (): Promise<Cards> => JSON.parse(await readFile(folder('cards.json'), 'utf8')) as Cards;
export const readApproved = async (name: string): Promise<SceneInput> => JSON.parse(await readFile(folder(`${name}.json`), 'utf8')) as SceneInput;

/** The JSON object in an answer that may have other words around it. */
export function objectIn(text: string): Dict {
  const found = /\{[\s\S]*\}/.exec(text);
  if (!found) throw new Error('no JSON object in the reply');
  const value: unknown = JSON.parse(found[0]);
  if (!isDict(value)) throw new Error('the reply is not a JSON object');
  return value;
}

const choosing = (wanted: string, cards: Cards) => `A LinkedIn post needs a cartoon of our mascot. This is the picture its author wants:
${wanted}

These are the pictures we can draw:
${Object.entries(cards).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

Work in this order.
1. "point": what the wanted picture tells the reader, in one sentence.
2. "candidates": the three pictures from the list that tell this best, each with a reason and a score 0 to 10. Judge by the message and the mood, not by the objects: another object may say the same thing.
3. "missing": objects or actions the message really needs and that the best of the three does not have. Usually none, at most two.
JSON only, no double quotes inside the values: {"point":"...","candidates":[{"name":"...","why":"...","score":0}],"missing":["..."]}`;

/** Reads the answer to `choosing`. Names that are not on the list do not count. */
export function readChoice(text: string, cards: Cards): Choice {
  const answer = objectIn(text), candidates = Array.isArray(answer.candidates) ? answer.candidates.filter(isDict) : [];
  const known = candidates.filter((c) => typeof c.name === 'string' && Object.hasOwn(cards, c.name)).map((c) => ({ name: c.name as string, score: Number(c.score) || 0 }));
  const best = known.sort((a, b) => b.score - a.score)[0];
  if (!best) throw new Error('no picture from the list in the reply');
  return { ...best, missing: Array.isArray(answer.missing) ? answer.missing.filter((m): m is string => typeof m === 'string' && m !== '') : [] };
}

const propsOf = (scene: SceneInput) => (scene.props ?? []) as { id: string; options?: Dict }[];

const adapting = (wanted: string, scene: SceneInput) => `The picture that is wanted: ${wanted}

This approved scene shows it:
${JSON.stringify(scene)}

Choose what to change so that the picture comes closer to the wanted one: the backdrop and its options, the face if the mood differs, and options of the props that are there (${propsOf(scene).map((p) => p.id).join(', ') || 'none'}), such as colours. Two to five changes are enough. Reply with only the changes, as JSON: {"backdrop":{"id":"...","options":{}},"face":"...","options":{"<prop id>":{"<option>":"<value>"}}}. Leave out what stays. Use only names and values from the page.`;

/** Puts changes into an approved scene. Pose, camera and the set of props stay: they are what was approved. */
export function applyChanges(approved: SceneInput, changes: Changes): SceneInput {
  const scene = structuredClone(approved);
  if (isDict(changes.backdrop) && typeof changes.backdrop.id === 'string') {
    const { id, options } = changes.backdrop;
    scene.backdrop = { id, ...(isDict(options) ? { options } : {}) } as SceneInput['backdrop'];
  }
  // His eyes stay on the work, but lids, brows and mouth set for the old mood would spoil the new one.
  if (typeof changes.face === 'string') {
    const old: Dict = isDict(scene.face) ? scene.face : {};
    if (changes.face !== (old.name ?? scene.face)) scene.face = (old.gaze ? { name: changes.face, gaze: old.gaze } : changes.face) as SceneInput['face'];
  }
  if (isDict(changes.options)) for (const prop of propsOf(scene)) {
    const own = changes.options[prop.id];
    if (isDict(own)) prop.options = { ...prop.options, ...own };
  }
  return scene;
}

export interface Planned extends Choice { scene: SceneInput; adapted: boolean }

/**
 * From words to a scene: the model picks the approved scene that says the same, then only changes its details.
 * Changes that never pass the checks are dropped, so what comes out is always a scene that was approved or one that passes.
 */
export async function plan(wanted: string, seed: number, tools: {
  ask: Ask; cards: Cards; menu: string; approved: (name: string) => Promise<SceneInput>; check: (scene: SceneInput) => Finding[] | Promise<Finding[]>; log?: (line: string) => void;
}): Promise<Planned> {
  const { ask, cards, menu, approved, check, log = () => {} } = tools;
  let choice: Choice | undefined, problem = '';
  for (let round = 0; round < 3 && !choice; round++) {
    const text = await ask([{ role: 'user', content: choosing(wanted, cards) }], { seed: seed + round, maxTokens: 700, temperature: 0.3 + 0.1 * round });
    try { choice = readChoice(text, cards); } catch (e) { problem = (e as Error).message; }
  }
  if (!choice) throw new Error(`The text model did not choose a picture: ${problem}`);
  log(`chose ${choice.name} (${choice.score}/10)${choice.missing.length ? `, not in the library: ${choice.missing.join(', ')}` : ''}`);

  const base = await approved(choice.name);
  const messages: Message[] = [{ role: 'system', content: menu }, { role: 'user', content: adapting(wanted, base) }];
  for (let round = 0; round < 3; round++) {
    const text = await ask(messages, { seed: seed + round, maxTokens: 700, temperature: 0.6 });
    let report: string;
    try {
      const scene = applyChanges(base, objectIn(text)), errors = (await check(scene)).filter((f) => f.level === 'error');
      if (!errors.length) return { ...choice, scene, adapted: true };
      report = errors.map((f) => `${f.check}: ${f.problem}. Try: ${f.try}`).join('\n');
    } catch (e) { report = `The changes could not be used: ${(e as Error).message}`; }
    log(`round ${round + 1}: ${report.replace(/\n/g, ' / ').slice(0, 300)}`);
    messages.push({ role: 'assistant', content: text }, { role: 'user', content: `With your changes the checks say:\n${report.slice(0, 1500)}\nSend all changes again, corrected, as JSON only.` });
  }
  log('kept the approved scene as it is');
  return { ...choice, scene: base, adapted: false };
}

/** Talks to Ollama. `free` gives the memory back, unless the model was already loaded by someone else. */
export async function ollama(url: string, model: string): Promise<{ ask: Ask; free: () => Promise<void> }> {
  const call = async (path: string, body?: object): Promise<Dict> => {
    const reply = await fetch(`${url.replace(/\/$/, '')}${path}`, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(280_000) })
      .catch((e: Error) => { throw new Error(`Ollama does not answer at ${url}: ${e.message}`); });
    const text = await reply.text();
    if (!reply.ok) throw new Error(`Ollama refused model ${model} (HTTP ${reply.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Dict;
  };
  const loaded = ((await call('/api/ps')).models ?? []) as { name?: string }[];
  const mine = !loaded.some((m) => m.name === model || m.name === `${model}:latest`);
  return {
    async ask(messages, { seed, maxTokens, temperature }) {
      const reply = await call('/api/chat', { model, messages, stream: false, think: false, ...(mine ? { keep_alive: '2m' } : {}), options: { num_ctx: 24576, num_predict: maxTokens, temperature, seed } });
      return ((reply.message as Dict | undefined)?.content as string | undefined) ?? '';
    },
    async free() { if (mine) await call('/api/generate', { model, keep_alive: 0 }).catch(() => {}); },
  };
}
