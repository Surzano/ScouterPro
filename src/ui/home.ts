import { BRAND } from '../brand';
import { filesFromDrop } from '../film/drop';
import { describeFilm, filmRefs, matchFilm } from '../film/match';
import { FILM_ACCEPT, loadFilm } from '../film/sources';
import { playLogCsv } from '../data/playlog';
import { createSession, fileSafe, gameLabel } from '../model/session';
import { gameTitle, type AppContext } from '../state/app';
import { downloadText, listSessions, loadSession, parseSessionFile, sessionFileText, SessionFileError, type SessionSummary } from '../state/storage';
import { confirmDialog } from './dialog';
import { append, h, icon, ICONS, type Child } from './dom';
import type { Screen } from './screen';
import { openStatsDialog } from './stats-dialog';
import { toast } from './toast';
import { topBar } from './top-bar';

function step(num: number, title: string, hint: string, ...body: Child[]): HTMLElement {
  return h(
    'section',
    { class: 'step', attrs: { 'aria-labelledby': `step-${num}` } },
    h('div', { class: 'step-num', attrs: { 'aria-hidden': 'true' } }, String(num)),
    h('div', { class: 'step-body' },
      h('h2', { class: 'step-title', attrs: { id: `step-${num}` } }, title),
      h('p', { class: 'step-hint' }, hint),
      ...body,
    ),
  );
}

