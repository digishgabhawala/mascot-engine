import { MascotRenderer, buildStage, parseScene, type BuiltStage, type SceneInput } from '../engine/index.ts';
import { makeFile, type FileKind } from './save.ts';
import { readSlides, type SlideList } from './slides.ts';

/** `npm run dev`, or the page made by `npm run build`: pick a scene or a set of slides, move through it, and save it. */
const scenes = import.meta.glob<SceneInput>('../../scenes/*.json', { eager: true, import: 'default' });
const slides = import.meta.glob<SlideList>('../../scenes/slides/*.json', { eager: true, import: 'default' });
const nameOf = (path: string) => path.split('/').pop()!.replace('.json', '');
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const select = byId<HTMLSelectElement>('scene'), time = byId<HTMLInputElement>('time'), page = byId<HTMLInputElement>('page'), play = byId<HTMLButtonElement>('play');
const error = byId('error'), note = byId('note'), progress = byId<HTMLProgressElement>('progress'), cancel = byId<HTMLButtonElement>('cancel'), twos = byId<HTMLInputElement>('twos');
const save: Record<FileKind, HTMLButtonElement> = { png: byId('png'), mp4: byId('mp4'), pdf: byId('pdf') };
const canvas = document.createElement('canvas'), renderer = new MascotRenderer(canvas);
byId('view').append(canvas);
let stage: BuiltStage | undefined, playing = 0;

const say = (e: unknown) => { error.textContent = e instanceof Error ? e.message : String(e); };
const guard = (work: () => void) => () => { try { error.textContent = ''; work(); } catch (e) { say(e); } };
const list = () => slides[select.value];
/** The scene that is shown: the chosen one, or one slide of the chosen set. */
const shown = (): SceneInput => { const l = list(); return l ? readSlides(l)[Number(page.value) - 1]! : scenes[select.value]!; };

const draw = guard(() => {
  if (!stage) return;
  const start = performance.now();
  stage.setTime(Number(time.value));
  if (playing) renderer.render(stage, 'film', { film: true }); else renderer.render(stage);
  renderer.readPixels();
  note.textContent = `t = ${Number(time.value).toFixed(2)} s, drawn in ${Math.round(performance.now() - start)} ms`;
});
const load = guard(() => {
  if (playing) stop();
  const spec = parseScene(shown());
  stage?.dispose();
  stage = undefined;
  stage = buildStage(spec);
  time.max = String(stage.moving?.duration ?? 4);
  time.value = String(spec.t);
  save.mp4.disabled = !stage.moving;
  save.mp4.title = stage.moving ? '' : 'This scene does not move';
  history.replaceState(null, '', `#${nameOf(select.value)}`);
  draw();
});
const choose = guard(() => {
  const l = list();
  page.parentElement!.hidden = !l;
  page.value = '1';
  page.max = String(l?.slides.length ?? 1);
  load();
});
function stop(): void { cancelAnimationFrame(playing); playing = 0; play.textContent = 'Play'; }

/** Makes the file in a worker and hands it to the browser's downloads. */
async function saveAs(kind: FileKind): Promise<void> {
  const control = new AbortController(), buttons = Object.values(save), were = buttons.map((b) => b.disabled), name = nameOf(select.value), l = list();
  const abort = () => { control.abort(); };
  error.textContent = '';
  progress.value = 0;
  buttons.forEach((b) => { b.disabled = true; });
  progress.hidden = cancel.hidden = false;
  cancel.addEventListener('click', abort);
  try {
    const input = kind === 'pdf' && l ? l : { ...shown(), t: Number(time.value) };
    const file = await makeFile(kind, input, { signal: control.signal, twos: twos.checked, onProgress: (share) => { progress.value = share; } });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `${name}${kind === 'png' && l ? `-${page.value.padStart(2, '0')}` : ''}.${kind}`;
    link.click();
    setTimeout(() => { URL.revokeObjectURL(link.href); }, 60_000);
  } catch (e) { if (!control.signal.aborted) say(e); } finally {
    cancel.removeEventListener('click', abort);
    progress.hidden = cancel.hidden = true;
    // Another scene may have been chosen meanwhile.
    buttons.forEach((b, i) => { b.disabled = b === save.mp4 ? !stage?.moving : were[i]!; });
  }
}

const group = (label: string, paths: string[]) => { const g = document.createElement('optgroup'); g.label = label; g.append(...paths.map((p) => new Option(nameOf(p), p))); select.append(g); };
group('Scenes', Object.keys(scenes));
group('Slides', Object.keys(slides));
const wanted = [...Object.keys(scenes), ...Object.keys(slides)].find((p) => nameOf(p) === location.hash.slice(1));
if (wanted) select.value = wanted;
select.addEventListener('change', choose);
page.addEventListener('change', load);
time.addEventListener('input', draw);
play.addEventListener('click', () => {
  if (playing) { stop(); draw(); return; }
  play.textContent = 'Stop';
  const start = performance.now() - Number(time.value) * 1000;
  const next = () => {
    playing = requestAnimationFrame(next);
    time.value = String(((performance.now() - start) / 1000) % Number(time.max));
    draw();
  };
  next();
});
for (const kind of Object.keys(save) as FileKind[]) save[kind].addEventListener('click', () => { void saveAs(kind); });
choose();
