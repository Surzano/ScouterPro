import { h, icon, ICONS } from './dom';

let host: HTMLElement | undefined;

/** Brief message at the bottom of the screen, e.g. "Saved ✓ #23". */
export function toast(text: string, kind: 'ok' | 'info' | 'warn' = 'ok', ms = 1800): void {
  host ??= document.body.appendChild(h('div', { class: 'toast-host', attrs: { 'aria-live': 'polite', role: 'status' } }));
  const el = h('div', { class: `toast toast-${kind}` }, kind === 'ok' ? icon(ICONS.check) : null, h('span', {}, text));
  // One at a time: a new message replaces the last.
  host.replaceChildren(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 250);
  }, ms);
}
