import { readFileSync } from 'node:fs';
import { parseDelimited } from '../../src/data/csv';
import { buildStats } from '../../src/data/stats';
import type { StatsData, Tag } from '../../src/model/types';

export function sampleStats(name = 'riverside-season.csv'): StatsData {
  const text = readFileSync(new URL(`../../sample/stats/${name}`, import.meta.url), 'utf8');
  return buildStats([{ source: name, rows: parseDelimited(text) }]).stats;
}

let n = 0;
export function tag(over: Partial<Tag>): Tag {
  n++;
  return {
    id: `t${n}`, num: n, film: 'clip_1.mp4', t: n * 5, side: 'O', situation: 'Half Court', defense: 'Man', play: '',
    inbounder: '', player: '', result: 'Miss 2', pts: 0, shotZone: '', coverage: '', defender: '', note: '', ...over,
  };
}

export function times(count: number, over: Partial<Tag>): Tag[] {
  return Array.from({ length: count }, () => tag(over));
}
