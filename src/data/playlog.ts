/**
 * Tag ⇄ play-log CSV row. The columns are the Scouting Report Builder's play
 * log plus film/time, so the CSV loads straight into the Builder.
 */

import { pointsFor } from '../model/tag-flow';
import type { Side, Tag } from '../model/types';
import { newId } from '../util/id';
import { parseDelimited, toCsv } from './csv';

export const PLAYLOG_COLUMNS = [
  'num', 'film', 't', 'GAME', 'O/D', 'SITUATION', 'DEFENSE', 'PLAY', 'INBOUNDER', 'PLAYER',
  'RESULT', 'PTS', 'SHOT ZONE', 'COVERAGE', 'DEFENDER', 'NOTE',
] as const;

export function tagToRow(tag: Tag, gameLabel: string): string[] {
  return [
    String(tag.num), tag.film, tag.t.toFixed(1), gameLabel, tag.side, tag.situation, tag.defense, tag.play,
    tag.inbounder, tag.player, tag.result, String(tag.pts), tag.shotZone, tag.coverage, tag.defender, tag.note,
  ];
}

export function playLogCsv(tags: readonly Tag[], gameLabel: string): string {
  return toCsv([[...PLAYLOG_COLUMNS], ...tags.map((t) => tagToRow(t, gameLabel))]);
}

/** Reads a play-log CSV back into tags (used for imports and tests). */
export function parsePlayLog(text: string): Tag[] {
  const [header, ...rows] = parseDelimited(text);
  if (!header) return [];
  const col = (name: string): number => header.findIndex((h) => h.trim().toUpperCase() === name.toUpperCase());
  const idx = Object.fromEntries(PLAYLOG_COLUMNS.map((c) => [c, col(c)])) as Record<(typeof PLAYLOG_COLUMNS)[number], number>;
  const get = (row: string[], c: (typeof PLAYLOG_COLUMNS)[number]): string => (idx[c] >= 0 ? (row[idx[c]] ?? '').trim() : '');

  return rows.map((row, i) => {
    const result = get(row, 'RESULT');
    const pts = get(row, 'PTS');
    return {
      id: newId(),
      num: Number(get(row, 'num')) || i + 1,
      film: get(row, 'film'),
      t: Number(get(row, 't')) || 0,
      side: (get(row, 'O/D').toUpperCase() === 'D' ? 'D' : 'O') as Side,
      situation: get(row, 'SITUATION'),
      defense: get(row, 'DEFENSE'),
      play: get(row, 'PLAY'),
      inbounder: get(row, 'INBOUNDER'),
      player: get(row, 'PLAYER'),
      result,
      pts: pts === '' ? pointsFor(result) : Number(pts) || 0,
      shotZone: get(row, 'SHOT ZONE'),
      coverage: get(row, 'COVERAGE'),
      defender: get(row, 'DEFENDER'),
      note: get(row, 'NOTE'),
    };
  });
}
