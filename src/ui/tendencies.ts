import { buildChecklist } from '../analysis/checklist';
import { topPlayerNums } from '../analysis/report';
import { CONFIDENCE_LABEL } from '../analysis/rules.config';
import { buildTendencies, gamePlanKeys, jerseyName, stillToCheck, type TendencyCard } from '../analysis/tendencies';
import { resultWords } from '../model/describe';
import type { Tag } from '../model/types';
import { gameTitle, type AppContext } from '../state/app';
import { h, icon, ICONS } from './dom';
import type { Screen } from './screen';
import { toast } from './toast';
import { topBar } from './top-bar';
import { statsViewToggle } from './stats-view-toggle';

/** "Their tendencies": when this happens, they do that, with how much evidence. */
export function createTendenciesScreen({ app, session }: AppContext): Screen {
  const body = h('main', { class: 'tend-main' });

  function showMe(title: string, tagIds: string[]): void {
    if (!tagIds.length) return;
    if (!app.get().clips.length) {
      toast('Open the game film first (Home, step 2) to watch clips.', 'info', 3000);
      return;
    }
    app.set({ cutup: { title, tagIds }, screen: 'film' });
  }

  function card(c: TendencyCard): HTMLElement {
    return h('article', { class: `tend-card conf-${c.confidence}` },
      h('div', { class: 'tend-card-head' },
        h('h3', { class: 'tend-situation' }, c.title),
        h('span', { class: `badge conf-badge conf-${c.confidence}`, attrs: { title: `${c.possessions} possessions` } }, `${CONFIDENCE_LABEL[c.confidence]} · ${c.possessions}`),
      ),
      h('p', { class: 'tend-headline' }, c.headline),
      c.detail ? h('p', { class: 'tend-detail' }, c.detail) : null,
      c.possessions ? h('button', { class: 'btn btn-small', text: 'Show me the clips', attrs: { type: 'button' }, on: { click: () => showMe(c.title, c.tagIds) } }) : null,
    );
  }

  function filterPanel(tags: readonly Tag[]): HTMLElement {
    const s = session.session;
    const values = (get: (t: Tag) => string): string[] => [...new Set(tags.map(get).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const choices = {
      side: [['O', 'They have the ball'], ['D', 'Their defense']] as [string, string][],
      player: values((t) => t.player).map((n) => [n, jerseyName(s.roster, n)] as [string, string]),
      situation: values((t) => t.situation).map((v) => [v, v] as [string, string]),
      play: values((t) => t.play).map((v) => [v, v] as [string, string]),
      result: values((t) => resultWords(t)).map((v) => [v, v] as [string, string]),
    };
    const labels: Record<keyof typeof choices, string> = { side: 'Ball', player: 'Player', situation: 'Situation', play: 'Play', result: 'Result' };
    const selects = Object.fromEntries((Object.keys(choices) as (keyof typeof choices)[]).map((k) => [k,
      h('select', { class: 'field-input field-select', attrs: { 'aria-label': labels[k] } },
        h('option', { attrs: { value: '' } }, `Any ${labels[k].toLowerCase()}`),
        ...choices[k].map(([v, label]) => h('option', { attrs: { value: v } }, label)),
      ),
    ])) as Record<keyof typeof choices, HTMLSelectElement>;
    const go = h('button', { class: 'btn btn-primary', attrs: { type: 'button' } });
    const matches = (): Tag[] => tags.filter((t) =>
      (!selects.side.value || t.side === selects.side.value)
      && (!selects.player.value || t.player === selects.player.value)
      && (!selects.situation.value || t.situation === selects.situation.value)
      && (!selects.play.value || t.play === selects.play.value)
      && (!selects.result.value || resultWords(t) === selects.result.value));
    const update = (): void => {
      const n = matches().length;
      go.textContent = `Show me ${n} possession${n === 1 ? '' : 's'}`;
      go.disabled = n === 0;
    };
    for (const sel of Object.values(selects)) sel.addEventListener('change', update);
    go.addEventListener('click', () => {
      const picked = Object.entries(selects).filter(([, sel]) => sel.value).map(([, sel]) => sel.selectedOptions[0]?.textContent ?? '');
      showMe(picked.join(' · ') || 'All possessions', matches().map((t) => t.id));
    });
    update();
    return h('section', { class: 'tend-panel' },
      h('h2', { class: 'panel-title' }, 'Make a cut-up'),
      h('div', { class: 'filter-grid' }, ...Object.values(selects)),
      go,
    );
  }

  function render(): void {
    const s = session.session;
    const checklist = buildChecklist(s.stats, s.statsView);
    const cards = buildTendencies(s.tags, s.roster, topPlayerNums(s));
    const keys = gamePlanKeys(s.tags, s.roster, checklist, s.checklist);
    const open = stillToCheck(s.tags, s.checklist);
    const group = (g: TendencyCard['group']): TendencyCard[] => cards.filter((c) => c.group === g);

    body.replaceChildren(
      h('div', { class: 'tend-cards' },
        h('div', { class: 'tend-intro' },
          h('h1', { class: 'home-title' }, 'Their tendencies'),
          h('p', { class: 'step-hint' }, `From ${s.tags.length} tagged possessions. Strong = 15 or more possessions, Some = 6 to 14, Thin = under 6 (shown in grey, not used for the game plan).`),
          statsViewToggle(session),
        ),
        h('h2', { class: 'tend-group' }, 'When they have the ball'),
        h('div', { class: 'tend-grid' }, ...group('offense').map(card)),
        h('h2', { class: 'tend-group' }, 'Their defense'),
        h('div', { class: 'tend-grid' }, ...group('defense').map(card)),
        group('player').length ? h('h2', { class: 'tend-group' }, 'Their players') : null,
        h('div', { class: 'tend-grid' }, ...group('player').map(card)),
      ),
      h('aside', { class: 'tend-side' },
        h('section', { class: 'tend-panel' },
          h('h2', { class: 'panel-title' }, 'Game plan draft'),
          keys.length
            ? h('ol', { class: 'keys' }, ...keys.map((k) => h('li', {},
                h('strong', {}, k.text), h('span', {}, k.why),
                k.tagIds.length ? h('button', { class: 'btn btn-tiny', text: 'Show me', attrs: { type: 'button' }, on: { click: () => showMe(k.text, k.tagIds) } }) : null,
              )))
            : h('p', { class: 'panel-placeholder' }, 'Keys appear once there is enough evidence (6+ possessions in a situation) or when you confirm "Watch for" items.'),
          h('button', { class: 'btn btn-primary btn-wide', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'report' }) } }, h('span', {}, 'Make scouting report')),
        ),
        h('section', { class: 'tend-panel' },
          h('h2', { class: 'panel-title' }, 'Still to check on film'),
          open.length
            ? h('ul', { class: 'todo' }, ...open.map(({ item, seen }) => h('li', {}, h('strong', {}, item.title), h('span', {}, seen ? ` (${seen} tagged)` : ': none tagged yet'))))
            : h('p', { class: 'panel-placeholder' }, 'All the always-check items are covered.'),
        ),
        s.tags.length ? filterPanel(s.tags) : null,
      ),
    );
  }

  const off = session.store.subscribe((s, prev) => {
    if (s.tags !== prev.tags || s.checklist !== prev.checklist || s.stats !== prev.stats || s.statsView !== prev.statsView) render();
  });
  render();

  const hasFilm = app.get().clips.length > 0;
  const el = h('div', { class: 'page-screen' },
    topBar(
      h('span', { class: 'game-title' }, gameTitle(session.session)),
      hasFilm ? h('button', { class: 'btn btn-bar', text: 'Back to film', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'film' }) } }) : null,
      h('button', { class: 'btn btn-bar', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'home' }) } }, icon(ICONS.home), h('span', {}, 'Home')),
    ),
    body,
  );
  return { el, destroy: off };
}
