import { h, type Child } from './dom';

export function topBar(...right: Child[]): HTMLElement {
  return h(
    'header',
    { class: 'top-bar' },
    h('div', { class: 'brand' }, h('span', { class: 'brand-mark', attrs: { 'aria-hidden': 'true' } }), 'Film Room'),
    h('div', { class: 'top-bar-right' }, ...right),
  );
}
