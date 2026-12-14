/** "O" = they have the ball, "D" = we're watching their defense. */
export type Side = 'O' | 'D';

export type Verdict = 'confirmed' | 'not-really' | 'not-sure';

/** One tagged possession. Field names match the Scouting Report Builder play log (see playlog.ts). */
export interface Tag {
  id: string;
  /** Possession number, 1, 2, 3… */
  num: number;
  /** Clip path (matches Clip.path) and seconds into it. */
  film: string;
  t: number;
  side: Side;
  situation: string;
  defense: string;
  play: string;
  inbounder: string;
  /** Jersey # who finished the possession (offense). */
  player: string;
  /** Make 2, Make 3, Miss 2, Miss 3, Miss, TO, FT x/y */
  result: string;
  pts: number;
  shotZone: string;
  /** Ball-screen coverage (defense). */
  coverage: string;
  /** Jersey # who got beat (defense). */
  defender: string;
  note: string;
}

export interface FilmRef {
  path: string;
  name: string;
  size: number;
}

export interface RosterPlayer {
  num: string;
  name: string;
  pos: string;
}

/** One row of box-score numbers: a player's season line or one game. */
export interface StatLine {
  num: string;
  name: string;
  pos: string;
  /** Game label for game-by-game stats ("" for season lines). */
  game: string;
  /** Sort key for games: a date (yyyy-mm-dd) or the order the games were found. */
  gameOrder: number;
  gp: number | null;
  min: number | null;
  pts: number | null;
  fgm: number | null;
  fga: number | null;
  tpm: number | null;
  tpa: number | null;
  ftm: number | null;
  fta: number | null;
  oreb: number | null;
  dreb: number | null;
  reb: number | null;
  ast: number | null;
  stl: number | null;
  blk: number | null;
  to: number | null;
  pf: number | null;
}

export interface StatsData {
  lines: StatLine[];
  /** Season lines are totals or already per-game averages. Game lines are always one game. */
  mode: 'totals' | 'averages';
  byGame: boolean;
  /** File names the stats came from. */
  sources: string[];
}

export interface ChecklistEntry {
  verdict: Verdict | null;
  note: string;
}

export interface Settings {
  autoPause: boolean;
  cutBefore: number;
  cutAfter: number;
}

export type StatsView = 'last' | 'last3' | 'season';

export interface Session {
  id: string;
  opponent: string;
  /** yyyy-mm-dd or "" */
  gameDate: string;
  createdAt: string;
  updatedAt: string;
  films: FilmRef[];
  roster: RosterPlayer[];
  stats: StatsData | null;
  statsView: StatsView;
  tags: Tag[];
  checklist: Record<string, ChecklistEntry>;
  settings: Settings;
  /** Play and defense names the coach typed; they become buttons. */
  plays: string[];
  defenses: string[];
  /** Edits the coach made on the scouting report, by section id. */
  reportEdits: Record<string, string>;
}

export const DEFAULT_SETTINGS: Settings = { autoPause: true, cutBefore: 10, cutAfter: 3 };
