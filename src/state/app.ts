import type { Clip } from '../film/sources';
import { Store } from './store';

export type Screen = 'home' | 'film';

export interface AppState {
  screen: Screen;
  opponent: string;
  /** yyyy-mm-dd from the date picker, or "" */
  gameDate: string;
  clips: Clip[];
  /** Names of what the coach picked, e.g. "Riverside vs Central.zip". */
  filmLabel: string;
  filmProblems: string[];
}

export function createAppStore(): Store<AppState> {
  return new Store<AppState>({
    screen: 'home',
    opponent: '',
    gameDate: '',
    clips: [],
    filmLabel: '',
    filmProblems: [],
  });
}

export type AppStore = Store<AppState>;

/** "Riverside Hawks · Dec 5" — whatever parts are known. */
export function gameTitle(state: Pick<AppState, 'opponent' | 'gameDate'>): string {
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
