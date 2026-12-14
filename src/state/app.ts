import type { Clip } from '../film/sources';
import type { SessionController } from './session-controller';
import type { SessionSummary } from './storage';
import { Store } from './store';

export type Screen = 'home' | 'film' | 'tendencies' | 'report' | 'help';

/** A list of possessions to play back to back. */
export interface CutupRequest {
  title: string;
  tagIds: string[];
}

export interface AppState {
  screen: Screen;
  clips: Clip[];
  /** What the coach picked, e.g. "Riverside vs Central.zip". */
  filmLabel: string;
  filmProblems: string[];
  /** Shown when re-opened film doesn't match the saved session. */
  filmWarning: string;
  recent: SessionSummary[];
  /** Set by "Show me" anywhere; the film screen plays it. */
  cutup: CutupRequest | null;
}

export type AppStore = Store<AppState>;

export interface AppContext {
  app: AppStore;
  session: SessionController;
}

export function createAppStore(): AppStore {
  return new Store<AppState>({
    screen: 'home',
    clips: [],
    filmLabel: '',
    filmProblems: [],
    filmWarning: '',
    recent: [],
    cutup: null,
  });
}

/** "Riverside Hawks · Dec 5" — whatever parts are known. */
export function gameTitle(state: { opponent: string; gameDate: string }): string {
  const parts: string[] = [];
  if (state.opponent.trim()) parts.push(state.opponent.trim());
  if (state.gameDate) {
    const date = new Date(`${state.gameDate}T12:00:00`);
    if (!Number.isNaN(date.getTime())) {
      parts.push(date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    }
  }
  return parts.join(' · ');
}
