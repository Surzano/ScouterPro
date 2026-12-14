import { describe, expect, it } from 'vitest';
import { ALWAYS_ITEMS, buildChecklist, isHighlighted, liveCount, orderItems } from '../src/analysis/checklist';
import { sampleStats, tag, times } from './helpers/fixtures';

describe('stats → checklist items', () => {
  const items = buildChecklist(sampleStats(), 'season');
  const ids = items.map((i) => i.id);

  it('flags the top scorer, shooters, foul drawers, ball-handlers and bigs from the sample', () => {
    expect(ids).toContain('scorer:#3');
    expect(ids).toContain('threes:#3');
    expect(ids).toContain('threes:#5');
    expect(ids).toContain('fouled:#23');
    expect(ids).toContain('turnovers:#11');
    expect(ids).toContain('passer:#11');
    expect(ids).toContain('oreb:#23');
    expect(ids).toContain('fouls:#23');
    expect(ids).toContain('blocks:#23');
    expect(ids).toContain('oreb:#32');
  });

  it('ignores players with few minutes', () => {
    // #2 Nate Ford: 25 minutes over 6 games.
    expect(ids.some((id) => id.endsWith(':#2'))).toBe(false);
  });

  it('adds team items and puts always-check items last', () => {
    expect(ids).toContain('team:threes');
    expect(ids).not.toContain('team:turnovers');
    expect(ids).not.toContain('team:steals');
    expect(ids.slice(-ALWAYS_ITEMS.length)).toEqual(ALWAYS_ITEMS.map((i) => i.id));
  });

  it('explains the stat in plain words', () => {
    expect(items.find((i) => i.id === 'threes:#3')?.why).toBe('#3 Brooks takes 7.7 threes a game, makes 39%.');
  });

  it('without stats, only always-check items', () => {
    expect(buildChecklist(null, 'season').map((i) => i.id)).toEqual(ALWAYS_ITEMS.map((i) => i.id));
  });
});

describe('live counts', () => {
  const items = buildChecklist(sampleStats(), 'season');
  const threes = items.find((i) => i.id === 'threes:#3')!;

  it('counts matching possessions and breaks them down by play', () => {
    const tags = [
      ...times(2, { player: '3', result: 'Make 3', play: 'Horns' }),
      tag({ player: '3', result: 'Miss 3', play: 'Box', situation: 'BLOB' }),
      tag({ player: '3', result: 'Make 2', play: 'Horns' }),
      tag({ player: '11', result: 'Make 3', play: 'Horns' }),
    ];
    const live = liveCount(threes, tags, [{ num: '3', name: 'Jaylen Brooks', pos: '' }]);
    expect(live).toEqual({ count: 3, text: 'Seen so far: 3 three-point attempts (Horns 2, Box 1)', suggest: true });
  });

  it('says none yet, and manual items have no count', () => {
    expect(liveCount(threes, [])?.text).toBe('Seen so far: none tagged yet');
    expect(liveCount(items.find((i) => i.id === 'oreb:#23')!, [])).toBeNull();
  });
});

describe('highlighting and order', () => {
  it('highlights out-of-bounds items while tagging a BLOB on offense', () => {
    const oob = ALWAYS_ITEMS.find((i) => i.id === 'always:oob')!;
    expect(isHighlighted(oob, 'O', 'BLOB')).toBe(true);
    expect(isHighlighted(oob, 'D', 'BLOB')).toBe(false);
    expect(isHighlighted(oob, 'O', 'Half Court')).toBe(false);
  });

  it('confirmed and "not really" items move down', () => {
    const items = buildChecklist(sampleStats(), 'season');
    const first = items[0]!.id;
    const ordered = orderItems(items, { [first]: { verdict: 'not-really', note: '' } });
    expect(ordered[0]!.id).not.toBe(first);
    expect(ordered.at(-1)!.id).toBe(first);
  });
});

describe('trends (game-by-game)', () => {
  const items = buildChecklist(sampleStats('riverside-games.csv'), 'last');
  const ids = items.map((i) => i.id);

  it('spots a minutes drop, a big night and a starter who sat', () => {
    expect(ids).toContain('trend:min:#11');
    expect(ids).toContain('trend:pts:#3');
    expect(ids).toContain('trend:dnp:#32');
    expect(items.find((i) => i.id === 'trend:min:#11')?.why).toBe('#11 Hill played 10 minutes in Central 12/05 (average 23).');
  });
});
