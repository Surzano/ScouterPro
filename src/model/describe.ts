import { playerLabel } from '../data/stats';
import { RESULT } from './tag-flow';
import type { RosterPlayer, Tag } from './types';

const RESULT_WORDS: Record<string, string> = {
  [RESULT.make2]: 'Made 2',
  [RESULT.make3]: 'Made 3',
  [RESULT.miss2]: 'Missed 2',
  [RESULT.miss3]: 'Missed 3',
  [RESULT.miss]: 'Missed',
  [RESULT.to]: 'Turnover',
};

export function resultWords(tag: Tag): string {
  if (/^FT/.test(tag.result)) return `Fouled, ${tag.result.replace(/^FT\s*/, '')} FT`;
  if (tag.side === 'D') {
    if (tag.result === RESULT.make2) return 'Scored 2';
    if (tag.result === RESULT.make3) return 'Scored 3';
    if (tag.result === RESULT.to) return 'Forced turnover';
  }
  return RESULT_WORDS[tag.result] ?? tag.result;
}

/** "They have the ball · BLOB · Box · #3 Brooks · Made 3" */
export function describeTag(tag: Tag, roster: readonly RosterPlayer[]): string {
  const parts = [tag.side === 'O' ? 'They have the ball' : 'Their defense', tag.situation, tag.defense, tag.play];
  if (tag.inbounder) parts.push(`in: ${playerLabel(roster, tag.inbounder)}`);
  if (tag.player) parts.push(playerLabel(roster, tag.player));
  if (tag.coverage) parts.push(tag.coverage);
  parts.push(resultWords(tag));
  if (tag.defender) parts.push(`beat: ${playerLabel(roster, tag.defender)}`);
  return parts.filter(Boolean).join(' · ');
}
