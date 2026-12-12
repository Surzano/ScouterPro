import { describe, expect, it } from 'vitest';
import { clamp, formatTime } from '../src/util/time';

describe('formatTime', () => {
  it.each([
    [0, '0:00'], [9.9, '0:09'], [151.4, '2:31'], [3725, '1:02:05'], [-4, '0:00'], [Number.NaN, '0:00'], [Infinity, '0:00'],
  ])('%s → %s', (input, expected) => {
    expect(formatTime(input)).toBe(expected);
  });
});

describe('clamp', () => {
  it('keeps values in range', () => {
    expect([clamp(-1, 0, 10), clamp(5, 0, 10), clamp(11, 0, 10)]).toEqual([0, 5, 10]);
  });
});
