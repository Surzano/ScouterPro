// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindShortcuts, isTypingTarget, keyName } from '../src/ui/shortcuts';

const press = (target: EventTarget, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

let unbind: (() => void) | undefined;
afterEach(() => {
  unbind?.();
  document.body.replaceChildren();
});

describe('keyName', () => {
  it('normalizes keys', () => {
    const k = (key: string, init: KeyboardEventInit = {}): string | undefined => keyName(new KeyboardEvent('keydown', { key, ...init }));
    expect(k(' ')).toBe('Space');
    expect(k('n')).toBe('N');
    expect(k('ArrowLeft')).toBe('ArrowLeft');
    expect(k('z', { metaKey: true })).toBe('Mod+Z');
    expect(k('z', { ctrlKey: true })).toBe('Mod+Z');
    expect(k('z', { metaKey: true, shiftKey: true })).toBeUndefined();
    expect(k('r', { metaKey: true })).toBeUndefined(); // ⌘R reload stays with the browser
    expect(k('n', { altKey: true })).toBeUndefined();
  });
});

describe('bindShortcuts', () => {
  it('runs the matching handler and prevents the default', () => {
    const toggle = vi.fn();
    unbind = bindShortcuts({ Space: toggle });
    const event = press(document.body, ' ');
    expect(toggle).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores keys while typing in a text box', () => {
    const next = vi.fn();
    unbind = bindShortcuts({ N: next, Space: next });
    const input = document.createElement('input');
    document.body.append(input);
    press(input, 'n');
    press(input, ' ');
    expect(next).not.toHaveBeenCalled();
  });

  it('still works when a button has focus', () => {
    const skip = vi.fn();
    unbind = bindShortcuts({ ArrowRight: skip });
    const button = document.createElement('button');
    document.body.append(button);
    press(button, 'ArrowRight');
    expect(skip).toHaveBeenCalledOnce();
  });

  it('does not repeat play/pause when Space is held down', () => {
    const toggle = vi.fn();
    unbind = bindShortcuts({ Space: toggle });
    press(document.body, ' ');
    press(document.body, ' ', { repeat: true });
    expect(toggle).toHaveBeenCalledOnce();
  });

  it('leaves unbound keys alone', () => {
    unbind = bindShortcuts({ N: vi.fn() });
    expect(press(document.body, 'Tab').defaultPrevented).toBe(false);
  });
});

describe('isTypingTarget', () => {
  it('treats text fields as typing and buttons/sliders as not', () => {
    const make = (html: string): Element => {
      document.body.innerHTML = html;
      return document.body.firstElementChild!;
    };
    expect(isTypingTarget(make('<input type="text">'))).toBe(true);
    expect(isTypingTarget(make('<input type="date">'))).toBe(true);
    expect(isTypingTarget(make('<textarea></textarea>'))).toBe(true);
    expect(isTypingTarget(make('<div contenteditable="true"></div>'))).toBe(true);
    expect(isTypingTarget(make('<button></button>'))).toBe(false);
    expect(isTypingTarget(make('<input type="checkbox">'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
