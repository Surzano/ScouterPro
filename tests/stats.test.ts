import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findHeaderRow, matchColumns } from '../src/data/columns';
import { parseXlsx } from '../src/data/parse-xlsx';
import { parseXmlTables } from '../src/data/parse-xml';
import { buildStats, cleanJersey, parseDate, parseMadeAttempted, parseNumber, rosterFromStats, statsView } from '../src/data/stats';
import { parseDelimited } from '../src/data/csv';
import { buildZip } from './helpers/zip-builder';

const sample = (name: string): string => readFileSync(new URL(`../sample/stats/${name}`, import.meta.url), 'utf8');

describe('cells', () => {
  it('parses numbers, minutes and combined columns', () => {
    expect([parseNumber('12'), parseNumber(' 7.5 '), parseNumber('23:30'), parseNumber('-'), parseNumber('DNP')]).toEqual([12, 7.5, 23.5, null, null]);
    expect([parseMadeAttempted('5-11'), parseMadeAttempted('3/7'), parseMadeAttempted('2 of 4'), parseMadeAttempted('5')]).toEqual([[5, 11], [3, 7], [2, 4], null]);
    expect([cleanJersey('#3'), cleanJersey('03'), cleanJersey('00'), cleanJersey('3.0'), cleanJersey('No. 12')]).toEqual(['3', '3', '00', '3', '12']);
    expect([parseDate('12/5/2026'), parseDate('2026-12-05'), parseDate('46361'), parseDate('vs Central')]).toEqual(['2026-12-05', '2026-12-05', '2026-12-05', '']);
  });

  it('matches column aliases and finds the header under a title row', () => {
    const rows = parseDelimited(sample('riverside-season.csv'));
    expect(findHeaderRow(rows)).toBe(1);
    const map = matchColumns(rows[1]!);
    expect(map).toMatchObject({ num: 0, name: 1, pos: 2, gp: 3, min: 4, pts: 5, fg: 6, tp: 7, ft: 8, oreb: 9, reb: 10, ast: 11, stl: 12, blk: 13, to: 14, pf: 15 });
  });
});

describe('season totals', () => {
  const { stats, notes } = buildStats([{ source: 'riverside-season.csv', rows: parseDelimited(sample('riverside-season.csv')) }]);

  it('reads players, splits "5-11" columns and skips the totals row', () => {
    expect(stats.byGame).toBe(false);
    expect(stats.mode).toBe('totals');
    expect(stats.lines).toHaveLength(8);
    expect(stats.lines[0]).toMatchObject({ num: '3', name: 'Jaylen Brooks', fgm: 58, fga: 131, tpm: 30, tpa: 77, ftm: 22, fta: 27 });
    expect(notes.join(' ')).toMatch(/Skipped 1 team or totals row/);
  });

  it('turns totals into per-game numbers', () => {
    const v = statsView(stats, 'season');
    const brooks = v.players.find((p) => p.num === '3')!;
    expect(brooks).toMatchObject({ pts: 16.8, tpa: 7.7, min: 29, to: 2.1 });
    expect(v.team.pts).toBe(57);
    expect(v.team.to).toBe(10.1);
  });

  it('builds the roster in jersey order', () => {
    expect(rosterFromStats(stats).map((p) => p.num)).toEqual(['2', '3', '5', '11', '14', '21', '23', '32']);
  });

  it('respects a "per-game averages" override', () => {
    const avg = buildStats([{ source: 'x', rows: [['#', 'Player', 'PTS'], ['3', 'A', '12']] }], { mode: 'averages' });
    expect(avg.stats.mode).toBe('averages');
    expect(statsView(avg.stats, 'season').players[0]?.pts).toBe(12);
  });

  it('guesses averages from decimals', () => {
    const avg = buildStats([{ source: 'x', rows: [['#', 'Player', 'PPG', 'REB'], ['3', 'A', '12.4', '3.1']] }]);
    expect(avg.stats.mode).toBe('averages');
  });
});