function ago(iso: string): string {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(mins) || mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function isBlank(s: { opponent: string; tags: unknown[]; stats: unknown; films: unknown[] }): boolean {
  return !s.opponent && s.tags.length === 0 && !s.stats && s.films.length === 0;
}

export function createHomeScreen({ app, session }: AppContext): Screen {
  // ---------- who we're scouting ----------
  const opponentInput = h('input', {
    class: 'field-input',
    attrs: { id: 'opponent', type: 'text', placeholder: 'e.g. Riverside Hawks', autocomplete: 'off' },
    on: { input: () => session.update(() => ({ opponent: opponentInput.value })) },
  });
  const dateInput = h('input', {
    class: 'field-input',
    attrs: { id: 'game-date', type: 'date' },
    on: { input: () => session.update(() => ({ gameDate: dateInput.value })) },
  });
  const who = h('div', { class: 'who' },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Opponent'), opponentInput),
    h('label', { class: 'field field-date' }, h('span', { class: 'field-label' }, 'Game date (the film you are watching)'), dateInput),
  );

  // ---------- continue where you left off ----------
  const recentBox = h('section', { class: 'recent', attrs: { 'aria-label': 'Continue where you left off' } });

  async function continueSession(summary: SessionSummary): Promise<void> {
    const saved = await loadSession(summary.id);
    if (!saved) { toast("Couldn't open that game.", 'warn'); return; }
    session.load(saved);
    app.set({ clips: [], filmLabel: '', filmProblems: [], filmWarning: '' });
    toast(`Opened ${gameTitle(saved) || 'game'}`, 'info');
  }

  function renderRecent(): void {
    const current = session.session;
    const others = app.get().recent.filter((r) => r.id !== current.id);
    recentBox.replaceChildren();
    if (!isBlank(current)) {
      append(recentBox, h('div', { class: 'recent-current' },
        h('span', {}, h('strong', {}, 'Working on: '), gameTitle(current) || 'Untitled game', ` · ${current.tags.length} tags`),
        h('button', {
          class: 'btn btn-small', text: 'Start a new game', attrs: { type: 'button' },
          on: { click: () => { session.load(createSession()); app.set({ clips: [], filmLabel: '', filmProblems: [], filmWarning: '' }); } },
        }),
      ));
    }
    if (!others.length) return;
    append(recentBox,
      h('h2', { class: 'recent-title' }, isBlank(current) ? 'Continue where you left off' : 'Other games'),
      h('div', { class: 'recent-list' }, ...others.slice(0, 3).map((r) =>
        h('button', { class: 'recent-card', attrs: { type: 'button' }, on: { click: () => void continueSession(r) } },
          h('strong', {}, gameTitle(r) || 'Untitled game'),
          h('span', {}, `${r.tagCount} tags · ${ago(r.updatedAt)}`),
          h('span', { class: 'recent-go' }, 'Continue ›'),
        ),
      )),
    );
  }

  // ---------- step 1: stats ----------
  const statsStatus = h('div', { class: 'film-status' });
  const statsBtnText = h('span', {}, 'Load their stats');
  const statsStep = step(1, 'Load their stats', 'Optional but recommended. Box scores from Hudl, MaxPreps or a stat sheet build your "Watch for" list.',
    statsStatus,
    h('div', { class: 'step-actions' },
      h('button', { class: 'btn btn-big', attrs: { type: 'button' }, on: { click: () => openStatsDialog(session) } }, statsBtnText),
    ),
  );

  // ---------- step 2: film ----------
  const fileInput = h('input', { attrs: { type: 'file', accept: FILM_ACCEPT, multiple: true, hidden: true } });
  const folderInput = h('input', { attrs: { type: 'file', webkitdirectory: true, multiple: true, hidden: true } });
  const filmStatus = h('div', { class: 'film-status', attrs: { 'aria-live': 'polite' } });

  async function openFiles(files: File[], label: string): Promise<void> {
    filmStatus.replaceChildren(h('p', { class: 'status-working' }, 'Opening film…'));
    const { clips, problems } = await loadFilm(files);
    if (!clips.length) {
      app.set({ filmProblems: problems });
      return;
    }
    const s = session.session;
    const match = matchFilm(s.films, clips);
    if (match.status === 'new' || (match.status === 'different' && s.tags.length === 0)) {
      session.update(() => ({ films: filmRefs(clips) }));
    }
    app.set({
      clips, filmLabel: label, filmProblems: problems,
      filmWarning: match.status === 'size-mismatch' || match.status === 'different' ? match.message : '',
    });
  }

  function folderLabel(files: File[]): string {
    return (files[0]?.webkitRelativePath ?? '').split('/')[0] || 'the folder';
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
  const filmStep = step(2, 'Open the game film', 'Pick the file you downloaded from Hudl: one MP4, or the ZIP of clips. No need to unzip it.',
    filmStatus,
    h('div', { class: 'step-actions' },
      h('button', { class: 'btn btn-big', attrs: { type: 'button' }, on: { click: () => fileInput.click() } }, icon(ICONS.video), pickFileText),
      h('button', { class: 'btn btn-big', attrs: { type: 'button' }, on: { click: () => folderInput.click() } }, icon(ICONS.folder), h('span', {}, 'Open a folder of clips')),
    ),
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

  // ---------- step 3: watch ----------
  const startBtn = h('button', { class: 'btn btn-primary btn-huge', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'film' }) } },
    icon(ICONS.play), h('span', {}, 'Start watching'));
  const startHint = h('p', { class: 'step-hint start-hint' });
  const moreBtns = h('div', { class: 'step-more' },
    h('button', { class: 'btn btn-small', text: 'Their tendencies', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'tendencies' }) } }),
    h('button', { class: 'btn btn-small', text: 'Scouting report', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'report' }) } }),
  );
  const watchStep = step(3, 'Watch and tap', 'Play the film and tap a few buttons for each possession.', startHint, h('div', { class: 'step-actions' }, startBtn), moreBtns);

  // ---------- files ----------
  const sessionInput = h('input', { attrs: { type: 'file', accept: '.json,application/json', hidden: true } });
  sessionInput.addEventListener('change', () => {
    const file = sessionInput.files?.[0];
    sessionInput.value = '';
    if (!file) return;
    void file.text().then(async (text) => {
      try {
        const opened = parseSessionFile(text);
        if (!isBlank(session.session) && session.session.id !== opened.id) {
          const ok = await confirmDialog('Open session file?', `This opens "${gameTitle(opened) || file.name}". The game you have open now is already saved.`, 'Open it');
          if (!ok) return;
        }
        session.load(opened);
        session.save();
        app.set({ clips: [], filmLabel: '', filmProblems: [], filmWarning: '' });
        toast(`Opened ${gameTitle(opened) || file.name}: ${opened.tags.length} tags`);
      } catch (err) {
        toast(err instanceof SessionFileError ? err.message : "Couldn't open that file.", 'warn', 3000);
      }
    });
  });

  const tools = h('section', { class: 'home-tools', attrs: { 'aria-label': 'Files' } },
    h('button', {
      class: 'btn btn-small', text: 'Download play log (.csv)', attrs: { type: 'button' },
      on: {
        click: () => {
          const s = session.session;
          if (!s.tags.length) { toast('Tag some possessions first.', 'info'); return; }
          downloadText(`${fileSafe(gameLabel(s))} play log.csv`, playLogCsv(s.tags, gameLabel(s)), 'text/csv');
        },
      },
    }),
    h('button', {
      class: 'btn btn-small', text: 'Save session file', attrs: { type: 'button' },
      on: { click: () => downloadText(`${fileSafe(gameLabel(session.session))} session.json`, sessionFileText(session.session), 'application/json') },
    }),
    h('button', { class: 'btn btn-small', text: 'Open session file', attrs: { type: 'button' }, on: { click: () => sessionInput.click() } }),
    h('button', { class: 'btn btn-small', text: 'How to download film from Hudl', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'help' }) } }),
    sessionInput,
  );

  // ---------- render ----------
  function render(): void {
    const s = session.session;
    const a = app.get();
    if (document.activeElement !== opponentInput) opponentInput.value = s.opponent;
    if (document.activeElement !== dateInput) dateInput.value = s.gameDate;

    statsStatus.replaceChildren();
    if (s.stats) {
      append(statsStatus, h('p', { class: 'status-ok' }, icon(ICONS.check), h('span', {}, `${s.roster.length} players from ${s.stats.sources.join(', ')}`)));
      statsBtnText.textContent = 'Load different stats';
    } else statsBtnText.textContent = 'Load their stats';
    statsStep.classList.toggle('is-done', !!s.stats);

    const ready = a.clips.length > 0;
    filmStatus.replaceChildren();
    if (ready) {
      append(filmStatus, h('p', { class: 'status-ok' }, icon(ICONS.check),
        h('span', {}, a.clips.length === 1 ? `Ready: ${a.clips[0]?.name ?? ''}` : `Ready: ${a.clips.length} clips from ${a.filmLabel}`)));
    } else if (s.films.length) {
      append(filmStatus, h('p', { class: 'status-note' }, `Open "${describeFilm(s.films)}" again to keep watching.`));
    }
    if (a.filmWarning) append(filmStatus, h('p', { class: 'status-problem' }, a.filmWarning));
    append(filmStatus, ...a.filmProblems.map((p) => h('p', { class: 'status-problem' }, p)));
    pickFileText.textContent = ready ? 'Open different film' : 'Open a video or ZIP file';
    filmStep.classList.toggle('is-done', ready);

    startBtn.disabled = !ready;
    startHint.textContent = ready ? (s.tags.length ? `${s.tags.length} possessions tagged so far.` : '') : 'Open the game film first (step 2).';
    moreBtns.hidden = s.tags.length === 0 && !s.stats;
    renderRecent();
  }

  const offSession = session.store.subscribe((s, prev) => {
    if (s.id !== prev.id || s.stats !== prev.stats || s.roster !== prev.roster || s.films !== prev.films || s.tags.length !== prev.tags.length
      || s.opponent !== prev.opponent || s.gameDate !== prev.gameDate) render();
  });
  const offApp = app.subscribe((s, prev) => {
    if (s.clips !== prev.clips || s.filmProblems !== prev.filmProblems || s.filmWarning !== prev.filmWarning || s.recent !== prev.recent) render();
  });
  void listSessions().then((recent) => app.set({ recent }));
  render();

  const el = h('div', { class: 'home-screen' },
    topBar(),
    h('main', { class: 'home-main' },
      h('div', { class: 'home-heading' },
        h('h1', { class: 'home-title' }, 'Scout a game'),
        h('p', { class: 'home-program' }, `${BRAND.program} · ${BRAND.town}`),
      ),
      recentBox,
      who,
      h('div', { class: 'steps' }, statsStep, filmStep, watchStep),
      tools,
    ),
  );

  return { el, destroy: () => { offSession(); offApp(); } };
}
