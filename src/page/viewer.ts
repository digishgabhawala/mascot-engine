import { MascotRenderer, buildStage, parseScene, type BuiltStage } from '../engine/index.ts';

/** `npm run dev`: pick a scene file, move through time, or play it. */
const scenes = import.meta.glob<unknown>('../../scenes/*.json', { eager: true, import: 'default' });
const nameOf = (path: string) => path.split('/').pop()!.replace('.json', '');
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const select = byId<HTMLSelectElement>('scene'), time = byId<HTMLInputElement>('time'), play = byId<HTMLButtonElement>('play');
const error = byId('error'), note = byId('note');
const renderer = new MascotRenderer();
byId('view').append(renderer.canvas);
let stage: BuiltStage | undefined, playing = 0;

const guard = (work: () => void) => () => {
  try { error.textContent = ''; work(); } catch (e) { error.textContent = e instanceof Error ? e.message : String(e); }
};
const draw = guard(() => {
  if (!stage) return;
  const start = performance.now();
  stage.setTime(Number(time.value));
  renderer.render(stage);
  renderer.readPixels();
  note.textContent = `t = ${Number(time.value).toFixed(2)} s, drawn in ${Math.round(performance.now() - start)} ms`;
});
const load = guard(() => {
  const spec = parseScene(scenes[select.value]);
  stage?.dispose();
  stage = undefined;
  stage = buildStage(spec);
  time.max = String(stage.moving?.duration ?? 4);
  time.value = String(spec.t);
  history.replaceState(null, '', `#${nameOf(select.value)}`);
  draw();
});

for (const path of Object.keys(scenes)) select.add(new Option(nameOf(path), path));
const wanted = Object.keys(scenes).find((p) => nameOf(p) === location.hash.slice(1));
if (wanted) select.value = wanted;
select.addEventListener('change', load);
time.addEventListener('input', draw);
play.addEventListener('click', () => {
  play.textContent = playing ? 'Play' : 'Stop';
  if (playing) { cancelAnimationFrame(playing); playing = 0; return; }
  const start = performance.now() - Number(time.value) * 1000;
  const next = () => {
    time.value = String(((performance.now() - start) / 1000) % Number(time.max));
    draw();
    playing = requestAnimationFrame(next);
  };
  next();
});
load();
