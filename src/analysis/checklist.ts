/**
 * Stats → "Watch for" checklist items; tags → live counts.
 * Thresholds live in rules.config.ts.
 */

import { RESULT, SITUATION } from '../model/tag-flow';
import type { ChecklistEntry, RosterPlayer, Side, StatsData, StatsView, Tag } from '../model/types';
import { gameList, playerKey, statsView, type PlayerNumbers, type StatsViewResult } from '../data/stats';
import { RULES } from './rules.config';

export type ItemKind = 'player' | 'team' | 'trend' | 'always';

export interface ChecklistItem {
  id: string;
  kind: ItemKind;
  /** Higher shows first. */
  priority: number;
  /** Short name, e.g. "#3 Brooks — shooter". */
  title: string;
  /** The stat behind it, in plain words. */
  why: string;
  lookFor: string[];
  /** Jersey # for player items. */
  player?: string;
  /** Tags that count toward this item (also used for "Show me"). Missing = manual only. */
  match?: (tag: Tag) => boolean;
  /** How to break down matching tags in the live count. */
  breakdown?: 'play' | 'defense' | 'player' | 'situation';
  /** What one matching tag is called: "three-point attempt". */
  countNoun?: [string, string];
  /** Highlight while the coach is tagging these situations. */
  highlight?: { side?: Side; situations: string[] };
  /** Where it goes in the scouting report when confirmed. */
  reportSection: 'personnel' | 'offense' | 'defense' | 'press' | 'special' | 'keys';
}

export interface LiveCount {
  count: number;
  text: string;
  /** True when count reached the "looks confirmed" threshold. */
  suggest: boolean;
}

// ---------- helpers ----------

const isThree = (t: Tag): boolean => t.result === RESULT.make3 || t.result === RESULT.miss3;
const isFoul = (t: Tag): boolean => /^FT/i.test(t.result);
const isTO = (t: Tag): boolean => t.result === RESULT.to;
const offense = (t: Tag): boolean => t.side === 'O';
const defense = (t: Tag): boolean => t.side === 'D';
const isZone = (d: string): boolean => /zone|2-3|1-3-1|3-2|1-2-2|match/i.test(d);

