import { describe, expect, it } from 'vitest';
import { parseDelimited, toCsv } from '../src/data/csv';
import { parsePlayLog, playLogCsv, PLAYLOG_COLUMNS } from '../src/data/playlog';
import type { Tag } from '../src/model/types';

const tag = (over: Partial<Tag>): Tag => ({
  id: 'id', num: 1, film: 'clip_1.mp4', t: 12.34, side: 'O', situation: 'BLOB', defense: '', play: 'Box', inbounder: '5',
  player: '3', result: 'Make 3', pts: 3, shotZone: '', coverage: '', defender: '', note: '', ...over,
});

describe('csv', () => {
  it('parses quotes, commas and newlines inside quotes', () => {
    expect(parseDelimited('a,"b, c","say ""hi"""\r\n1,"two\nlines",3\n')).toEqual([['a', 'b, c', 'say "hi"'], ['1', 'two\nlines', '3']]);
  });
  it('detects tabs and semicolons', () => {
    expect(parseDelimited('a\tb\tc\n1\t2\t3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    expect(parseDelimited('a;b;c\n1;2;3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('round-trips through toCsv', () => {
    const rows = [['x', 'a "quote"', 'comma, here'], ['1', '', 'line\nbreak']];
    expect(parseDelimited(toCsv(rows))).toEqual(rows.map((r) => r.map(String)).map((r) => r.map((c) => c)).map((r) => r));
  });
});

describe('play log', () => {
  it('writes the Builder columns in order', () => {
    const csv = playLogCsv([tag({})], 'Riverside 12/5');
    const [header, row] = parseDelimited(csv);
    expect(header).toEqual([...PLAYLOG_COLUMNS]);
    expect(row).toEqual(['1', 'clip_1.mp4', '12.3', 'Riverside 12/5', 'O', 'BLOB', '', 'Box', '5', '3', 'Make 3', '3', '', '', '', '']);
  });

  it('reads a play log back', () => {
    const tags = [tag({}), tag({ num: 2, side: 'D', situation: 'Half Court', defense: 'Man', play: '', inbounder: '', player: '', result: 'Make 2', pts: 2, coverage: 'Hedge', defender: '12', note: 'Beat, baseline' })];
    const back = parsePlayLog(playLogCsv(tags, 'G'));
    expect(back.map(({ id: _id, t: _t, ...rest }) => rest)).toEqual(tags.map(({ id: _id, t: _t, ...rest }) => rest));
  });
});
