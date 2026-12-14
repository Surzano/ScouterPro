// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { h, setChildren } from '../src/ui/dom';

describe('h', () => {
  it('writes ARIA booleans as words and plain booleans as presence', () => {
    const on = h('button', { attrs: { 'aria-pressed': true, disabled: true, hidden: false } });
    const off = h('button', { attrs: { 'aria-pressed': false } });
    expect(on.getAttribute('aria-pressed')).toBe('true');
    expect(on.hasAttribute('disabled')).toBe(true);
    expect(on.hasAttribute('hidden')).toBe(false);
    expect(off.getAttribute('aria-pressed')).toBe('false');
  });

  it('skips null children', () => {
    const el = h('div');
    setChildren(el, 'a', null, false, h('span', {}, 'b'));
    expect(el.textContent).toBe('ab');
  });
});
