import { FIELD_LABELS, type ColumnMap, type StatField } from '../data/columns';
import { parseDelimited } from '../data/csv';
import { buildStats, gameList, readStatsFile, rosterFromStats, statsView, type RawTable, type StatsImport } from '../data/stats';
import type { SessionController } from '../state/session-controller';
import { openDialog } from './dialog';
import { append, h } from './dom';
import { toast } from './toast';

const STATS_ACCEPT = '.csv,.tsv,.txt,.xlsx,.xlsm,.xml,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const PREVIEW_COLS: { label: string; get: (p: ReturnType<typeof statsView>['players'][number]) => string }[] = [
  { label: '#', get: (p) => p.num },
  { label: 'Player', get: (p) => p.name },
  { label: 'Points', get: (p) => fmt(p.pts) },
  { label: 'Rebounds', get: (p) => fmt(p.reb) },
  { label: 'Assists', get: (p) => fmt(p.ast) },
  { label: '3PT att', get: (p) => fmt(p.tpa) },
  { label: 'Turnovers', get: (p) => fmt(p.to) },
  { label: 'Minutes', get: (p) => fmt(p.min) },
];

function fmt(n: number | null): string {
  return n === null ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** "Load their stats": pick files or paste a table, check it, use it. */
export function openStatsDialog(session: SessionController): void {
  let raws: RawTable[] = [];
  let problems: string[] = [];
  let columnFixes = new Map<string, ColumnMap>();
  let mode: 'totals' | 'averages' | undefined;
  let result: StatsImport | null = null;

  const fileInput = h('input', { attrs: { type: 'file', accept: STATS_ACCEPT, multiple: true, hidden: true } });
  const pasteArea = h('textarea', {
    class: 'field-input paste-area',
    attrs: { rows: 4, placeholder: 'Or copy a stats table from a website or spreadsheet and paste it here', 'aria-label': 'Paste a stats table' },
  });
  const useBtn = h('button', { class: 'btn btn-primary', text: 'Use these stats', attrs: { type: 'button', disabled: true } });
  const out = h('div', { class: 'stats-result', attrs: { 'aria-live': 'polite' } });

  async function loadFiles(files: File[]): Promise<void> {
    out.replaceChildren(h('p', { class: 'status-working' }, 'Reading…'));
    raws = [];
    problems = [];
    columnFixes = new Map();
    mode = undefined;
    for (const file of files) {
      try {
        raws.push(...(await readStatsFile(file)));
      } catch (err) {
        problems.push(err instanceof Error && err.message ? err.message : `Couldn't read "${file.name}".`);
      }
    }
    rebuild();
  }

  function loadPaste(): void {
    const text = pasteArea.value;
    if (!text.trim()) return;
    raws = [{ source: 'Pasted table', rows: parseDelimited(text, text.includes('\t') ? '\t' : undefined) }];
    problems = [];
    columnFixes = new Map();
    mode = undefined;
    rebuild();
  }

  function columnEditor(imp: StatsImport): HTMLElement | null {
    const table = imp.tables[0];
    if (!table) return null;
    const fields = Object.keys(FIELD_LABELS) as StatField[];
    const byIndex = new Map<number, StatField>();
    for (const [f, i] of Object.entries(table.columns) as [StatField, number][]) byIndex.set(i, f);
    const rows = table.headers.map((header, i) => {
      const select = h('select', { class: 'field-input field-select', attrs: { 'aria-label': `Column "${header}"` } },
        h('option', { attrs: { value: '' } }, '— not used —'),
        ...fields.map((f) => h('option', { attrs: { value: f, selected: byIndex.get(i) === f } }, FIELD_LABELS[f])),
      );
      select.addEventListener('change', () => {
        const next: ColumnMap = { ...table.columns };
        for (const [f, idx] of Object.entries(next) as [StatField, number][]) if (idx === i) delete next[f];
        if (select.value) next[select.value as StatField] = i;
        for (const t of imp.tables) columnFixes.set(t.source, { ...next });
        rebuild();
      });
      return h('label', { class: 'column-row' }, h('span', { class: 'column-name' }, header || `(column ${i + 1})`), select);
    });
    return h('details', { class: 'column-fix' },
      h('summary', {}, 'Numbers in the wrong place? Fix the columns'),
      h('div', { class: 'column-grid' }, ...rows),
    );
  }

  function rebuild(): void {
    result = raws.length ? buildStats(raws, { columns: columnFixes, ...(mode ? { mode } : {}) }) : null;
    out.replaceChildren();
    for (const p of problems) out.append(h('p', { class: 'status-problem' }, p));
    if (!result) { useBtn.disabled = true; return; }
    const { stats, notes } = result;
    const players = new Set(stats.lines.map((l) => l.num || l.name)).size;
    const games = gameList(stats);
    useBtn.disabled = players === 0;
    if (!players) {
      append(out, ...notes.map((n) => h('p', { class: 'status-problem' }, n)));
      return;
    }
    const view = statsView(stats, 'season');
    append(out,
      h('p', { class: 'status-ok' }, `Found ${players} players${stats.byGame ? ` and ${games.length} games` : ''}.`),
      ...notes.map((n) => h('p', { class: 'status-note' }, n)),
      stats.byGame ? null : h('div', { class: 'mode-toggle', attrs: { role: 'group', 'aria-label': 'These numbers are' } },
        h('span', { class: 'control-label' }, 'These numbers are:'),
        ...(['totals', 'averages'] as const).map((m) => h('button', {
          class: 'btn btn-small', text: m === 'totals' ? 'Season totals' : 'Per-game averages',
          attrs: { type: 'button', 'aria-pressed': stats.mode === m },
          on: { click: () => { mode = m; rebuild(); } },
        })),
      ),
      h('p', { class: 'control-label' }, stats.byGame ? 'Per game, all games:' : 'Per game:'),
      h('div', { class: 'table-wrap' },
        h('table', { class: 'stats-table' },
          h('thead', {}, h('tr', {}, ...PREVIEW_COLS.map((c) => h('th', { attrs: { scope: 'col' } }, c.label)))),
          h('tbody', {}, ...view.players.slice(0, 12).map((p) => h('tr', {}, ...PREVIEW_COLS.map((c) => h('td', {}, c.get(p)))))),
        ),
      ),
      view.players.length > 12 ? h('p', { class: 'step-hint' }, `…and ${view.players.length - 12} more.`) : null,
      columnEditor(result),
    );
  }

  fileInput.addEventListener('change', () => {
    const files = [...(fileInput.files ?? [])];
    fileInput.value = '';
    if (files.length) void loadFiles(files);
  });
  let pasteTimer: ReturnType<typeof setTimeout> | undefined;
  pasteArea.addEventListener('input', () => {
    clearTimeout(pasteTimer);
    pasteTimer = setTimeout(loadPaste, 300);
  });

  const pickBtn = h('button', { class: 'btn btn-big', text: 'Choose stats file(s)', attrs: { type: 'button' }, on: { click: () => fileInput.click() } });
  const existing = session.session.stats;
  const dialog = openDialog('Load their stats', [
    h('p', { class: 'step-hint' }, 'Box scores as CSV, Excel (.xlsx) or XML from Hudl, MaxPreps or your own stat sheet. Pick one season file, or one file per game.'),
    existing ? h('p', { class: 'status-note' }, `Loaded now: ${existing.sources.join(', ')}. Loading new stats replaces them.`) : null,
    h('div', { class: 'step-actions step-actions-row' }, pickBtn),
    fileInput,
    pasteArea,
    out,
  ], { wide: true, actions: [useBtn] });

  const body = dialog.body;
  body.addEventListener('dragover', (e) => { e.preventDefault(); body.classList.add('is-dragging'); });
  body.addEventListener('dragleave', () => body.classList.remove('is-dragging'));
  body.addEventListener('drop', (e) => {
    e.preventDefault();
    body.classList.remove('is-dragging');
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length) void loadFiles(files);
  });

  useBtn.addEventListener('click', () => {
    if (!result) return;
    const stats = result.stats;
    session.update(() => ({
      stats,
      roster: rosterFromStats(stats),
      statsView: stats.byGame ? 'last' : 'season',
    }), 'loading stats');
    toast(`Stats loaded: ${rosterFromStats(stats).length} players`);
    dialog.close();
  });
}