function fmt(n: number | null): string {
  if (n === null) return '?';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function pct(made: number | null, att: number | null): string {
  if (!made || !att) return '';
  return `, makes ${Math.round((made / att) * 100)}%`;
}

function who(p: { num: string; name: string }): string {
  const last = p.name.split(' ').slice(-1)[0] ?? '';
  return p.num ? `#${p.num}${last ? ` ${last}` : ''}` : p.name;
}

function perGame(view: StatsViewResult): string {
  return view.view === 'last' ? 'last game' : view.view === 'last3' ? 'a game over the last 3' : 'a game';
}

/** Players with meaningful minutes (or top scorers when minutes are missing). */
export function rotationPlayers(view: StatsViewResult): PlayerNumbers[] {
  const hasMinutes = view.players.some((p) => p.min !== null);
  if (hasMinutes) return view.players.filter((p) => (p.min ?? 0) >= RULES.player.minMinutes);
  return [...view.players].sort((a, b) => (b.pts ?? 0) - (a.pts ?? 0)).slice(0, RULES.player.topCountWithoutMinutes);
}

// ---------- stat rules ----------

function playerItems(view: StatsViewResult): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const players = rotationPlayers(view);
  const teamPts = view.team.pts ?? view.players.reduce((s, p) => s + (p.pts ?? 0), 0);
  const topScorer = [...players].sort((a, b) => (b.pts ?? 0) - (a.pts ?? 0))[0];
  const astLeader = [...players].sort((a, b) => (b.ast ?? 0) - (a.ast ?? 0))[0];
  const per = perGame(view);
  const R = RULES.player;

  for (const p of players) {
    const id = playerKey(p);
    const name = who(p);
    const finished = (t: Tag): boolean => offense(t) && !!p.num && t.player === p.num;

    const share = teamPts > 0 && p.pts !== null ? p.pts / teamPts : 0;
    if (p === topScorer || share >= R.topScorerShare) {
      items.push({
        id: `scorer:${id}`, kind: 'player', priority: 100 + (p.pts ?? 0), player: p.num,
        title: `${name}: ${p === topScorer ? 'top scorer' : 'main scorer'}`,
        why: `${name} scores ${fmt(p.pts)} points ${per}${share ? ` (${Math.round(share * 100)}% of their points)` : ''}.`,
        lookFor: ['How do they get him the ball?', 'Is he the first option out of timeouts and to start halves?'],
        match: finished, breakdown: 'play', countNoun: ['possession he finished', 'possessions he finished'],
        reportSection: 'personnel',
      });
    }
    if ((p.tpa ?? 0) >= R.threeAttempts) {
      items.push({
        id: `threes:${id}`, kind: 'player', priority: 80 + (p.tpa ?? 0), player: p.num,
        title: `${name}: three-point shooter`,
        why: `${name} takes ${fmt(p.tpa)} threes ${per}${pct(p.tpm, p.tpa)}.`,
        lookFor: ['Catch-and-shoot or off the dribble?', 'Which spots?', 'Who screens for him?'],
        match: (t) => finished(t) && isThree(t), breakdown: 'play', countNoun: ['three-point attempt', 'three-point attempts'],
        reportSection: 'personnel',
      });
    }
    if ((p.fta ?? 0) >= R.freeThrowAttempts) {
      items.push({
        id: `fouled:${id}`, kind: 'player', priority: 60 + (p.fta ?? 0), player: p.num,
        title: `${name}: gets to the line`,
        why: `${name} shoots ${fmt(p.fta)} free throws ${per}${pct(p.ftm, p.fta)}.`,
        lookFor: ['How does he get fouled: drives, post-ups, offensive boards?'],
        match: (t) => finished(t) && isFoul(t), breakdown: 'play', countNoun: ['time fouled', 'times fouled'],
        reportSection: 'personnel',
      });
    }
    if ((p.to ?? 0) >= R.turnovers) {
      items.push({
        id: `turnovers:${id}`, kind: 'player', priority: 70 + (p.to ?? 0) * 3, player: p.num,
        title: `${name}: turns it over`,
        why: `${name} has ${fmt(p.to)} turnovers ${per}.`,
        lookFor: ['How does he turn it over: pressure, bad passes, charges?', 'Which hand is weaker?'],
        match: (t) => finished(t) && isTO(t), breakdown: 'defense', countNoun: ['turnover', 'turnovers'],
        reportSection: 'personnel',
      });
    }
    if ((p.ast ?? 0) >= R.assists || (p === astLeader && (p.ast ?? 0) > 0)) {
      items.push({
        id: `passer:${id}`, kind: 'player', priority: 55 + (p.ast ?? 0), player: p.num,
        title: `${name}: ${p === astLeader ? 'assist leader' : 'passer'}`,
        why: `${name} has ${fmt(p.ast)} assists ${per}.`,
        lookFor: ['What does he look for first?', 'Does he drive to pass or to score?'],
        match: finished, breakdown: 'play', countNoun: ['possession he finished', 'possessions he finished'],
        reportSection: 'personnel',
      });
    }
    if ((p.oreb ?? 0) >= R.offensiveRebounds) {
      items.push({
        id: `oreb:${id}`, kind: 'player', priority: 45 + (p.oreb ?? 0), player: p.num,
        title: `${name}: offensive rebounder`,
        why: `${name} gets ${fmt(p.oreb)} offensive rebounds ${per}.`,
        lookFor: ['Does he crash every shot? From where?', 'Who boxes him out?'],
        reportSection: 'personnel',
      });
    }
    if ((p.pf ?? 0) >= R.fouls) {
      items.push({
        id: `fouls:${id}`, kind: 'player', priority: 50 + (p.pf ?? 0), player: p.num,
        title: `${name}: foul trouble`,
        why: `${name} commits ${fmt(p.pf)} fouls ${per}.`,
        lookFor: ['What gets him in foul trouble?', 'Who should we attack him with?'],
        match: (t) => defense(t) && t.defender === p.num, breakdown: 'situation', countNoun: ['time he got beat', 'times he got beat'],
        reportSection: 'personnel',
      });
    }
    if ((p.blk ?? 0) >= R.blocks) {
      items.push({
        id: `blocks:${id}`, kind: 'player', priority: 40 + (p.blk ?? 0), player: p.num,
        title: `${name}: shot blocker`,
        why: `${name} blocks ${fmt(p.blk)} shots ${per}.`,
        lookFor: ['Does he leave his man to block?', 'Pump-fake chances?'],
        reportSection: 'personnel',
      });
    }
  }
  return items;
}

