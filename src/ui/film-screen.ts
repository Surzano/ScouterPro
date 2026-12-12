import { gameTitle, type AppStore } from '../state/app';
import { h, icon, ICONS } from './dom';
import { createPlayer, SKIP_SECONDS } from './player';
import type { Screen } from './screen';
import { bindShortcuts } from './shortcuts';
import { topBar } from './top-bar';

function panelSection(title: string, body: string): HTMLElement {
  return h(
    'section',
    { class: 'panel-section' },
    h('h2', { class: 'panel-title' }, title),
    h('p', { class: 'panel-placeholder' }, body),
  );
}

export function createFilmScreen(store: AppStore): Screen {
  const state = store.get();
  const player = createPlayer(state.clips);

  const homeBtn = h(
    'button',
    { class: 'btn btn-bar', attrs: { type: 'button' }, on: { click: () => store.set({ screen: 'home' }) } },
    icon(ICONS.home), h('span', {}, 'Home'),
  );
  const title = gameTitle(state) || 'Game film';

  const side = h(
    'aside',
    { class: 'side-panel', attrs: { 'aria-label': 'Tagging' } },
    panelSection('Tag this possession', 'Tagging buttons arrive in the next update.'),
    panelSection('Watch for', 'Load their stats to build this checklist (coming soon).'),
    panelSection('Last 5 tags', 'No possessions tagged yet.'),
  );

  const el = h(
    'div',
    { class: 'film-screen' },
    topBar(h('span', { class: 'game-title' }, title), homeBtn),
    h('main', { class: 'film-main' }, player.el, side),
  );

  const unbind = bindShortcuts({
    Space: () => player.toggle(),
    ArrowLeft: () => player.skip(-SKIP_SECONDS),
    ArrowRight: () => player.skip(SKIP_SECONDS),
    ArrowDown: () => player.toggleSlowMo(),
    N: () => player.nextClip(),
  });

  return {
    el,
    destroy() {
      unbind();
      player.destroy();
    },
  };
}
