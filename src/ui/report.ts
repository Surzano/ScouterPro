import { buildReport, sectionText, type ReportSection } from '../analysis/report';
import { playLogCsv } from '../data/playlog';
import { fileSafe, gameLabel } from '../model/session';
import { gameTitle, type AppContext } from '../state/app';
import { downloadText } from '../state/storage';
import { h, icon, ICONS } from './dom';
import type { Screen } from './screen';
import { statsViewToggle } from './stats-view-toggle';
import { toast } from './toast';
import { topBar } from './top-bar';

/**
 * The 3-page scouting report, filled in from stats + tags + confirmed
 * checklist items. Every section can be edited; Print / Save PDF uses the
 * browser's print window.
 */
export function createReportScreen({ app, session }: AppContext): Screen {
  const pages = h('div', { class: 'report-pages' });

  function sectionEl(section: ReportSection): HTMLElement {
    const edited = session.session.reportEdits[section.id];
    const text = edited ?? sectionText(section);
    const box = h('div', {
      class: 'report-text',
      attrs: { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': `${section.title} (you can edit this)`, spellcheck: 'true' },
      on: {
        blur: () => {
          const value = box.innerText.replace(/\n{3,}/g, '\n\n').trim();
          if (value === (session.session.reportEdits[section.id] ?? sectionText(section)).trim()) return;
          session.update((s) => ({ reportEdits: { ...s.reportEdits, [section.id]: value } }), `edit to "${section.title}"`);
        },
      },
    });
    box.textContent = text;
    return h('section', { class: 'report-section' },
      h('div', { class: 'report-section-head' },
        h('h3', {}, section.title),
        edited !== undefined
          ? h('button', {
              class: 'btn btn-tiny no-print', text: 'Undo my edits', attrs: { type: 'button', title: 'Go back to the filled-in text' },
              on: { click: () => session.update((s) => { const next = { ...s.reportEdits }; delete next[section.id]; return { reportEdits: next }; }, `reset of "${section.title}"`) },
            })
          : null,
      ),
      box,
    );
  }

  function render(): void {
    const report = buildReport(session.session);
    pages.replaceChildren(...report.pages.map((page, i) =>
      h('article', { class: 'report-page' },
        h('header', { class: 'report-head' },
          h('div', {}, h('h1', {}, report.title), h('p', {}, report.subtitle)),
          h('span', { class: 'report-pageno' }, `${i + 1} / ${report.pages.length} · ${page.title}`),
        ),
        ...page.sections.map(sectionEl),
      ),
    ));
  }

  const off = session.store.subscribe((s, prev) => {
    if (s.reportEdits !== prev.reportEdits || s.tags !== prev.tags || s.checklist !== prev.checklist || s.stats !== prev.stats || s.statsView !== prev.statsView || s.opponent !== prev.opponent) {
      if (!(document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable)) render();
    }
  });
  render();

  const hasFilm = app.get().clips.length > 0;
  const el = h('div', { class: 'page-screen report-screen' },
    topBar(
      h('span', { class: 'game-title' }, gameTitle(session.session)),
      h('button', { class: 'btn btn-bar', text: 'Their tendencies', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'tendencies' }) } }),
      hasFilm ? h('button', { class: 'btn btn-bar', text: 'Back to film', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'film' }) } }) : null,
      h('button', { class: 'btn btn-bar', attrs: { type: 'button' }, on: { click: () => app.set({ screen: 'home' }) } }, icon(ICONS.home), h('span', {}, 'Home')),
    ),
    h('div', { class: 'report-toolbar no-print' },
      h('p', { class: 'step-hint' }, 'Click any section to change the words. Your changes are saved.'),
      statsViewToggle(session),
      h('button', { class: 'btn', text: 'Download play log (.csv)', attrs: { type: 'button' }, on: {
        click: () => {
          const s = session.session;
          if (!s.tags.length) { toast('Tag some possessions first.', 'info'); return; }
          downloadText(`${fileSafe(gameLabel(s))} play log.csv`, playLogCsv(s.tags, gameLabel(s)), 'text/csv');
        },
      } }),
      h('button', { class: 'btn btn-primary', text: 'Print / Save PDF', attrs: { type: 'button' }, on: { click: () => window.print() } }),
    ),
    pages,
  );
  return { el, destroy: off };
}
