import { filesFromDrop } from '../film/drop';
import { FILM_ACCEPT, loadFilm } from '../film/sources';
import type { AppState, AppStore } from '../state/app';
import { append, h, icon, ICONS, type Child } from './dom';
import type { Screen } from './screen';
import { topBar } from './top-bar';

function step(num: number, title: string, hint: string, ...body: Child[]): HTMLElement {
  return h(
    'section',
    { class: 'step', attrs: { 'aria-labelledby': `step-${num}` } },
    h('div', { class: 'step-num', attrs: { 'aria-hidden': 'true' } }, String(num)),
    h(
      'div',
      { class: 'step-body' },
      h('h2', { class: 'step-title', attrs: { id: `step-${num}` } }, title),
      h('p', { class: 'step-hint' }, hint),
      ...body,
    ),
  );
}

function filmSummary(state: AppState): string {
  const n = state.clips.length;
  if (n === 0) return '';
  return n === 1 ? `Ready: ${state.clips[0]?.name ?? ''}` : `Ready: ${n} clips from ${state.filmLabel}`;
}

export function createHomeScreen(store: AppStore): Screen {
  const initial = store.get();

  // ---------- who we're scouting ----------
  const opponentInput = h('input', {
    class: 'field-input',
    attrs: { id: 'opponent', type: 'text', placeholder: 'e.g. Riverside Hawks', autocomplete: 'off', value: initial.opponent },
    on: { input: () => store.set({ opponent: opponentInput.value }) },
  });
  const dateInput = h('input', {
    class: 'field-input',
    attrs: { id: 'game-date', type: 'date', value: initial.gameDate },
    on: { input: () => store.set({ gameDate: dateInput.value }) },
  });
  const who = h(
    'div',
    { class: 'who' },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Opponent'), opponentInput),
    h('label', { class: 'field field-date' }, h('span', { class: 'field-label' }, 'Game date'), dateInput),
  );

  // ---------- step 2: film ----------
  const fileInput = h('input', { attrs: { type: 'file', accept: FILM_ACCEPT, multiple: true, hidden: true } });
  const folderInput = h('input', { attrs: { type: 'file', webkitdirectory: true, multiple: true, hidden: true } });
  const status = h('div', { class: 'film-status', attrs: { 'aria-live': 'polite' } });

  async function openFiles(files: File[], label: string): Promise<void> {
    status.replaceChildren(h('p', { class: 'status-working' }, 'Opening film…'));
    const { clips, problems } = await loadFilm(files);
    if (clips.length > 0) {
      store.set({ clips, filmLabel: label, filmProblems: problems });
    } else {
      // Keep any film that was already open; just explain what went wrong.
      store.set({ filmProblems: problems });
    }
  }

  function folderLabel(files: File[]): string {
    const first = files[0]?.webkitRelativePath ?? '';
    return first.split('/')[0] || 'the folder';
  }

  fileInput.addEventListener('change', () => {
    const files = [...(fileInput.files ?? [])];
    fileInput.value = '';
    if (files.length) void openFiles(files, files.length === 1 ? (files[0]?.name ?? '') : `${files.length} files`);
  });
  folderInput.addEventListener('change', () => {
    const files = [...(folderInput.files ?? [])];
    folderInput.value = '';
    if (files.length) void openFiles(files, folderLabel(files));
  });

  const pickFileText = h('span', {}, 'Open a video or ZIP file');
  const pickFileBtn = h(
    'button',
    { class: 'btn btn-big', attrs: { type: 'button' }, on: { click: () => fileInput.click() } },
    icon(ICONS.video), pickFileText,
  );
  const pickFolderBtn = h(
    'button',
    { class: 'btn btn-big', attrs: { type: 'button' }, on: { click: () => folderInput.click() } },
    icon(ICONS.folder), h('span', {}, 'Open a folder of clips'),
  );

  const filmStep = step(
    2,
    'Open the game film',
    'Pick the file you downloaded from Hudl: one MP4, or the ZIP of clips. No need to unzip it.',
    status,
    h('div', { class: 'step-actions' }, pickFileBtn, pickFolderBtn),
    fileInput,
    folderInput,
  );
  filmStep.classList.add('drop-target');
  filmStep.addEventListener('dragover', (e) => { e.preventDefault(); filmStep.classList.add('is-dragging'); });
  filmStep.addEventListener('dragleave', (e) => {
    if (!filmStep.contains(e.relatedTarget as Node | null)) filmStep.classList.remove('is-dragging');
  });
  filmStep.addEventListener('drop', (e) => {
    e.preventDefault();
    filmStep.classList.remove('is-dragging');
    if (!e.dataTransfer) return;
    void filesFromDrop(e.dataTransfer).then((files) => {
      const first = files[0];
      const label = first?.webkitRelativePath ? folderLabel(files) : files.length === 1 ? (first?.name ?? '') : `${files.length} files`;
      return openFiles(files, label);
    });
  });

  // ---------- step 1: stats (later milestone) ----------
  const statsStep = step(
    1,
    'Load their stats',
    'Optional. Box scores from Hudl, MaxPreps or a stat sheet build your "Watch for" list.',
    h('div', { class: 'step-actions' }, h('button', { class: 'btn btn-big', text: 'Coming soon', attrs: { type: 'button', disabled: true } })),
  );
  statsStep.classList.add('is-later');

  // ---------- step 3: watch ----------
  const startBtn = h(
    'button',
    { class: 'btn btn-primary btn-huge', attrs: { type: 'button' }, on: { click: () => store.set({ screen: 'film' }) } },
    icon(ICONS.play), h('span', {}, 'Start watching'),
  );
  const startHint = h('p', { class: 'step-hint start-hint' });
  const watchStep = step(3, 'Watch and tap', 'Play the film and tap a few buttons for each possession.', startHint, h('div', { class: 'step-actions' }, startBtn));

  function render(state: AppState): void {
    const ready = state.clips.length > 0;
    status.replaceChildren();
    append(
      status,
      ready ? h('p', { class: 'status-ok' }, icon(ICONS.check), h('span', {}, filmSummary(state))) : null,
      ...state.filmProblems.map((p) => h('p', { class: 'status-problem' }, p)),
    );
    pickFileText.textContent = ready ? 'Open different film' : 'Open a video or ZIP file';
    filmStep.classList.toggle('is-done', ready);
    startBtn.disabled = !ready;
    startHint.textContent = ready ? '' : 'Open the game film first (step 2).';
  }

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.clips !== prev.clips || state.filmProblems !== prev.filmProblems) render(state);
  });
  render(initial);

  const el = h(
    'div',
    { class: 'home-screen' },
    topBar(),
    h(
      'main',
      { class: 'home-main' },
      h('h1', { class: 'home-title' }, 'Scout a game'),
      who,
      h('div', { class: 'steps' }, statsStep, filmStep, watchStep),
    ),
  );

  return { el, destroy: unsubscribe };
}