function teamItems(view: StatsViewResult): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const t = view.team;
  const R = RULES.team;
  const per = perGame(view);

  if (t.tpa !== null && t.fga && t.tpa / t.fga >= R.threeShare) {
    items.push({
      id: 'team:threes', kind: 'team', priority: 75,
      title: 'They live on threes',
      why: `${Math.round((t.tpa / t.fga) * 100)}% of their shots are threes (${fmt(t.tpa)} ${per}).`,
      lookFor: ['Which sets create their threes?', 'Kick-outs or screens?'],
      match: (tag) => offense(tag) && isThree(tag), breakdown: 'play', countNoun: ['three-point attempt', 'three-point attempts'],
      reportSection: 'offense',
    });
  }
  if ((t.oreb ?? 0) >= R.offensiveRebounds) {
    items.push({
      id: 'team:oreb', kind: 'team', priority: 60,
      title: 'They crash the glass',
      why: `They get ${fmt(t.oreb)} offensive rebounds ${per}.`,
      lookFor: ['Who crashes: bigs only or guards too?'],
      reportSection: 'offense',
    });
  }
  if ((t.to ?? 0) >= R.turnovers) {
    items.push({
      id: 'team:turnovers', kind: 'team', priority: 70,
      title: 'They turn it over',
      why: `They have ${fmt(t.to)} turnovers ${per}.`,
      lookFor: ['Live-ball (steals) or dead-ball turnovers?', 'Against which defense?'],
      match: (tag) => offense(tag) && isTO(tag), breakdown: 'defense', countNoun: ['turnover', 'turnovers'],
      reportSection: 'keys',
    });
  }
  if ((t.stl ?? 0) >= R.steals) {
    items.push({
      id: 'team:steals', kind: 'team', priority: 65,
      title: 'They gamble for steals',
      why: `They get ${fmt(t.stl)} steals ${per}.`,
      lookFor: ['When do they press or trap? After made baskets?', 'Which press?'],
      match: (tag) => defense(tag) && tag.situation === SITUATION.fullCourt, breakdown: 'defense', countNoun: ['press possession', 'press possessions'],
      highlight: { side: 'D', situations: [SITUATION.fullCourt] },
      reportSection: 'press',
    });
  }
  if (t.ast !== null && t.fgm && t.ast / t.fgm < R.assistRate) {
    items.push({
      id: 'team:iso', kind: 'team', priority: 50,
      title: 'Isolation-heavy',
      why: `Only ${Math.round((t.ast / t.fgm) * 100)}% of their baskets are assisted.`,
      lookFor: ['Who creates?', 'Is it isolation or ball screens?'],
      match: offense, breakdown: 'player', countNoun: ['possession', 'possessions'],
      reportSection: 'offense',
    });
  }
  return items;
}

