import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import './styles.css';

import { createAppStore, type Screen as ScreenName } from './state/app';
import { createFilmScreen } from './ui/film-screen';
import { createHomeScreen } from './ui/home';
import type { Screen } from './ui/screen';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');

const store = createAppStore();
let current: Screen | undefined;

function show(name: ScreenName): void {
  current?.destroy();
  current = name === 'film' && store.get().clips.length > 0 ? createFilmScreen(store) : createHomeScreen(store);
  root!.replaceChildren(current.el);
  document.documentElement.dataset.screen = name;
}

store.subscribe((state, prev) => {
  if (state.screen !== prev.screen) show(state.screen);
});
show(store.get().screen);
