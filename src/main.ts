import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import './styles.css';

import { BRAND } from './brand';
import { createAppStore, type AppContext, type Screen as ScreenName } from './state/app';
import { SessionController } from './state/session-controller';
import { listSessions } from './state/storage';
import { createFilmScreen } from './ui/film-screen';
import { createHelpScreen } from './ui/help';
import { createHomeScreen } from './ui/home';
import { createReportScreen } from './ui/report';
import type { Screen } from './ui/screen';
import { createTendenciesScreen } from './ui/tendencies';

document.title = BRAND.appName;

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app');

const ctx: AppContext = { app: createAppStore(), session: new SessionController() };
let current: Screen | undefined;

function show(name: ScreenName): void {
  current?.destroy();
  const screen = name === 'film' && ctx.app.get().clips.length === 0 ? 'home' : name;
  if (screen !== name) ctx.app.set({ screen });
  current =
    screen === 'film' ? createFilmScreen(ctx)
    : screen === 'tendencies' ? createTendenciesScreen(ctx)
    : screen === 'report' ? createReportScreen(ctx)
    : screen === 'help' ? createHelpScreen(ctx)
    : createHomeScreen(ctx);
  root!.replaceChildren(current.el);
  document.documentElement.dataset.screen = screen;
  window.scrollTo(0, 0);
}

ctx.app.subscribe((state, prev) => {
  if (state.screen !== prev.screen) show(state.screen);
});
// Keep the "Continue" list fresh after saves.
ctx.session.store.subscribe(() => {
  void ctx.session.saved.then(() => listSessions()).then((recent) => ctx.app.set({ recent }));
});
show(ctx.app.get().screen);
