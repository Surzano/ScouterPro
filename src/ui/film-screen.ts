import { clipIndexFor } from '../film/match';
import { gameTitle, type AppContext } from '../state/app';
import type { Tag } from '../model/types';
import { createChecklistPanel } from './checklist-panel';
import { startCutup, type Cutup } from './cutup';
import { h, icon, ICONS } from './dom';
import { createPlayer, SKIP_SECONDS } from './player';
import type { Screen } from './screen';
import { openSettingsDialog } from './settings-dialog';
import { bindShortcuts } from './shortcuts';
import { openStatsDialog } from './stats-dialog';
import { createTagList } from './taglist';
import { createTagger } from './tagger';
import { toast } from './toast';
import { topBar } from './top-bar';

export function createFilmScreen({ app, session }: AppContext): Screen {
  const clips = app.get().clips;
  const player = createPlayer(clips);
  let cutup: Cutup | null = null;

  const checklist = createChecklistPanel(session, app, { onLoadStats: () => openStatsDialog(session) });
  const tagger = createTagger(session, player, {
    onFocus: (side, situation) => checklist.setFocus(side, situation),
    onEditChange: () => { updateMarks(); taglist.render(); },
  });

  function jump(tag: Tag): void {
    const index = clipIndexFor(clips, tag.film);
    if (index < 0) {
      toast(`The clip for #${tag.num} isn't in the film you opened.`, 'warn', 3000);
      return;
    }
    if (player.position().index === index) player.seek(tag.t);
    else void player.goToClip(index, { time: tag.t, autoplay: false });
  }

  const taglist = createTagList(session, {
    onJump: jump,
    onEdit: (tag) => { jump(tag); tagger.edit(tag); },
    editingId: () => tagger.editingId(),
  });

  function updateMarks(): void {
    const editing = tagger.editingId();
    player.setMarks(session.session.tags.map((t) => ({ film: t.film, t: t.t, label: `#${t.num}`, active: t.id === editing })));
  }

  function runCutup(title: string, tagIds: readonly string[]): void {
    cutup?.stop();
    const ids = new Set(tagIds);
    const tags = session.session.tags.filter((t) => ids.has(t.id));
    cutup = startCutup(title, tags, clips, player, session, () => { cutup = null; });
    if (cutup) player.banner.replaceChildren(cutup.el);
    else toast("None of those possessions are in the film you opened.", 'warn', 3000);
  }

  const title = (): string => gameTitle(session.session) || 'Game film';
  const titleEl = h('span', { class: 'game-title' }, title());
  const warning = app.get().filmWarning
    ? h('div', { class: 'film-warning', attrs: { role: 'alert' } },
        h('p', {}, app.get().filmWarning),
        h('button', { class: 'btn btn-small', text: 'OK', attrs: { type: 'button' }, on: { click: () => { warning?.remove(); app.set({ filmWarning: '' }); } } }),
      )
    : null;

  const nav = (label: string, screen: 'tendencies' | 'report' | 'home', iconPath?: string): HTMLElement =>
    h('button', { class: 'btn btn-bar', attrs: { type: 'button' }, on: { click: () => app.set({ screen }) } },
      iconPath ? icon(iconPath) : null, h('span', {}, label));

  const side = h('aside', { class: 'side-panel', attrs: { 'aria-label': 'Tagging' } },
    tagger.el,
    h('div', { class: 'side-scroll' }, checklist.el),
    taglist.el,
  );

  const el = h('div', { class: 'film-screen' },
    topBar(
      titleEl,
      nav('Their tendencies', 'tendencies'),
      nav('Report', 'report'),
      h('button', { class: 'btn btn-bar', text: 'Settings', attrs: { type: 'button' }, on: { click: () => openSettingsDialog(session) } }),
      nav('Home', 'home', ICONS.home),
    ),
    warning,
    h('main', { class: 'film-main' }, player.el, side),
  );

  const unbind = bindShortcuts({
    Space: () => player.toggle(),
    ArrowLeft: () => player.skip(-SKIP_SECONDS),
    ArrowRight: () => player.skip(SKIP_SECONDS),
    ArrowDown: () => player.toggleSlowMo(),
    N: () => (cutup ? cutup.next() : player.nextClip()),
    S: () => tagger.skip(),
    Backspace: () => { const u = session.undo(); if (u) toast(`Undid ${u}`, 'info'); },
    'Mod+Z': () => { const u = session.undo(); if (u) toast(`Undid ${u}`, 'info'); },
    Enter: () => tagger.confirm(),
    Escape: () => (cutup ? cutup.stop() : tagger.cancel()),
    ...Object.fromEntries(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => [d, () => tagger.pick(Number(d))])),
  });

  const offSession = session.store.subscribe((s, prev) => {
    if (s.tags !== prev.tags) updateMarks();
    if (s.opponent !== prev.opponent || s.gameDate !== prev.gameDate) titleEl.textContent = title();
  });
  const offApp = app.subscribe((s, prev) => {
    if (s.cutup && s.cutup !== prev.cutup) {
      const request = s.cutup;
      app.set({ cutup: null });
      runCutup(request.title, request.tagIds);
    }
  });
  updateMarks();

  // A "Show me" from another screen arrives before this screen exists.
  const pending = app.get().cutup;
  if (pending) {
    app.set({ cutup: null });
    queueMicrotask(() => runCutup(pending.title, pending.tagIds));
  }

  return {
    el,
    destroy() {
      unbind();
      offSession();
      offApp();
      cutup?.stop();
      checklist.destroy();
      taglist.destroy();
      tagger.destroy();
      player.destroy();
    },
  };
}
