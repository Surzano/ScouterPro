import { describe, expect, it } from 'vitest';
import {
  answeredPath, answersFromTag, freeThrowResult, nextQuestion, pointsFor, rewindTo, SKIPPED, tagFields, type Answers, type FlowContext,
} from '../src/model/tag-flow';
import type { Tag } from '../src/model/types';

const ctx: FlowContext = { plays: ['Horns', 'Box'], defenses: [] };

function walk(...values: string[]): Answers {
  const answers: Answers = {};
  for (const v of values) {
    const q = nextQuestion(answers, ctx);
    if (!q) throw new Error(`No question left for ${v}`);
    answers[q.id] = v;
  }
  return answers;
}

const ids = (a: Answers): string[] => answeredPath(a, ctx).map((s) => s.id);

describe('offense flow', () => {
  it('half court asks defense, play, finisher, result', () => {
    const a = walk('O', 'Half Court', 'Man', 'Horns', '3', 'Make 3');
    expect(ids(a)).toEqual(['side', 'situation', 'defense', 'play', 'player', 'result']);
    expect(nextQuestion(a, ctx)).toBeNull();
    expect(tagFields(a)).toMatchObject({ side: 'O', situation: 'Half Court', defense: 'Man', play: 'Horns', player: '3', result: 'Make 3', pts: 3 });
  });

  it('out of bounds asks for the inbounder and skips defense', () => {
    const a = walk('O', 'BLOB', '5', 'Box', '3', 'Make 3');
    expect(ids(a)).toEqual(['side', 'situation', 'inbounder', 'play', 'player', 'result']);
    expect(tagFields(a).inbounder).toBe('5');
  });

  it('fouled asks free throws made and scores them', () => {
    const a = walk('O', 'Transition', SKIPPED, '11', 'Fouled', '1');
    expect(nextQuestion(a, ctx)).toBeNull();
    expect(tagFields(a)).toMatchObject({ result: 'FT 1/2', pts: 1, play: '' });
  });

  it('play options include plays named this game', () => {
    const q = nextQuestion(walk('O', 'Transition'), ctx);
    expect(q?.id).toBe('play');
    expect(q?.options.map((o) => o.label)).toEqual(['Horns', 'Box']);
  });
});

describe('defense flow', () => {
  it('half-court man asks ball screen coverage; points scored ask who got beat', () => {
    const a = walk('D', 'Half Court', 'Man', 'Hedge', 'Make 2', '12');
    expect(ids(a)).toEqual(['side', 'situation', 'defense', 'coverage', 'result', 'defender']);
    expect(tagFields(a)).toMatchObject({ side: 'D', coverage: 'Hedge', defender: '12', pts: 2 });
  });

  it('no points means no "who got beat"', () => {
    const a = walk('D', 'Full Court', '1-2-1-1 Press', 'TO');
    expect(nextQuestion(a, ctx)).toBeNull();
    expect(tagFields(a)).toMatchObject({ situation: 'Full Court', defense: '1-2-1-1 Press', result: 'TO', pts: 0 });
  });

  it('custom defenses become buttons', () => {
    const q = nextQuestion(walk('D', 'Half Court'), { plays: [], defenses: ['Box-and-1'] });
    expect(q?.options.map((o) => o.value)).toContain('Box-and-1');
  });
});

describe('editing and rewinding', () => {
  it('rewinding drops the answer and everything after it', () => {
    const a = walk('O', 'Half Court', 'Man', 'Horns', '3', 'Make 3');
    const back = rewindTo(a, 'defense', ctx);
    expect(Object.keys(back)).toEqual(['side', 'situation']);
    expect(nextQuestion(back, ctx)?.id).toBe('defense');
  });

  it('rebuilds answers from a saved tag', () => {
    const tag: Tag = {
      id: 'x', num: 4, film: 'a.mp4', t: 12, side: 'O', situation: 'SLOB', defense: '', play: 'Box', inbounder: '5',
      player: '3', result: 'FT 2/2', pts: 2, shotZone: '', coverage: '', defender: '', note: '',
    };
    const a = answersFromTag(tag, ctx);
    expect(nextQuestion(a, ctx)).toBeNull();
    expect(tagFields(a)).toMatchObject({ situation: 'SLOB', inbounder: '5', play: 'Box', player: '3', result: 'FT 2/2', pts: 2 });
  });

  it('breadcrumb labels skipped answers plainly', () => {
    const labels = answeredPath(walk('O', 'Half Court', SKIPPED), ctx).map((s) => s.label);
    expect(labels).toEqual(['They have the ball', 'Half court', 'Defense: skipped']);
  });
});

describe('results', () => {
  it('scores results', () => {
    expect([pointsFor('Make 2'), pointsFor('Make 3'), pointsFor('Miss 3'), pointsFor('TO'), pointsFor('FT 2/2'), pointsFor('FT 3/3')]).toEqual([2, 3, 0, 0, 2, 3]);
    expect([freeThrowResult(0), freeThrowResult(2), freeThrowResult(3)]).toEqual(['FT 0/2', 'FT 2/2', 'FT 3/3']);
  });
});
