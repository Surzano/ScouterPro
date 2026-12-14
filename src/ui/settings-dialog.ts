import type { SessionController } from '../state/session-controller';
import { openDialog } from './dialog';
import { h } from './dom';

function stepper(label: string, hint: string, get: () => number, set: (n: number) => void, min: number, max: number): HTMLElement {
  const value = h('output', { class: 'stepper-value' }, `${get()} s`);
  const change = (d: number): void => {
    const n = Math.min(max, Math.max(min, get() + d));
    set(n);
    value.textContent = `${n} s`;
  };
  return h('div', { class: 'setting' },
    h('div', {}, h('strong', {}, label), h('p', { class: 'step-hint' }, hint)),
    h('div', { class: 'stepper' },
      h('button', { class: 'btn', text: '−', attrs: { type: 'button', 'aria-label': `${label}: less` }, on: { click: () => change(-1) } }),
      value,
      h('button', { class: 'btn', text: '+', attrs: { type: 'button', 'aria-label': `${label}: more` }, on: { click: () => change(1) } }),
    ),
  );
}

export function openSettingsDialog(session: SessionController): void {
  const s = (): typeof session.session.settings => session.session.settings;
  const save = (patch: Partial<typeof session.session.settings>): void =>
    session.update((st) => ({ settings: { ...st.settings, ...patch } }));

  const autoPause = h('button', {
    class: 'btn', text: s().autoPause ? 'On' : 'Off',
    attrs: { type: 'button', 'aria-pressed': s().autoPause },
    on: {
      click: () => {
        save({ autoPause: !s().autoPause });
        autoPause.textContent = s().autoPause ? 'On' : 'Off';
        autoPause.setAttribute('aria-pressed', String(s().autoPause));
      },
    },
  });

  openDialog('Settings', [
    h('div', { class: 'setting' },
      h('div', {}, h('strong', {}, 'Pause the film while tagging'), h('p', { class: 'step-hint' }, 'The film stops on your first tap and starts again when the possession is saved.')),
      autoPause,
    ),
    stepper('Cut-ups start before the tag', 'How much of the possession to show before the moment you tagged it.', () => s().cutBefore, (n) => save({ cutBefore: n }), 2, 30),
    stepper('Cut-ups keep going after the tag', 'How long to keep playing after the moment you tagged it.', () => s().cutAfter, (n) => save({ cutAfter: n }), 0, 15),
  ]);
}
