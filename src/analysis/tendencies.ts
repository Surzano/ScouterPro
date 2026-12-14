/**
 * Tags (+ stats) → "when this happens, they do that" findings with how much
 * evidence backs each one, and the top keys for the game plan.
 */

import { RESULT, SITUATION } from '../model/tag-flow';
import type { ChecklistEntry, RosterPlayer, Tag } from '../model/types';
import { ALWAYS_ITEMS, matchingTags, type ChecklistItem } from './checklist';
import { confidenceFor, type Confidence } from './rules.config';

export interface TendencyCard {
  id: string;
  /** Situation label, e.g. "Baseline out of bounds". */
  title: string;
  /** One sentence: "Box to #3 Brooks for a three". */
  headline: string;
  /** 1–2 sentences with the numbers in plain words. */
  detail: string;
  possessions: number;
  confidence: Confidence;
  tagIds: string[];
  group: 'offense' | 'defense' | 'player';
}

export interface GameKey {
  id: string;
  text: string;
  why: string;
  score: number;
  tagIds: string[];
}

// ---------- small stats over tags ----------

const isZone = (d: string): boolean => /zone|2-3|1-3-1|3-2|1-2-2|match/i.test(d);

function ppp(tags: readonly Tag[]): number {
  return tags.length ? tags.reduce((s, t) => s + t.pts, 0) / tags.length : 0;
}

function fmtPpp(n: number): string {
  return String(Number(n.toFixed(2)));
}

