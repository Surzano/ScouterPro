/**
 * Box scores → player lines → per-game numbers for a chosen view
 * (last game, last 3 games, season).
 */

import type { RosterPlayer, StatLine, StatsData, StatsView } from '../model/types';
import { COMBINED, findHeaderRow, matchColumns, type ColumnMap, type StatField } from './columns';
import { parseDelimited } from './csv';
import { parseXlsx } from './parse-xlsx';
import { parseXmlTables } from './parse-xml';

export interface RawTable {
  /** File name, plus the sheet name for multi-sheet workbooks. */
  source: string;
  rows: string[][];
}

export interface ParsedTable {
  source: string;
  headers: string[];
  columns: ColumnMap;
  body: string[][];
}

export interface StatsImport {
  stats: StatsData;
  tables: ParsedTable[];
  /** Plain-English notes for the coach ("Skipped the Totals row"). */
  notes: string[];
}

type NumField = Exclude<keyof StatLine, 'num' | 'name' | 'pos' | 'game' | 'gameOrder'>;
export const NUM_FIELDS: NumField[] = [
  'gp', 'min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'reb', 'ast', 'stl', 'blk', 'to', 'pf',
];

// ---------- reading files ----------

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

/** Reads one stats file into raw tables. Throws a plain-English Error on failure. */
export async function readStatsFile(file: File): Promise<RawTable[]> {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'xlsx' || ext === 'xlsm') {
    const sheets = await parseXlsx(file);
    const useful = sheets.filter((s) => s.rows.length > 1);
    return useful.map((s) => ({ source: useful.length > 1 ? `${stripExtension(file.name)} – ${s.name}` : file.name, rows: s.rows }));
  }
  if (ext === 'xls' || ext === 'numbers') {
    throw new Error(`"${file.name}" is an older spreadsheet format. In Excel or Numbers, choose File › Save As (or Export) › CSV, then load that.`);
  }
  const text = await file.text();
  if (ext === 'xml' || /^\s*<\?xml|^\s*<[a-z]/i.test(text.slice(0, 200))) {
    return parseXmlTables(text).slice(0, 1).map((t) => ({ source: file.name, rows: t.rows }));
  }
  return [{ source: file.name, rows: parseDelimited(text) }];
}

// ---------- cells → numbers ----------

