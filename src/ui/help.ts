import type { AppContext } from '../state/app';
import { h, icon, ICONS } from './dom';
import type { Screen } from './screen';
import { topBar } from './top-bar';

const STEPS: [string, string][] = [
  ['Sign in to Hudl on the computer', 'Use a coach or admin account. Players can’t download video.'],
  ['Open the opponent’s game', 'Find the game in your library (or the exchanged game from the other team).'],
  ['Find the download option', 'Look for Download, usually under the ⋯ (more) menu on the game or in the video player. Hudl moves this around, so ask your admin if you can’t find it.'],
  ['Pick what to download', 'Either the whole game as one video (MP4), or the clips. Clips come as one ZIP file. Both work here.'],
  ['Wait for the email or the download', 'Hudl may email you a link when the file is ready. Save it to your Downloads folder.'],
  ['Open it in Film Room', 'On the Home screen, step 2: “Open a video or ZIP file”. You don’t need to unzip anything.'],
];

export function createHelpScreen({ app }: AppContext): Screen {
  const el = h('div', { class: 'page-screen' },
    topBar(h('button', { class: 'btn btn-bar', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'home' }) } }, icon(ICONS.home), h('span', {}, 'Home'))),
    h('main', { class: 'help-main' },
      h('h1', { class: 'home-title' }, 'How to download film from Hudl'),
      h('p', { class: 'step-hint' }, 'You do this once per game. The film stays on your computer. Nothing is uploaded.'),
      h('ol', { class: 'help-steps' }, ...STEPS.map(([title, text], i) =>
        h('li', { class: 'help-step' },
          h('span', { class: 'step-num', attrs: { 'aria-hidden': 'true' } }, String(i + 1)),
          h('div', {}, h('strong', {}, title), h('p', {}, text)),
        ),
      )),
      h('section', { class: 'help-tips' },
        h('h2', { class: 'step-title' }, 'If the video won’t play'),
        h('ul', {},
          h('li', {}, 'Use Google Chrome or Safari.'),
          h('li', {}, 'Download the MP4 version from Hudl instead of another format.'),
          h('li', {}, 'If a ZIP says it is incomplete, download it again.'),
        ),
        h('h2', { class: 'step-title' }, 'Keyboard shortcuts (optional)'),
        h('ul', { class: 'shortcut-list' },
          h('li', {}, h('kbd', {}, 'Space'), ' play / pause'),
          h('li', {}, h('kbd', {}, '←'), ' ', h('kbd', {}, '→'), ' back / forward 5 seconds'),
          h('li', {}, h('kbd', {}, '↓'), ' slow motion on / off'),
          h('li', {}, h('kbd', {}, '1'), '–', h('kbd', {}, '9'), ' pick a tagging button'),
          h('li', {}, h('kbd', {}, 'S'), ' skip a question'),
          h('li', {}, h('kbd', {}, '⌫'), ' undo'),
          h('li', {}, h('kbd', {}, 'N'), ' next clip'),
        ),
      ),
    ),
  );
  return { el, destroy() {} };
}