function countBy(tags: readonly Tag[], key: (t: Tag) => string): [string, number][] {
  const counts = new Map<string, number>();
  for (const t of tags) {
    const k = key(t);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function jerseyName(roster: readonly RosterPlayer[], num: string): string {
  const p = roster.find((r) => r.num === num);
  const last = p?.name ? p.name.split(' ').slice(-1)[0] : '';
  return last ? `#${num} ${last}` : `#${num}`;
}

function shotWord(tags: readonly Tag[]): string {
  const threes = tags.filter((t) => t.result === RESULT.make3 || t.result === RESULT.miss3).length;
  const twos = tags.filter((t) => t.result === RESULT.make2 || t.result === RESULT.miss2).length;
  const fts = tags.filter((t) => /^FT/.test(t.result)).length;
  if (threes >= twos && threes >= fts && threes > 0) return ' for a three';
  if (fts > twos && fts > 0) return ' to get to the line';
  if (twos > 0) return ' for a 2';
  return '';
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

// ---------- offense cards ----------

interface OffenseSpec {
  id: string;
  title: string;
  filter: (t: Tag) => boolean;
  inbounds?: boolean;
}

const OFFENSE: OffenseSpec[] = [
  { id: 'o:blob', title: 'Baseline out of bounds', filter: (t) => t.situation === SITUATION.blob, inbounds: true },
  { id: 'o:slob', title: 'Sideline out of bounds', filter: (t) => t.situation === SITUATION.slob, inbounds: true },
  { id: 'o:hc-man', title: 'Half court vs man', filter: (t) => t.situation === SITUATION.halfCourt && t.defense === 'Man' },
  { id: 'o:hc-zone', title: 'Half court vs zone', filter: (t) => t.situation === SITUATION.halfCourt && isZone(t.defense) },
  { id: 'o:transition', title: 'Fast break', filter: (t) => t.situation === SITUATION.transition },
  { id: 'o:press-break', title: 'Breaking a press', filter: (t) => t.situation === SITUATION.pressBreak },
];

function offenseCard(spec: OffenseSpec, all: readonly Tag[], roster: readonly RosterPlayer[]): TendencyCard {
  const tags = all.filter((t) => t.side === 'O' && spec.filter(t));
  const n = tags.length;
  const base = { id: spec.id, title: spec.title, possessions: n, confidence: confidenceFor(n), tagIds: tags.map((t) => t.id), group: 'offense' as const };
  if (n === 0) return { ...base, headline: 'Nothing tagged yet', detail: '' };

  const [topPlay] = countBy(tags, (t) => t.play);
  const [topFinisher] = countBy(tags, (t) => t.player);
  const playTags = topPlay ? tags.filter((t) => t.play === topPlay[0]) : [];
  const [playFinisher] = countBy(playTags, (t) => t.player);

  let headline: string;
  if (topPlay && playFinisher && playFinisher[1] / playTags.length >= 0.5) {
    headline = `${topPlay[0]} to ${jerseyName(roster, playFinisher[0])}${shotWord(playTags.filter((t) => t.player === playFinisher[0]))}`;
  } else if (topPlay) {
    headline = `${topPlay[0]} most often (${topPlay[1]} of ${n})`;
  } else if (topFinisher) {
    headline = `Looks for ${jerseyName(roster, topFinisher[0])} (${topFinisher[1]} of ${n})`;
  } else {
    headline = `${fmtPpp(ppp(tags))} points per possession`;
  }

  const to = tags.filter((t) => t.result === RESULT.to).length;
  const parts = [`${plural(n, 'possession')}, ${fmtPpp(ppp(tags))} points per possession`];
  if (to) parts.push(`${plural(to, 'turnover')}`);
  let detail = `${parts.join(', ')}.`;
  if (spec.inbounds) {
    const [inb] = countBy(tags, (t) => t.inbounder);
    if (inb) detail += ` ${jerseyName(roster, inb[0])} inbounds ${inb[1]} of ${n}.`;
  }
  if (topFinisher && !(topPlay && playFinisher && topFinisher[0] === playFinisher[0])) {
    detail += ` Most finished by ${jerseyName(roster, topFinisher[0])} (${topFinisher[1]}).`;
  }
  return { ...base, headline, detail };
}

// ---------- defense cards ----------

function defenseMix(tags: readonly Tag[]): string {
  return countBy(tags, (t) => t.defense).slice(0, 3).map(([d, k]) => `${d} ${k}`).join(', ');
}

function defenseCards(all: readonly Tag[], roster: readonly RosterPlayer[]): TendencyCard[] {
  const d = all.filter((t) => t.side === 'D');
  const cards: TendencyCard[] = [];
  const card = (id: string, title: string, tags: Tag[], headline: string, detail: string): void => {
    cards.push({ id, title, headline: tags.length ? headline : 'Nothing tagged yet', detail: tags.length ? detail : '', possessions: tags.length, confidence: confidenceFor(tags.length), tagIds: tags.map((t) => t.id), group: 'defense' });
  };

  const hc = d.filter((t) => t.situation === SITUATION.halfCourt);
  {
    const [top] = countBy(hc, (t) => t.defense);
    const byDefense = countBy(hc, (t) => t.defense)
      .filter(([, k]) => k >= 2)
      .map(([def]) => `${fmtPpp(ppp(hc.filter((t) => t.defense === def)))} vs ${def.toLowerCase()}`);
    const coverage = countBy(hc, (t) => t.coverage).map(([c, k]) => `${c.toLowerCase()} ${k}`);
    card(
      'd:half-court', 'Their half-court defense', hc,
      top ? `Mostly ${top[0].toLowerCase()} (${top[1]} of ${hc.length})` : `${hc.length} possessions`,
      [
        `Mix: ${defenseMix(hc) || 'not noted'}.`,
        byDefense.length ? `Points allowed per possession: ${byDefense.join(', ')}.` : '',
        coverage.length ? `Ball screens: ${coverage.join(', ')}.` : '',
      ].filter(Boolean).join(' '),
    );
  }

  const press = d.filter((t) => t.situation === SITUATION.fullCourt);
  {
    const [top] = countBy(press, (t) => t.defense);
    const forced = press.filter((t) => t.result === RESULT.to).length;
    card(
      'd:press', 'Their full-court press', press,
      top ? `${top[0]} (${top[1]} of ${press.length})` : `${press.length} press possessions`,
      `Forced ${plural(forced, 'turnover')} on ${plural(press.length, 'possession')}; allowed ${fmtPpp(ppp(press))} points per possession.`,
    );
  }

  const oob = d.filter((t) => t.situation === SITUATION.blob || t.situation === SITUATION.slob);
  {
    const [top] = countBy(oob, (t) => t.defense);
    card(
      'd:oob', 'Their out-of-bounds defense', oob,
      top ? `${top[0]} (${top[1]} of ${oob.length})` : `${oob.length} possessions`,
      `Allowed ${fmtPpp(ppp(oob))} points per possession.`,
    );
  }

  const beaten = d.filter((t) => t.defender);
  {
    const rows = countBy(beaten, (t) => t.defender).map(([num, k]) => ({
      num, k, pts: beaten.filter((t) => t.defender === num).reduce((s, t) => s + t.pts, 0),
    })).sort((a, b) => b.pts - a.pts || b.k - a.k);
    const top = rows[0];
    card(
      'd:attack', 'Who to attack', beaten,
      top ? `Attack ${jerseyName(roster, top.num)}` : 'Nobody noted yet',
      rows.slice(0, 3).map((r) => `${jerseyName(roster, r.num)} gave up ${plural(r.pts, 'point')} on ${plural(r.k, 'possession')}`).join('; ') + '.',
    );
  }
  return cards;
}

// ---------- player cards ----------

function playerCards(all: readonly Tag[], roster: readonly RosterPlayer[], topPlayers: readonly string[]): TendencyCard[] {
  const o = all.filter((t) => t.side === 'O' && t.player);
  const byCount = countBy(o, (t) => t.player).map(([num]) => num);
  const nums = [...new Set([...topPlayers, ...byCount])].slice(0, 4);
  return nums.map((num) => {
    const tags = o.filter((t) => t.player === num);
    const [topPlay] = countBy(tags, (t) => t.play);
    const threes = tags.filter((t) => t.result === RESULT.make3 || t.result === RESULT.miss3).length;
    const n = tags.length;
    return {
      id: `p:${num}`,
      title: jerseyName(roster, num),
      headline: n === 0 ? 'Nothing tagged yet' : topPlay ? `Gets it on ${topPlay[0]} (${topPlay[1]} of ${n})` : `${plural(n, 'possession')} finished`,
      detail: n === 0 ? '' : `Finished ${plural(n, 'possession')}, ${fmtPpp(ppp(tags))} points per possession${threes ? `; ${threes} of them threes` : ''}.`,
      possessions: n,
      confidence: confidenceFor(n),
      tagIds: tags.map((t) => t.id),
      group: 'player' as const,
    };
  });
}

// ---------- public ----------

export function buildTendencies(tags: readonly Tag[], roster: readonly RosterPlayer[], topPlayers: readonly string[] = []): TendencyCard[] {
  return [
    ...OFFENSE.map((spec) => offenseCard(spec, tags, roster)),
    ...defenseCards(tags, roster),
    ...playerCards(tags, roster, topPlayers),
  ];
}

/** The top keys for the game plan, strongest evidence and biggest impact first. Thin evidence is never used. */
export function gamePlanKeys(
  tags: readonly Tag[],
  roster: readonly RosterPlayer[],
  checklist: readonly ChecklistItem[],
  entries: Record<string, ChecklistEntry>,
  limit = 5,
): GameKey[] {
  const keys: GameKey[] = [];
  const enough = (n: number): boolean => confidenceFor(n) !== 'thin';
  const o = tags.filter((t) => t.side === 'O');
  const d = tags.filter((t) => t.side === 'D');

  // Their go-to player: the one who scores the most of their points on film.
  const totalPts = o.reduce((sum, t) => sum + t.pts, 0);
  const scorers = countBy(o, (t) => t.player)
    .map(([num]) => ({ num, tags: o.filter((t) => t.player === num) }))
    .map((p) => ({ ...p, pts: p.tags.reduce((sum, t) => sum + t.pts, 0) }))
    .sort((a, b) => b.pts - a.pts || b.tags.length - a.tags.length);
  const star = scorers[0];
  if (star && enough(o.length) && totalPts > 0 && star.pts / totalPts >= 0.25) {
    keys.push({
      id: 'key:star', score: 90 + (star.pts / totalPts) * 50,
      text: `Stop ${jerseyName(roster, star.num)}`,
      why: `He scores ${Math.round((star.pts / totalPts) * 100)}% of their points on film (${star.pts} on ${plural(star.tags.length, 'possession')}).`,
      tagIds: star.tags.map((t) => t.id),
    });
  }

  // Man vs zone.
  const vsMan = o.filter((t) => t.situation === SITUATION.halfCourt && t.defense === 'Man');
  const vsZone = o.filter((t) => t.situation === SITUATION.halfCourt && isZone(t.defense));
  if (vsMan.length >= 4 && vsZone.length >= 4 && enough(vsMan.length + vsZone.length)) {
    const man = ppp(vsMan);
    const zone = ppp(vsZone);
    if (Math.abs(man - zone) >= 0.25) {
      const better = man < zone ? 'man' : 'zone';
      keys.push({
        id: 'key:man-zone', score: 80,
        text: `Play ${better}`,
        why: `They score ${fmtPpp(Math.min(man, zone))} points per possession vs ${better} and ${fmtPpp(Math.max(man, zone))} vs ${better === 'man' ? 'zone' : 'man'}.`,
        tagIds: (better === 'man' ? vsMan : vsZone).map((t) => t.id),
      });
    }
  }

  // Transition.
  const fast = o.filter((t) => t.situation === SITUATION.transition);
  if (enough(fast.length) && ppp(fast) >= 1.1) {
    keys.push({
      id: 'key:transition', score: 70,
      text: 'Get back in transition',
      why: `They score ${fmtPpp(ppp(fast))} points per possession on the break (${plural(fast.length, 'possession')}).`,
      tagIds: fast.map((t) => t.id),
    });
  }

  // Turnovers.
  const tos = o.filter((t) => t.result === RESULT.to);
  if (enough(o.length) && tos.length / o.length >= 0.2) {
    const [worst] = countBy(tos, (t) => t.defense);
    keys.push({
      id: 'key:pressure', score: 65,
      text: 'Pressure the ball',
      why: `They turn it over on ${Math.round((tos.length / o.length) * 100)}% of possessions${worst ? `, most against ${worst[0].toLowerCase()}` : ''}.`,
      tagIds: tos.map((t) => t.id),
    });
  }

  // Out of bounds.
  for (const [sit, label] of [[SITUATION.blob, 'baseline'], [SITUATION.slob, 'sideline']] as const) {
    const oob = o.filter((t) => t.situation === sit);
    const [play] = countBy(oob, (t) => t.play);
    if (play && enough(oob.length) && play[1] / oob.length >= 0.4) {
      const [finisher] = countBy(oob.filter((t) => t.play === play[0]), (t) => t.player);
      keys.push({
        id: `key:${label}`, score: 50 + oob.length,
        text: `Know their ${label} out-of-bounds play: ${play[0]}`,
        why: `${play[1]} of ${oob.length}${finisher ? `, looking for ${jerseyName(roster, finisher[0])}` : ''}.`,
        tagIds: oob.filter((t) => t.play === play[0]).map((t) => t.id),
      });
    }
  }

  // Their press.
  const press = d.filter((t) => t.situation === SITUATION.fullCourt);
  if (enough(press.length)) {
    const [kind] = countBy(press, (t) => t.defense);
    keys.push({
      id: 'key:press', score: 60,
      text: `Be ready for their ${kind ? kind[0].toLowerCase() : 'press'}`,
      why: `${plural(press.length, 'press possession')}, ${plural(press.filter((t) => t.result === RESULT.to).length, 'turnover')} forced.`,
      tagIds: press.map((t) => t.id),
    });
  }

  // Who to attack.
  const beaten = countBy(d.filter((t) => t.defender && t.pts > 0), (t) => t.defender);
  const attackTags = beaten[0] ? d.filter((t) => t.defender === beaten[0]![0]) : [];
  if (beaten[0] && enough(attackTags.length)) {
    const theirs = attackTags;
    keys.push({
      id: 'key:attack', score: 55,
      text: `Attack ${jerseyName(roster, beaten[0][0])}`,
      why: `He gave up ${theirs.reduce((s, t) => s + t.pts, 0)} points on ${plural(theirs.length, 'possession')}.`,
      tagIds: theirs.map((t) => t.id),
    });
  }

  // Confirmed checklist items.
  for (const item of checklist) {
    if (entries[item.id]?.verdict !== 'confirmed' || item.kind === 'always') continue;
    const note = entries[item.id]?.note.trim();
    keys.push({
      id: `key:${item.id}`, score: 40 + item.priority / 10,
      text: item.title,
      why: note || item.why,
      tagIds: matchingTags(item, tags).map((t) => t.id),
    });
  }

  return keys.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Always-check items the coach hasn't settled and that have little or no evidence. */
export function stillToCheck(tags: readonly Tag[], entries: Record<string, ChecklistEntry>): { item: ChecklistItem; seen: number }[] {
  return ALWAYS_ITEMS
    .filter((item) => !entries[item.id]?.verdict || entries[item.id]?.verdict === 'not-sure')
    .map((item) => ({ item, seen: matchingTags(item, tags).length }))
    .filter(({ item, seen }) => !item.match || confidenceFor(seen) === 'thin');
}
