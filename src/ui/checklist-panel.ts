import {
  buildChecklist, isHighlighted, liveCount, matchingTags, orderItems, type ChecklistItem,
} from '../analysis/checklist';
import type { Side, Verdict } from '../model/types';
import type { AppStore } from '../state/app';
import type { SessionController } from '../state/session-controller';
import { h, icon, ICONS, setChildren } from './dom';
import { statsViewToggle } from './stats-view-toggle';

const VERDICTS: { value: Verdict; label: string }[] = [
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'not-really', label: 'Not really' },
  { value: 'not-sure', label: 'Not sure yet' },
];

export interface ChecklistPanel {
  el: HTMLElement;
  setFocus(side: Side | '', situation: string): void;
  destroy(): void;
}

/** "Watch for": stat-driven items with live counts and the coach's verdicts. */
export function createChecklistPanel(session: SessionController, app: AppStore, options: { onLoadStats(): void }): ChecklistPanel {
  let focus: { side: Side | ''; situation: string } = { side: '', situation: '' };
  let items: ChecklistItem[] = [];
  let itemsKey = '';
  const openNotes = new Set<string>();
  const el = h('section', { class: 'checklist', attrs: { 'aria-label': 'Watch for' } });

  function refreshItems(): void {
    const s = session.session;
    const key = `${s.stats ? s.stats.lines.length : 0}:${s.statsView}:${s.stats?.mode}`;
    if (key !== itemsKey || !items.length) {
      items = buildChecklist(s.stats, s.statsView);
      itemsKey = key;
    }
  }

  function setVerdict(item: ChecklistItem, verdict: Verdict): void {
    const current = session.session.checklist[item.id];
    const next = current?.verdict === verdict ? null : verdict;
    session.update((s) => ({ checklist: { ...s.checklist, [item.id]: { verdict: next, note: current?.note ?? '' } } }), `"${item.title}" answer`);
  }

  function itemEl(item: ChecklistItem): HTMLElement {
    const s = session.session;
    const entry = s.checklist[item.id];
    const live = liveCount(item, s.tags, s.roster);
    const hot = isHighlighted(item, focus.side, focus.situation);
    const noteOpen = openNotes.has(item.id) || !!entry?.note;
    const cls = ['check-item', `kind-${item.kind}`, entry?.verdict ? `is-${entry.verdict}` : '', hot ? 'is-hot' : ''].filter(Boolean).join(' ');

    const note = noteOpen
      ? (() => {
          const area = h('textarea', {
            class: 'field-input note-input', attrs: { rows: 2, placeholder: 'What did you see?', 'aria-label': `Note for ${item.title}` },
            on: {
              change: () => session.update((st) => ({ checklist: { ...st.checklist, [item.id]: { verdict: st.checklist[item.id]?.verdict ?? null, note: area.value } } })),
            },
          });
          area.value = entry?.note ?? '';
          return area;
        })()
      : null;

    const hits = matchingTags(item, s.tags);
    return h(
      'li',
      { class: cls },
      h('div', { class: 'check-head' },
        entry?.verdict === 'confirmed' ? icon(ICONS.check) : null,
        h('strong', { class: 'check-title' }, item.title),
        hot ? h('span', { class: 'badge badge-hot' }, 'Watch now') : null,
      ),
      item.kind !== 'always' ? h('p', { class: 'check-why' }, item.why) : null,
      h('ul', { class: 'check-look' }, ...item.lookFor.map((q) => h('li', {}, q))),
      live ? h('p', { class: live.count ? 'check-live' : 'check-live is-empty' }, live.text) : null,
      live?.suggest && entry?.verdict !== 'confirmed' ? h('p', { class: 'check-suggest' }, `Looks confirmed: ${live.count} matching possessions`) : null,
      h('div', { class: 'verdicts', attrs: { role: 'group', 'aria-label': 'Your verdict' } },
        ...VERDICTS.map((v) => h('button', {
          class: 'btn btn-tiny btn-verdict', text: v.label,
          attrs: { type: 'button', 'aria-pressed': entry?.verdict === v.value },
          on: { click: () => setVerdict(item, v.value) },
        })),
      ),
      h('div', { class: 'row-actions' },
        hits.length ? h('button', {
          class: 'btn btn-tiny', text: `Show me (${hits.length})`, attrs: { type: 'button' },
          on: { click: () => app.set({ cutup: { title: item.title, tagIds: hits.map((t) => t.id) } }) },
        }) : null,
        !noteOpen ? h('button', { class: 'btn btn-tiny btn-link', text: 'Add note', attrs: { type: 'button' }, on: { click: () => { openNotes.add(item.id); render(); } } }) : null,
      ),
      note,
    );
  }

  function render(): void {
    refreshItems();
    const s = session.session;
    const ordered = orderItems(items, s.checklist);
    // Items related to what's being tagged right now float to the top.
    const hot = ordered.filter((i) => isHighlighted(i, focus.side, focus.situation));
    const rest = ordered.filter((i) => !hot.includes(i));
    const confirmed = Object.values(s.checklist).filter((e) => e.verdict === 'confirmed').length;
    const active = document.activeElement;
    // Don't rebuild while the coach is typing a note.
    if (active instanceof HTMLTextAreaElement && el.contains(active)) return;
    setChildren(
      el,
      h('div', { class: 'panel-head' },
        h('h2', { class: 'panel-title' }, 'Watch for'),
        h('span', { class: 'tag-status' }, `${confirmed} confirmed`),
      ),
      statsViewToggle(session),
      s.stats ? null : h('div', { class: 'check-empty' },
        h('p', {}, 'Load their stats to add player and team items.'),
        h('button', { class: 'btn btn-small', text: 'Load their stats', attrs: { type: 'button' }, on: { click: options.onLoadStats } }),
      ),
      h('ol', { class: 'check-list' }, ...[...hot, ...rest].map(itemEl)),
    );
  }

  const off = session.store.subscribe((s, prev) => {
    if (s.tags !== prev.tags || s.checklist !== prev.checklist || s.stats !== prev.stats || s.statsView !== prev.statsView || s.roster !== prev.roster) render();
  });
  render();

  return {
    el,
    setFocus(side, situation) {
      if (side === focus.side && situation === focus.situation) return;
      focus = { side, situation };
      render();
    },
    destroy: off,
  };
}