/** "12", "12.5", " 7 " → number; "", "-", "DNP" → null. */
export function parseNumber(cell: string | undefined): number | null {
  if (cell === undefined) return null;
  const s = cell.trim().replace(/,/g, '');
  if (!s || s === '-' || s === '—') return null;
  // Minutes like "23:45" → 23.75
  const clock = /^(\d+):(\d{2})$/.exec(s);
  if (clock) return Number(clock[1]) + Number(clock[2]) / 60;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** "5-11", "5/11", "5 of 11" → [5, 11]. */
export function parseMadeAttempted(cell: string | undefined): [number, number] | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:-|\/|of)\s*(\d+(?:\.\d+)?)\s*$/i.exec(cell ?? '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}

export function cleanJersey(cell: string | undefined): string {
  const s = (cell ?? '').trim().replace(/^#\s*/, '').replace(/^no\.?\s*/i, '');
  if (s === '00') return s;
  return /^\d+(\.0+)?$/.test(s) ? String(parseInt(s, 10)) : s;
}

const TOTALS_ROW = /^(team|totals?|team totals?|opponents?|season|average|averages|game totals?)\b/i;

/** Excel serial dates (e.g. 46000) and common date text → yyyy-mm-dd, else "". */
export function parseDate(cell: string): string {
  const s = cell.trim();
  if (!s) return '';
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, '0')}-${iso[3]!.padStart(2, '0')}`;
  const us = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(s);
  if (us) {
    const year = us[3] ? (us[3].length === 2 ? `20${us[3]}` : us[3]) : String(new Date().getFullYear());
    return `${year}-${us[1]!.padStart(2, '0')}-${us[2]!.padStart(2, '0')}`;
  }
  return '';
}

// ---------- tables → lines ----------

export function parseTable(raw: RawTable): ParsedTable | null {
  const headerRow = findHeaderRow(raw.rows);
  if (headerRow < 0) return null;
  const headers = raw.rows[headerRow]!.map((h) => h.trim());
  return { source: raw.source, headers, columns: matchColumns(headers), body: raw.rows.slice(headerRow + 1) };
}

function emptyLine(): StatLine {
  return {
    num: '', name: '', pos: '', game: '', gameOrder: 0,
    gp: null, min: null, pts: null, fgm: null, fga: null, tpm: null, tpa: null, ftm: null, fta: null,
    oreb: null, dreb: null, reb: null, ast: null, stl: null, blk: null, to: null, pf: null,
  };
}

interface LineResult {
  line: StatLine | null;
  skippedTotals: boolean;
}

function lineFromRow(row: string[], columns: ColumnMap): LineResult {
  const cell = (f: StatField): string | undefined => (columns[f] === undefined ? undefined : row[columns[f]!]);
  const line = emptyLine();
  const first = cell('first')?.trim() ?? '';
  const last = cell('last')?.trim() ?? '';
  line.name = (cell('name')?.trim() || [first, last].filter(Boolean).join(' ')).replace(/\s+/g, ' ');
  line.num = cleanJersey(cell('num'));
  line.pos = cell('pos')?.trim() ?? '';

  // Some sheets put "#3 Jaylen Brooks" in one column.
  const combined = /^#?(\d{1,2})\s+(.+)$/.exec(line.name);
  if (!line.num && combined) {
    line.num = combined[1]!;
    line.name = combined[2]!;
  }

  if (TOTALS_ROW.test(line.name) || (!line.name && /^(team|total)/i.test(line.num))) return { line: null, skippedTotals: true };
  if (!line.name && !line.num) return { line: null, skippedTotals: false };

  for (const field of NUM_FIELDS) {
    const v = parseNumber(cell(field as StatField));
    if (v !== null) line[field] = v;
  }
  for (const [combinedField, [made, att]] of Object.entries(COMBINED) as [StatField, [NumField & StatField, NumField & StatField]][]) {
    const pair = parseMadeAttempted(cell(combinedField));
    if (pair) {
      if (line[made] === null) line[made] = pair[0];
      if (line[att] === null) line[att] = pair[1];
    }
  }
  if (line.reb === null && line.oreb !== null && line.dreb !== null) line.reb = line.oreb + line.dreb;
  if (line.pts === null && line.fgm !== null) line.pts = 2 * line.fgm + (line.tpm ?? 0) + (line.ftm ?? 0);

  const date = parseDate(cell('date') ?? '');
  const game = cell('game')?.trim() ?? '';
  line.game = game && date ? `${game} ${date.slice(5).replace('-', '/')}` : game || date;
  line.gameOrder = date ? Date.parse(date) / 86400000 : 0;
  return { line, skippedTotals: false };
}

function hasDecimals(lines: StatLine[], field: NumField): boolean {
  return lines.some((l) => l[field] !== null && !Number.isInteger(l[field]));
}

/** Combines every table the coach loaded into one StatsData. */
export interface BuildOptions {
  /** Column fixes from the coach, by table source. */
  columns?: ReadonlyMap<string, ColumnMap>;
  /** Override the totals/averages guess for season lines. */
  mode?: 'totals' | 'averages';
}

export function buildStats(raws: readonly RawTable[], options: BuildOptions = {}): StatsImport {
  const notes: string[] = [];
  const tables: ParsedTable[] = [];
  const lines: StatLine[] = [];
  let skipped = 0;

  for (const raw of raws) {
    const table = parseTable(raw);
    if (!table) {
      notes.push(`Couldn't find player columns in "${raw.source}". Make sure it has a header row like "#, Player, PTS".`);
      continue;
    }
    const fixed = options.columns?.get(table.source);
    tables.push(fixed ? { ...table, columns: fixed } : table);
  }

  // Several tables without a game/date column = one file (or sheet) per game.
  const perGameFiles = tables.length > 1 && tables.every((t) => t.columns.game === undefined && t.columns.date === undefined);
  tables.forEach((table, tableIndex) => {
    for (const row of table.body) {
      const { line, skippedTotals } = lineFromRow(row, table.columns);
      if (skippedTotals) skipped++;
      if (!line) continue;
      if (perGameFiles) {
        line.game = stripExtension(table.source);
        line.gameOrder = tableIndex;
      }
      lines.push(line);
    }
  });
  if (skipped > 0) notes.push(`Skipped ${skipped} team or totals ${skipped === 1 ? 'row' : 'rows'}.`);

  const byGame = lines.some((l) => l.game);
  // Games found in file order with no dates keep that order.
  if (byGame && lines.every((l) => l.gameOrder === 0)) {
    const order = new Map<string, number>();
    for (const l of lines) if (!order.has(l.game)) order.set(l.game, order.size);
    for (const l of lines) l.gameOrder = order.get(l.game)!;
  }

  // Season lines: decimals in points or minutes mean they're already per game.
  const guessed = !byGame && (hasDecimals(lines, 'pts') || hasDecimals(lines, 'min') || hasDecimals(lines, 'reb')) ? 'averages' : 'totals';
  const mode = options.mode ?? guessed;
  if (!byGame && mode === 'totals' && !options.mode && lines.length > 0 && lines.every((l) => l.gp === null)) {
    notes.push('These look like season totals but there is no games-played column, so numbers are shown as totals. Switch to "Per-game averages" if they already are.');
  }
  if (lines.length === 0 && tables.length > 0) notes.push('No player rows were found.');

  return { stats: { lines, mode, byGame, sources: [...new Set(raws.map((r) => r.source))] }, tables, notes };
}

