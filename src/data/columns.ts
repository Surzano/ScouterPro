/**
 * Box-score column names → our fields. Stat sheets from Hudl, MaxPreps and
 * hand-made spreadsheets all name things differently, so each field has a
 * list of aliases. Headers are compared after `normalizeHeader`.
 */

export type StatField =
  | 'num' | 'name' | 'first' | 'last' | 'pos' | 'game' | 'date'
  | 'gp' | 'min' | 'pts'
  | 'fg' | 'fgm' | 'fga'
  | 'tp' | 'tpm' | 'tpa'
  | 'ft' | 'ftm' | 'fta'
  | 'oreb' | 'dreb' | 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'pf';

/** Combined "made-attempted" columns like FG "5-11". */
export const COMBINED: Partial<Record<StatField, [StatField, StatField]>> = {
  fg: ['fgm', 'fga'],
  tp: ['tpm', 'tpa'],
  ft: ['ftm', 'fta'],
};

export const FIELD_LABELS: Record<StatField, string> = {
  num: 'Jersey #', name: 'Player name', first: 'First name', last: 'Last name', pos: 'Position',
  game: 'Game / opponent', date: 'Date', gp: 'Games played', min: 'Minutes', pts: 'Points',
  fg: 'Field goals (made-att)', fgm: 'FG made', fga: 'FG attempts',
  tp: '3-pointers (made-att)', tpm: '3PT made', tpa: '3PT attempts',
  ft: 'Free throws (made-att)', ftm: 'FT made', fta: 'FT attempts',
  oreb: 'Offensive rebounds', dreb: 'Defensive rebounds', reb: 'Total rebounds',
  ast: 'Assists', stl: 'Steals', blk: 'Blocks', to: 'Turnovers', pf: 'Fouls',
};

const ALIASES: Record<StatField, string[]> = {
  num: ['#', 'no', 'num', 'number', 'jersey', 'jersey #', 'jersey no', 'jersey number', 'uniform', 'unif'],
  name: ['player', 'name', 'player name', 'athlete', 'athlete name', 'full name', 'players'],
  first: ['first', 'first name', 'firstname', 'fname'],
  last: ['last', 'last name', 'lastname', 'lname', 'surname'],
  pos: ['pos', 'position', 'positions'],
  game: ['game', 'opponent', 'opp', 'vs', 'matchup', 'game name', 'event'],
  date: ['date', 'game date', 'gamedate'],
  gp: ['gp', 'g', 'games', 'games played', 'gms'],
  min: ['min', 'mins', 'minutes', 'mp', 'minutes played'],
  pts: ['pts', 'points', 'pt', 'tp pts', 'total points'],
  fg: ['fg', 'fgm-a', 'fgm-fga', 'fgm/a', 'fg m-a', 'field goals'],
  fgm: ['fgm', 'fg made', 'field goals made'],
  fga: ['fga', 'fg att', 'fg attempts', 'field goals attempted', 'field goal attempts'],
  tp: ['3pt', '3p', '3fg', '3pm-a', '3pm-3pa', '3fgm-a', '3pt m-a', '3 pt', 'threes', '3-pt'],
  tpm: ['3pm', '3ptm', '3fgm', '3pt made', '3 pt made', 'tpm', '3s made', '3p made'],
  tpa: ['3pa', '3pta', '3fga', '3pt att', '3pt attempts', '3 pt att', 'tpa', '3s att', '3p att'],
  ft: ['ft', 'ftm-a', 'ftm-fta', 'ft m-a', 'free throws'],
  ftm: ['ftm', 'ft made', 'free throws made'],
  fta: ['fta', 'ft att', 'ft attempts', 'free throws attempted', 'free throw attempts'],
  oreb: ['oreb', 'or', 'off', 'off reb', 'offensive rebounds', 'oreb s', 'o reb', 'orb'],
  dreb: ['dreb', 'dr', 'def', 'def reb', 'defensive rebounds', 'd reb', 'drb'],
  reb: ['reb', 'rebs', 'rebounds', 'tot', 'tot reb', 'total rebounds', 'tr', 'trb', 'rb'],
  ast: ['ast', 'a', 'assists', 'asst', 'as'],
  stl: ['stl', 's', 'st', 'steals'],
  blk: ['blk', 'b', 'bs', 'blocks', 'blks', 'block'],
  to: ['to', 'tov', 'turnovers', 'turnover', 'tos'],
  pf: ['pf', 'f', 'fouls', 'personal fouls', 'fls'],
};

export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/[_.]+/g, ' ')
    .replace(/\s*%\s*/g, '%')
    .replace(/\s+/g, ' ')
    .trim();
}

const LOOKUP = new Map<string, StatField>();
for (const [field, aliases] of Object.entries(ALIASES) as [StatField, string[]][]) {
  for (const alias of aliases) LOOKUP.set(normalizeHeader(alias), field);
}

export function fieldForHeader(header: string): StatField | undefined {
  const norm = normalizeHeader(header);
  if (!norm || norm.includes('%') || /\b(pct|percent|avg|per game|ppg)\b/.test(norm)) {
    // Percentages are derived; "PPG" style headers are averages of PTS.
    if (/^(ppg|pts per game|points per game)$/.test(norm)) return 'pts';
    return undefined;
  }
  return LOOKUP.get(norm) ?? LOOKUP.get(norm.replace(/\s/g, ''));
}

export type ColumnMap = Partial<Record<StatField, number>>;

/** Matches header cells to fields; the first column wins when two match the same field. */
export function matchColumns(headers: readonly string[]): ColumnMap {
  const map: ColumnMap = {};
  headers.forEach((header, i) => {
    const field = fieldForHeader(header);
    if (field && map[field] === undefined) map[field] = i;
  });
  // "PTS" might also be "TP" (total points) in some sheets; never confuse with 3PT.
  return map;
}

/** How many cells in a row look like stat headers. Used to find the header row. */
export function headerScore(row: readonly string[]): number {
  return row.filter((cell) => fieldForHeader(cell) !== undefined).length;
}

/** The first of the top rows that looks like a header (3+ known columns incl. a player column). */
export function findHeaderRow(rows: readonly (readonly string[])[]): number {
  let best = -1;
  let bestScore = 2;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const row = rows[i]!;
    const score = headerScore(row);
    const map = matchColumns(row);
    const hasPlayer = map.name !== undefined || map.num !== undefined || map.last !== undefined;
    if (hasPlayer && score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}
