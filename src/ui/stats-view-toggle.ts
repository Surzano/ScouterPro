import type { StatsView } from '../model/types';
import type { SessionController } from '../state/session-controller';
import { h } from './dom';

const VIEWS: { value: StatsView; label: string }[] = [
  { value: 'last', label: 'Last game' },
  { value: 'last3', label: 'Last 3 games' },
  { value: 'season', label: 'Season' },
];

/** Last game · Last 3 games · Season. Only shown with game-by-game stats. */
export function statsViewToggle(session: SessionController): HTMLElement | null {
  const stats = session.session.stats;
  if (!stats?.byGame) return null;
  return h('div', { class: 'seg view-toggle', attrs: { role: 'group', 'aria-label': 'Which games the stats cover' } },
    ...VIEWS.map((v) => h('button', {
      class: 'btn btn-seg btn-small', text: v.label,
      attrs: { type: 'button', 'aria-pressed': session.session.statsView === v.value },
      on: { click: () => session.update(() => ({ statsView: v.value })) },
    })),
  );
}
