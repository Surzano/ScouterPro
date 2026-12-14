import { describe, expect, it } from 'vitest';
import { buildChecklist } from '../src/analysis/checklist';
import { buildReport } from '../src/analysis/report';
import { confidenceFor } from '../src/analysis/rules.config';
import { buildTendencies, gamePlanKeys, stillToCheck } from '../src/analysis/tendencies';
import { createSession } from '../src/model/session';
import type { RosterPlayer } from '../src/model/types';
import { sampleStats, tag, times } from './helpers/fixtures';

const roster: RosterPlayer[] = [{ num: '3', name: 'Jaylen Brooks', pos: 'SG' }, { num: '5', name: 'Tyler Ruiz', pos: 'G' }, { num: '12', name: 'Sam Lee', pos: 'F' }];

describe('confidence', () => {
  it('Strong 15+, Some 6–14, Thin under 6', () => {
    expect([confidenceFor(0), confidenceFor(5), confidenceFor(6), confidenceFor(14), confidenceFor(15)]).toEqual(['thin', 'thin', 'some', 'some', 'strong']);
  });
});

describe('tendency cards', () => {
  const tags = [
    ...times(4, { situation: 'BLOB', defense: '', play: 'Box', inbounder: '5', player: '3', result: 'Make 3', pts: 3 }),
    tag({ situation: 'BLOB', defense: '', play: 'Box', inbounder: '5', player: '3', result: 'Miss 3' }),
    tag({ situation: 'BLOB', defense: '', play: 'Stack', inbounder: '5', player: '11', result: 'Make 2', pts: 2 }),
  ];
  const cards = buildTendencies(tags, roster);
  const blob = cards.find((c) => c.id === 'o:blob')!;

  it('writes a one-sentence headline from the top play and finisher', () => {
    expect(blob.headline).toBe('Box to #3 Brooks for a three');
    expect(blob.possessions).toBe(6);
    expect(blob.confidence).toBe('some');
  });

  it('puts the numbers in plain words', () => {
    expect(blob.detail).toBe('6 possessions, 2.33 points per possession. #5 Ruiz inbounds 6 of 6.');
  });

  it('empty situations say so', () => {
    expect(cards.find((c) => c.id === 'o:transition')).toMatchObject({ possessions: 0, headline: 'Nothing tagged yet', confidence: 'thin' });
  });

  it('defense cards: mix, points allowed by defense, who to attack', () => {
    const d = [
      ...times(5, { side: 'D', situation: 'Half Court', defense: 'Man', coverage: 'Hedge', result: 'Miss' }),
      ...times(3, { side: 'D', situation: 'Half Court', defense: '2-3 Zone', result: 'Make 3', pts: 3, defender: '12' }),
    ];
    const c = buildTendencies(d, roster);
    expect(c.find((x) => x.id === 'd:half-court')).toMatchObject({ headline: 'Mostly man (5 of 8)' });
    expect(c.find((x) => x.id === 'd:half-court')?.detail).toContain('Points allowed per possession: 0 vs man, 3 vs 2-3 zone.');
    expect(c.find((x) => x.id === 'd:half-court')?.detail).toContain('Ball screens: hedge 5.');
    expect(c.find((x) => x.id === 'd:attack')?.headline).toBe('Attack #12 Lee');
  });
});

describe('game plan', () => {
  it('ranks keys and never uses thin evidence', () => {
    const tags = [
      ...times(8, { player: '3', result: 'Make 2', pts: 2, defense: 'Man' }),
      ...times(4, { player: '11', result: 'Miss 2', defense: 'Man' }),
      ...times(5, { player: '11', result: 'Miss 2', defense: '2-3 Zone' }),
      ...times(2, { situation: 'Transition', result: 'Make 2', pts: 2, player: '5' }),
    ];
    const keys = gamePlanKeys(tags, roster, [], {});
    expect(keys[0]).toMatchObject({ text: 'Stop #3 Brooks' });
    expect(keys.map((k) => k.text)).toContain('Play zone');
    // Only 2 transition possessions: thin, so no transition key.
    expect(keys.map((k) => k.text)).not.toContain('Get back in transition');
  });

  it('confirmed checklist items become keys with the coach\'s note', () => {
    const checklist = buildChecklist(sampleStats(), 'season');
    const keys = gamePlanKeys([], roster, checklist, { 'threes:#3': { verdict: 'confirmed', note: 'Corner 3 off stagger' } });
    expect(keys[0]).toMatchObject({ text: '#3 Brooks: three-point shooter', why: 'Corner 3 off stagger' });
  });

  it('still-to-check lists always-check items without verdicts or evidence', () => {
    const open = stillToCheck([], {}).map((o) => o.item.id);
    expect(open).toContain('always:timeouts');
    const settled = stillToCheck([], { 'always:timeouts': { verdict: 'confirmed', note: '' } }).map((o) => o.item.id);
    expect(settled).not.toContain('always:timeouts');
  });
});

describe('scouting report', () => {
  it('fills three pages from stats, tags and confirmed items', () => {
    const session = {
      ...createSession({ opponent: 'Riverside Hawks', gameDate: '2026-12-05' }),
      stats: sampleStats(),
      roster,
      tags: [...times(6, { situation: 'BLOB', defense: '', play: 'Box', inbounder: '5', player: '3', result: 'Make 3', pts: 3 })],
      checklist: { 'threes:#3': { verdict: 'confirmed' as const, note: 'Corner 3 off stagger' } },
    };
    const report = buildReport(session);
    expect(report.title).toBe('Scouting report: Riverside Hawks');
    expect(report.pages.map((p) => p.title)).toEqual(['Overview', 'Their offense', 'Their defense']);
    const text = JSON.stringify(report);
    expect(text).toContain('Corner 3 off stagger');
    expect(text).toContain('Baseline out of bounds: Box to #3 Brooks for a three');
    const starters = report.pages[0]!.sections.find((s) => s.id === 'starters')!;
    expect(starters.lines).toHaveLength(5);
    expect(starters.lines[0]).toMatch(/^#11 /);
  });

  it('works with no stats and no tags', () => {
    const report = buildReport(createSession());
    expect(report.pages[0]!.sections[0]!.lines[0]).toMatch(/Tag more possessions/);
  });
});

describe('thin evidence', () => {
  it('a 4-possession out-of-bounds play and a 3-possession defender never become keys', () => {
    const tags = [
      ...times(4, { situation: 'BLOB', defense: '', play: 'Box', player: '3', result: 'Make 3', pts: 3 }),
      ...times(3, { side: 'D', situation: 'Half Court', defense: 'Man', result: 'Make 2', pts: 2, defender: '23' }),
    ];
    const texts = gamePlanKeys(tags, roster, [], {}).map((k) => k.text);
    expect(texts.some((t) => t.startsWith('Know their baseline'))).toBe(false);
    expect(texts.some((t) => t.startsWith('Attack'))).toBe(false);
  });
});