describe('game-by-game', () => {
  const { stats } = buildStats([{ source: 'riverside-games.csv', rows: parseDelimited(sample('riverside-games.csv')) }]);

  it('detects games in date order and slices views', () => {
    expect(stats.byGame).toBe(true);
    const last = statsView(stats, 'last');
    expect(last.games).toEqual(['Central 12/05']);
    expect(last.players.find((p) => p.num === '3')?.pts).toBe(34);
    const three = statsView(stats, 'last3');
    expect(three.games).toHaveLength(3);
    expect(three.players.find((p) => p.num === '3')?.pts).toBe(23.7);
    expect(three.players.find((p) => p.num === '32')?.games).toBe(2);
  });

  it('treats one file per game as game-by-game', () => {
    const g1 = { source: 'vs Central.csv', rows: [['#', 'Player', 'PTS'], ['3', 'A', '10']] };
    const g2 = { source: 'vs Lincoln.csv', rows: [['#', 'Player', 'PTS'], ['3', 'A', '20']] };
    const { stats: s } = buildStats([g1, g2]);
    expect(s.byGame).toBe(true);
    expect(statsView(s, 'last').games).toEqual(['vs Lincoln']);
    expect(statsView(s, 'season').players[0]?.pts).toBe(15);
  });
});

describe('xlsx', () => {
  it('reads shared strings, inline strings and numbers from the first sheet', async () => {
    const files = [
      { name: 'xl/workbook.xml', data: '<workbook><sheets><sheet name="Season" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>' },
      { name: 'xl/sharedStrings.xml', data: '<sst><si><t>#</t></si><si><t>Player</t></si><si><t>PTS</t></si><si><r><t>Jaylen </t></r><r><t>Brooks</t></r></si><si><t>Tom &amp; Jerry</t></si></sst>' },
      {
        name: 'xl/worksheets/sheet1.xml', deflate: true,
        data: '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>'
          + '<row r="2"><c r="A2"><v>3</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>16.800000000000001</v></c></row>'
          + '<row r="4"><c r="A4"><v>11</v></c><c r="B4" t="inlineStr"><is><t>Marcus Hill</t></is></c><c r="D4"><v>1</v></c></row>'
          + '<row r="5"><c r="B5" t="s"><v>4</v></c></row></sheetData></worksheet>',
      },
    ];
    const sheets = await parseXlsx(new Blob([buildZip(files)]));
    expect(sheets).toEqual([{ name: 'Season', rows: [['#', 'Player', 'PTS'], ['3', 'Jaylen Brooks', '16.8'], ['11', 'Marcus Hill', '', '1'], ['', 'Tom & Jerry']] }]);
  });
});

describe('xml', () => {
  it('finds player rows in attribute-style XML', () => {
    const xml = `<?xml version="1.0"?><team name="Riverside"><players>
      <player num="3" name="Jaylen Brooks" pts="168" gp="10"/><player num="11" name="Marcus Hill" pts="112" gp="10"/>
    </players></team>`;
    const [table] = parseXmlTables(xml);
    expect(table?.rows).toEqual([['num', 'name', 'pts', 'gp'], ['3', 'Jaylen Brooks', '168', '10'], ['11', 'Marcus Hill', '112', '10']]);
    const { stats } = buildStats([{ source: 'x.xml', rows: table!.rows }]);
    expect(statsView(stats, 'season').players[0]).toMatchObject({ num: '3', pts: 16.8 });
  });

  it('finds player rows in element-style XML', () => {
    const xml = '<stats><row><Jersey>3</Jersey><Player>A</Player><PTS>10</PTS></row><row><Jersey>4</Jersey><Player>B</Player><PTS>8</PTS></row></stats>';
    expect(parseXmlTables(xml)[0]?.rows[1]).toEqual(['3', 'A', '10']);
  });
});