// ---------- views ----------

export interface PlayerNumbers {
  num: string;
  name: string;
  pos: string;
  /** Games in the view that he played in. */
  games: number;
  /** Per-game numbers (null if the stat sheet doesn't have it). */
  min: number | null;
  pts: number | null;
  fgm: number | null;
  fga: number | null;
  tpm: number | null;
  tpa: number | null;
  ftm: number | null;
  fta: number | null;
  oreb: number | null;
  reb: number | null;
  ast: number | null;
  stl: number | null;
  blk: number | null;
  to: number | null;
  pf: number | null;
}

export interface TeamNumbers {
  games: number;
  pts: number | null;
  fgm: number | null;
  fga: number | null;
  tpa: number | null;
  tpm: number | null;
  fta: number | null;
  oreb: number | null;
  ast: number | null;
  stl: number | null;
  to: number | null;
}

export interface StatsViewResult {
  view: StatsView;
  /** Games in this view, oldest first (empty for season-only stats). */
  games: string[];
  players: PlayerNumbers[];
  team: TeamNumbers;
}

const PER_GAME_FIELDS = ['min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'reb', 'ast', 'stl', 'blk', 'to', 'pf'] as const;
type PerGameField = (typeof PER_GAME_FIELDS)[number];

export function playerKey(line: { num: string; name: string }): string {
  return line.num ? `#${line.num}` : line.name.toLowerCase();
}

/** Games in order, oldest first. */
export function gameList(stats: StatsData): string[] {
  const order = new Map<string, number>();
  for (const l of stats.lines) if (l.game && !order.has(l.game)) order.set(l.game, l.gameOrder);
  return [...order.entries()].sort((a, b) => a[1] - b[1]).map(([g]) => g);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function statsView(stats: StatsData, requested: StatsView): StatsViewResult {
  const view: StatsView = stats.byGame ? requested : 'season';
  const allGames = gameList(stats);
  const games = !stats.byGame ? [] : view === 'last' ? allGames.slice(-1) : view === 'last3' ? allGames.slice(-3) : allGames;
  const inView = new Set(games);
  const lines = stats.byGame ? stats.lines.filter((l) => inView.has(l.game)) : stats.lines.filter((l) => !l.game);

  const groups = new Map<string, StatLine[]>();
  for (const l of lines) groups.set(playerKey(l), [...(groups.get(playerKey(l)) ?? []), l]);

  const players: PlayerNumbers[] = [];
  for (const group of groups.values()) {
    const first = group[0]!;
    const named = group.find((l) => l.name) ?? first;
    let divisor: number;
    if (stats.byGame) {
      divisor = group.length;
    } else if (stats.mode === 'averages') {
      divisor = 1;
    } else {
      divisor = first.gp && first.gp > 0 ? first.gp : 1;
    }
    const p: PlayerNumbers = {
      num: first.num, name: named.name, pos: group.find((l) => l.pos)?.pos ?? '',
      games: stats.byGame ? group.length : first.gp ?? 0,
      min: null, pts: null, fgm: null, fga: null, tpm: null, tpa: null, ftm: null, fta: null,
      oreb: null, reb: null, ast: null, stl: null, blk: null, to: null, pf: null,
    };
    for (const f of PER_GAME_FIELDS) {
      const values = group.map((l) => l[f]).filter((v): v is number => v !== null);
      if (values.length) p[f as PerGameField] = round1(values.reduce((a, b) => a + b, 0) / divisor);
    }
    players.push(p);
  }
  players.sort((a, b) => (b.pts ?? 0) - (a.pts ?? 0));

  const teamGames = stats.byGame ? games.length : Math.max(0, ...stats.lines.map((l) => l.gp ?? 0)) || 1;
  const sumPlayers = (f: PerGameField): number | null => {
    const values = players.map((p) => p[f]).filter((v): v is number => v !== null);
    return values.length ? round1(values.reduce((a, b) => a + b, 0) * 1) : null;
  };
  // Team per-game = sum of player totals / team games. For per-player averages
  // that's approximately the sum of averages weighted by games played.
  const teamField = (f: PerGameField): number | null => {
    if (stats.byGame) {
      const values = lines.map((l) => l[f]).filter((v): v is number => v !== null);
      return values.length && teamGames ? round1(values.reduce((a, b) => a + b, 0) / teamGames) : null;
    }
    if (stats.mode === 'totals') {
      const values = lines.map((l) => l[f]).filter((v): v is number => v !== null);
      return values.length ? round1(values.reduce((a, b) => a + b, 0) / teamGames) : null;
    }
    // Averages: weight each player's average by the share of games he played.
    const weighted = players.filter((p) => p[f] !== null);
    if (!weighted.length) return null;
    if (players.every((p) => !p.games)) return sumPlayers(f);
    return round1(weighted.reduce((sum, p) => sum + p[f]! * (p.games ? p.games / teamGames : 1), 0));
  };

  return {
    view,
    games,
    players,
    team: {
      games: teamGames,
      pts: teamField('pts'), fgm: teamField('fgm'), fga: teamField('fga'), tpa: teamField('tpa'), tpm: teamField('tpm'),
      fta: teamField('fta'), oreb: teamField('oreb'), ast: teamField('ast'), stl: teamField('stl'), to: teamField('to'),
    },
  };
}

/** Roster for jersey buttons: everyone in the stats, by jersey number. */
export function rosterFromStats(stats: StatsData): RosterPlayer[] {
  const seen = new Map<string, RosterPlayer>();
  for (const l of stats.lines) {
    if (!l.num && !l.name) continue;
    const key = playerKey(l);
    const existing = seen.get(key);
    if (!existing) seen.set(key, { num: l.num, name: l.name, pos: l.pos });
    else {
      if (!existing.name && l.name) existing.name = l.name;
      if (!existing.pos && l.pos) existing.pos = l.pos;
    }
  }
  return [...seen.values()].sort((a, b) => (Number(a.num) || 999) - (Number(b.num) || 999) || a.name.localeCompare(b.name));
}

/** "#3 Brooks" — short label for buttons. */
export function playerLabel(roster: readonly RosterPlayer[], num: string): string {
  const p = roster.find((r) => r.num === num);
  if (!p || !p.name) return `#${num}`;
  const last = p.name.split(' ').slice(-1)[0];
  return `#${num} ${last}`;
}