/** Last game vs the player's (and team's) average across all games. */
function trendItems(stats: StatsData): ChecklistItem[] {
  if (!stats.byGame || gameList(stats).length < 2) return [];
  const last = statsView(stats, 'last');
  const season = statsView(stats, 'season');
  const lastGame = last.games[0] ?? 'last game';
  const items: ChecklistItem[] = [];
  const R = RULES.trends;

  const hasMinutes = season.players.some((p) => p.min !== null);
  const starters = [...season.players]
    .sort((a, b) => (hasMinutes ? (b.min ?? 0) - (a.min ?? 0) : (b.pts ?? 0) - (a.pts ?? 0)))
    .slice(0, R.starters);

  for (const avg of season.players) {
    const now = last.players.find((p) => playerKey(p) === playerKey(avg));
    const name = who(avg);
    const id = playerKey(avg);
    if (!now) {
      if (starters.includes(avg)) {
        items.push({
          id: `trend:dnp:${id}`, kind: 'trend', priority: 90, player: avg.num,
          title: `${name} didn't play last game`,
          why: `${name} averages ${fmt(hasMinutes ? avg.min : avg.pts)} ${hasMinutes ? 'minutes' : 'points'} but didn't play in ${lastGame}.`,
          lookFor: ['Injury? Who replaced him?'],
          reportSection: 'personnel',
        });
      }
      continue;
    }
    if (avg.min !== null && now.min !== null && avg.min >= R.minutesFloor && Math.abs(now.min - avg.min) / avg.min >= R.minutesChange) {
      items.push({
        id: `trend:min:${id}`, kind: 'trend', priority: 85, player: avg.num,
        title: `${name}: minutes ${now.min > avg.min ? 'up' : 'down'}`,
        why: `${name} played ${fmt(now.min)} minutes in ${lastGame} (average ${fmt(avg.min)}).`,
        lookFor: ['Role change? Injury? New starter?'],
        reportSection: 'personnel',
      });
    }
    if (avg.pts !== null && now.pts !== null && Math.abs(now.pts - avg.pts) >= R.pointsChange) {
      items.push({
        id: `trend:pts:${id}`, kind: 'trend', priority: 80, player: avg.num,
        title: `${name}: ${now.pts > avg.pts ? 'big night' : 'quiet night'}`,
        why: `${name} scored ${fmt(now.pts)} in ${lastGame} (average ${fmt(avg.pts)}).`,
        lookFor: ['Hot night, or how was he defended?'],
        match: (t) => offense(t) && t.player === avg.num, breakdown: 'play', countNoun: ['possession he finished', 'possessions he finished'],
        reportSection: 'personnel',
      });
    }
  }

  const far = (now: number | null, avg: number | null): boolean =>
    now !== null && avg !== null && avg > 0 && Math.abs(now - avg) >= R.teamChangeMin && Math.abs(now - avg) / avg >= R.teamChangeShare;
  if (far(last.team.to, season.team.to)) {
    items.push({
      id: 'trend:team-to', kind: 'trend', priority: 70,
      title: `Turnovers ${last.team.to! > season.team.to! ? 'up' : 'down'} last game`,
      why: `${fmt(last.team.to)} turnovers in ${lastGame} (average ${fmt(season.team.to)}).`,
      lookFor: ['What changed: the defense they faced?'],
      match: (t) => offense(t) && isTO(t), breakdown: 'defense', countNoun: ['turnover', 'turnovers'],
      reportSection: 'keys',
    });
  }
  if (far(last.team.tpa, season.team.tpa)) {
    items.push({
      id: 'trend:team-3pa', kind: 'trend', priority: 65,
      title: `Three-point attempts ${last.team.tpa! > season.team.tpa! ? 'up' : 'down'} last game`,
      why: `${fmt(last.team.tpa)} threes in ${lastGame} (average ${fmt(season.team.tpa)}).`,
      lookFor: ['What changed: the defense they faced?'],
      match: (t) => offense(t) && isThree(t), breakdown: 'defense', countNoun: ['three-point attempt', 'three-point attempts'],
      reportSection: 'offense',
    });
  }
  return items;
}

// ---------- always-check ----------

export const ALWAYS_ITEMS: ChecklistItem[] = [
  {
    id: 'always:first-possession', kind: 'always', priority: 0,
    title: 'First possession of each half',
    why: 'Always check.', lookFor: ['Scripted plays to start halves?'],
    reportSection: 'special',
  },
  {
    id: 'always:timeouts', kind: 'always', priority: 0,
    title: 'After timeouts',
    why: 'Always check.', lookFor: ['What do they run out of a timeout?'],
    reportSection: 'special',
  },
  {
    id: 'always:oob', kind: 'always', priority: 0,
    title: 'Out of bounds plays',
    why: 'Always check.', lookFor: ['Baseline and sideline: who inbounds?', 'What is the first look?'],
    match: (t) => offense(t) && (t.situation === SITUATION.blob || t.situation === SITUATION.slob),
    breakdown: 'play', countNoun: ['out-of-bounds play', 'out-of-bounds plays'],
    highlight: { side: 'O', situations: [SITUATION.blob, SITUATION.slob] },
    reportSection: 'special',
  },
  {
    id: 'always:press', kind: 'always', priority: 0,
    title: 'Do they press after made baskets?',
    why: 'Always check.', lookFor: ['Which press, and when?'],
    match: (t) => defense(t) && t.situation === SITUATION.fullCourt,
    breakdown: 'defense', countNoun: ['press possession', 'press possessions'],
    highlight: { side: 'D', situations: [SITUATION.fullCourt] },
    reportSection: 'press',
  },
  {
    id: 'always:ball-screens', kind: 'always', priority: 0,
    title: 'How they guard ball screens',
    why: 'Always check.', lookFor: ['Hedge, switch, go under or drop?'],
    match: (t) => defense(t) && !!t.coverage,
    breakdown: 'defense', countNoun: ['ball screen', 'ball screens'],
    highlight: { side: 'D', situations: [SITUATION.halfCourt] },
    reportSection: 'defense',
  },
  {
    id: 'always:late-game', kind: 'always', priority: 0,
    title: 'End of quarters and late-game sets',
    why: 'Always check.', lookFor: ['Who gets the last shot?', 'Do they foul when behind?'],
    reportSection: 'special',
  },
  {
    id: 'always:matchup', kind: 'always', priority: 0,
    title: 'Who guards our best player?',
    why: 'Always check.', lookFor: ['Who do they put on our best player? Do they help off anyone?'],
    reportSection: 'defense',
  },
];

