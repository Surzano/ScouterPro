import { h, type Child } from './dom';

export interface DialogHandle {
  el: HTMLDialogElement;
  body: HTMLElement;
  close(): void;
}

/**
 * A modal window with a big title and a big Close button.
 * Closes on Escape or Close; `onClose` runs once either way.
 */
export function openDialog(title: string, content: Child[], options: { wide?: boolean; onClose?: () => void; actions?: Child[] } = {}): DialogHandle {
  const body = h('div', { class: 'dialog-body' }, ...content);
  const closeBtn = h('button', { class: 'btn', text: 'Close', attrs: { type: 'button' } });
  const el = h(
    'dialog',
    { class: options.wide ? 'dialog dialog-wide' : 'dialog', attrs: { 'aria-label': title } },
    h('header', { class: 'dialog-head' }, h('h2', { class: 'dialog-title' }, title), closeBtn),
    body,
    options.actions?.length ? h('footer', { class: 'dialog-actions' }, ...options.actions) : null,
  );
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    if (el.open) el.close();
    el.remove();
    options.onClose?.();
  };
  closeBtn.addEventListener('click', close);
  el.addEventListener('close', close);
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  document.body.append(el);
  el.showModal();
  return { el, body, close };
}

/** Plain-language yes/no question in a modal. Resolves true for the main button. */
export function confirmDialog(title: string, message: string, yes: string, no = 'Cancel'): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const yesBtn = h('button', { class: 'btn btn-primary', text: yes, attrs: { type: 'button' } });
    const noBtn = h('button', { class: 'btn', text: no, attrs: { type: 'button' } });
    const dialog = openDialog(title, [h('p', {}, message)], { actions: [noBtn, yesBtn], onClose: () => resolve(answer) });
    yesBtn.addEventListener('click', () => { answer = true; dialog.close(); });
    noBtn.addEventListener('click', () => dialog.close());
    yesBtn.focus();
  });
}
