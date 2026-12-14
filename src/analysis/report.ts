/**
 * Builds the 3-page scouting report from stats + tags + confirmed checklist
 * items + notes. Every section is plain lines of text so the coach can edit
 * it; edits are stored per section id and win over the generated text.
 */

import { playerKey, statsView, type PlayerNumbers } from '../data/stats';
import { BRAND } from '../brand';
import { gameLabel } from '../model/session';
import type { Session } from '../model/types';
import { buildChecklist, rotationPlayers, type ChecklistItem } from './checklist';
import { CONFIDENCE_LABEL } from './rules.config';
import { buildTendencies, gamePlanKeys, jerseyName, stillToCheck, type TendencyCard } from './tendencies';

export interface ReportSection {
  id: string;
  title: string;
  lines: string[];
}

export interface ReportPage {
  title: string;
  sections: ReportSection[];
}

export interface Report {
  title: string;
  subtitle: string;
  pages: ReportPage[];
}

function n1(v: number | null): string {
  if (v === null) return '–';
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function statLine(p: PlayerNumbers): string {
  const parts = [`${n1(p.pts)} pts`];
  if (p.reb !== null) parts.push(`${n1(p.reb)} reb`);
  if (p.ast !== null) parts.push(`${n1(p.ast)} ast`);
  if (p.tpa) parts.push(`${n1(p.tpm)}-${n1(p.tpa)} 3PT`);
  if (p.to !== null) parts.push(`${n1(p.to)} TO`);
  if (p.min !== null) parts.push(`${n1(p.min)} min`);
  return parts.join(' · ');
}

function cardLine(card: TendencyCard): string | null {
  if (card.possessions === 0) return null;
  return `${card.title}: ${card.headline}. ${card.detail} [${CONFIDENCE_LABEL[card.confidence]} evidence, ${card.possessions} poss.]`;
}

function confirmedNotes(items: readonly ChecklistItem[], session: Session, filter: (i: ChecklistItem) => boolean): string[] {
  return items
    .filter((i) => filter(i) && session.checklist[i.id]?.verdict === 'confirmed')
    .map((i) => {
      const note = session.checklist[i.id]?.note.trim();
      return `${i.title}${note ? `: ${note}` : ''}`;
    });
}

export function buildReport(session: Session): Report {
  const tags = session.tags;
  const roster = session.roster;
  const view = session.stats ? statsView(session.stats, session.statsView) : null;
  const checklist = buildChecklist(session.stats, session.statsView);
  const rotation = view ? rotationPlayers(view) : [];
  const topPlayers = rotation.slice(0, 3).map((p) => p.num).filter(Boolean);
  const cards = buildTendencies(tags, roster, topPlayers);
  const card = (id: string): TendencyCard | undefined => cards.find((c) => c.id === id);
  const keys = gamePlanKeys(tags, roster, checklist, session.checklist);

  // ---------- page 1: overview ----------
  const keyLines = keys.length
    ? keys.map((k, i) => `${i + 1}. ${k.text}: ${k.why}`)
    : ['Tag more possessions or confirm checklist items to build the keys.'];

  const teamLines: string[] = [];
  if (view) {
    const t = view.team;
    const viewName = view.view === 'last' ? 'Last game' : view.view === 'last3' ? 'Last 3 games' : 'Season';
    teamLines.push(`${viewName}${view.games.length ? ` (${view.games.join(', ')})` : ''}, per game:`);
    teamLines.push([
      `${n1(t.pts)} points`,
      t.fga ? `${n1(t.fgm)}-${n1(t.fga)} FG` : '',
      t.tpa ? `${n1(t.tpm)}-${n1(t.tpa)} 3PT` : '',
      t.to !== null ? `${n1(t.to)} turnovers` : '',
      t.stl !== null ? `${n1(t.stl)} steals` : '',
      t.oreb !== null ? `${n1(t.oreb)} offensive rebounds` : '',
    ].filter(Boolean).join(' · '));
  }
  const o = tags.filter((t) => t.side === 'O');
  if (tags.length) {
    const pts = o.reduce((s, t) => s + t.pts, 0);
    teamLines.push(`Film: ${tags.length} possessions tagged (${o.length} on offense, ${tags.length - o.length} on defense). ${o.length ? `${(pts / o.length).toFixed(2)} points per offensive possession.` : ''}`.trim());
  }

  const personnel: ReportSection[] = [];
  const players: PlayerNumbers[] = view
    ? [...rotation].sort((a, b) => (b.min ?? b.pts ?? 0) - (a.min ?? a.pts ?? 0))
    : [];
  const starters = players.slice(0, 5);
  const subs = players.slice(5);
  const playerLines = (list: PlayerNumbers[]): string[] =>
    list.map((p) => {
      const items = checklist.filter((i) => i.player === p.num && session.checklist[i.id]?.verdict === 'confirmed');
      const notes = items.map((i) => session.checklist[i.id]?.note.trim() || i.title.split(': ').slice(1).join(': ')).filter(Boolean);
      const finished = o.filter((t) => t.player === p.num);
      const film = finished.length ? ` Film: finished ${finished.length} possessions.` : '';
      return `${jerseyName(roster, p.num)}${p.pos ? ` (${p.pos})` : ''}: ${statLine(p)}.${notes.length ? ` ${notes.join('; ')}.` : ''}${film}`;
    });
  if (players.length) {
    personnel.push({ id: 'starters', title: 'Starters', lines: playerLines(starters) });
    if (subs.length) personnel.push({ id: 'subs', title: 'Bench', lines: playerLines(subs) });
  } else {
    const finishers = [...new Set(o.map((t) => t.player).filter(Boolean))];
    personnel.push({
      id: 'starters', title: 'Personnel',
      lines: finishers.length
        ? finishers.map((num) => `${jerseyName(roster, num)}: finished ${o.filter((t) => t.player === num).length} possessions on film.`)
        : ['Load their stats to fill in personnel.'],
    });
  }

  // ---------- page 2: their offense ----------
  const offenseLines = ['o:hc-man', 'o:hc-zone', 'o:transition', 'o:press-break']
    .map((id) => card(id)).filter((c): c is TendencyCard => !!c).map(cardLine).filter((l): l is string => !!l);
  offenseLines.push(...confirmedNotes(checklist, session, (i) => i.reportSection === 'offense'));

  const playCounts = new Map<string, number>();
  for (const t of o) if (t.play) playCounts.set(t.play, (playCounts.get(t.play) ?? 0) + 1);
  const playLines = [...playCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([play, count]) => {
    const runs = o.filter((t) => t.play === play);
    const pts = runs.reduce((s, t) => s + t.pts, 0);
    const finishers = [...new Set(runs.map((t) => t.player).filter(Boolean))].slice(0, 2).map((n) => jerseyName(roster, n));
    return `${play}: run ${count} times, ${(pts / count).toFixed(2)} points each${finishers.length ? `, for ${finishers.join(' / ')}` : ''}.`;
  });

  const specialLines = ['o:blob', 'o:slob'].map((id) => card(id)).filter((c): c is TendencyCard => !!c).map(cardLine).filter((l): l is string => !!l);
  specialLines.push(...confirmedNotes(checklist, session, (i) => i.reportSection === 'special'));
  const open = stillToCheck(tags, session.checklist).filter(({ item }) => item.reportSection === 'special');
  if (open.length) specialLines.push(`Still to check: ${open.map(({ item }) => item.title.toLowerCase()).join(', ')}.`);

  // ---------- page 3: their defense ----------
  const defenseLines = ['d:half-court'].map((id) => card(id)).filter((c): c is TendencyCard => !!c).map(cardLine).filter((l): l is string => !!l);
  defenseLines.push(...confirmedNotes(checklist, session, (i) => i.reportSection === 'defense'));
  const pressLines = ['d:press', 'd:oob'].map((id) => card(id)).filter((c): c is TendencyCard => !!c).map(cardLine).filter((l): l is string => !!l);
  pressLines.push(...confirmedNotes(checklist, session, (i) => i.reportSection === 'press'));
  const attack = card('d:attack');
  const attackLines = attack && attack.possessions ? [`${attack.headline}. ${attack.detail}`] : [];
  const foulItems = checklist.filter((i) => i.id.startsWith('fouls:'));
  for (const item of foulItems) attackLines.push(`${item.why} ${session.checklist[item.id]?.note.trim() ?? ''}`.trim());

  const keysExtra = confirmedNotes(checklist, session, (i) => i.reportSection === 'keys');
  const notes = tags.filter((t) => t.note.trim()).map((t) => `#${t.num}: ${t.note.trim()}`);

  const filled = (lines: string[], empty: string): string[] => (lines.length ? lines : [empty]);
  const title = `Scouting report: ${session.opponent.trim() || 'Opponent'}`;
  return {
    title,
    subtitle: [BRAND.program, gameLabel(session) !== 'Game' ? `Film: ${gameLabel(session)}` : '', `Prepared ${new Date().toLocaleDateString()}`].filter(Boolean).join(' · '),
    pages: [
      {
        title: 'Overview',
        sections: [
          { id: 'keys', title: 'Keys to the game', lines: [...keyLines, ...keysExtra] },
          { id: 'team', title: 'Team numbers', lines: filled(teamLines, 'Load their stats to fill in team numbers.') },
          ...personnel,
        ],
      },
      {
        title: 'Their offense',
        sections: [
          { id: 'offense', title: 'Half court and transition', lines: filled(offenseLines, 'Tag offensive possessions to fill this in.') },
          { id: 'plays', title: 'Plays they run', lines: filled(playLines, 'Name plays while tagging to list them here.') },
          { id: 'special', title: 'Special situations', lines: filled(specialLines, 'Tag out-of-bounds plays to fill this in.') },
        ],
      },
      {
        title: 'Their defense',
        sections: [
          { id: 'defense', title: 'Half-court defense', lines: filled(defenseLines, 'Tag their defense to fill this in.') },
          { id: 'press', title: 'Full-court defense and out of bounds', lines: filled(pressLines, 'No press tagged yet.') },
          { id: 'attack', title: 'Who to attack', lines: filled(attackLines, 'Note who got beat on defensive possessions.') },
          { id: 'notes', title: 'Film notes', lines: filled(notes, 'No notes yet.') },
        ],
      },
    ],
  };
}

export function sectionText(section: ReportSection): string {
  return section.lines.join('\n');
}

/** Player keys of the top players (used to pick player cards). */
export function topPlayerNums(session: Session): string[] {
  if (!session.stats) return [];
  const view = statsView(session.stats, session.statsView);
  return rotationPlayers(view).slice(0, 3).map((p) => p.num || playerKey(p)).filter(Boolean);
}