// ---------- public ----------

export function buildChecklist(stats: StatsData | null, view: StatsView): ChecklistItem[] {
  const statItems = stats ? (() => {
    const v = statsView(stats, view);
    return [...playerItems(v), ...teamItems(v), ...trendItems(stats)];
  })() : [];
  statItems.sort((a, b) => b.priority - a.priority);
  return [...statItems, ...ALWAYS_ITEMS];
}

export function matchingTags(item: ChecklistItem, tags: readonly Tag[]): Tag[] {
  return item.match ? tags.filter(item.match) : [];
}

function breakdownKey(item: ChecklistItem, t: Tag, roster: readonly RosterPlayer[]): string {
  switch (item.breakdown) {
    case 'play': return t.play || 'no play named';
    case 'defense': return t.defense ? (isZone(t.defense) && t.side === 'O' ? 'vs zone' : `vs ${t.defense.toLowerCase()}`) : 'defense not noted';
    case 'player': {
      if (!t.player) return 'unknown';
      const p = roster.find((r) => r.num === t.player);
      return p?.name ? `#${t.player} ${p.name.split(' ').slice(-1)[0]}` : `#${t.player}`;
    }
    case 'situation': return t.situation || 'other';
    default: return '';
  }
}

/** "Seen so far: 5 three-point attempts (Horns 3, Box 2)". Null for manual-only items. */
export function liveCount(item: ChecklistItem, tags: readonly Tag[], roster: readonly RosterPlayer[] = []): LiveCount | null {
  if (!item.match) return null;
  const hits = matchingTags(item, tags);
  const [one, many] = item.countNoun ?? ['possession', 'possessions'];
  if (hits.length === 0) return { count: 0, text: `Seen so far: none tagged yet`, suggest: false };
  let detail = '';
  if (item.breakdown) {
    const counts = new Map<string, number>();
    for (const t of hits) {
      const k = breakdownKey(item, t, roster);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    detail = ` (${top.map(([k, n]) => `${k} ${n}`).join(', ')})`;
  }
  return {
    count: hits.length,
    text: `Seen so far: ${hits.length} ${hits.length === 1 ? one : many}${detail}`,
    suggest: hits.length >= RULES.suggestConfirmAt,
  };
}

export function isHighlighted(item: ChecklistItem, side: Side | '', situation: string): boolean {
  if (!item.highlight || !situation) return false;
  if (item.highlight.side && side && item.highlight.side !== side) return false;
  return item.highlight.situations.includes(situation);
}

/** Sort: open items first by priority, then "not sure", then confirmed, then "not really". */
export function orderItems(items: readonly ChecklistItem[], entries: Record<string, ChecklistEntry>): ChecklistItem[] {
  const rank = (id: string): number => {
    const v = entries[id]?.verdict;
    return v === 'confirmed' ? 2 : v === 'not-really' ? 3 : v === 'not-sure' ? 1 : 0;
  };
  return [...items].sort((a, b) => rank(a.id) - rank(b.id) || b.priority - a.priority);
}
