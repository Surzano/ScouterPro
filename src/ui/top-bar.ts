import { BRAND } from '../brand';
import { h, type Child } from './dom';

export function topBar(...right: Child[]): HTMLElement {
  return h(
    'header',
    { class: 'top-bar' },
    h('div', { class: 'brand', attrs: { 'aria-label': BRAND.appName } },
      h('span', { class: 'brand-mark', attrs: { 'aria-hidden': 'true' } }, BRAND.monogram),
      h('span', { class: 'brand-text', attrs: { 'aria-hidden': 'true' } },
        h('span', { class: 'brand-name' }, BRAND.mascot),
        h('span', { class: 'brand-sub' }, 'Film Room'),
      ),
    ),
    h('div', { class: 'top-bar-right' }, ...right),
  );
}
