/**
 * "Tag this possession": one question at a time, big numbered buttons,
 * breadcrumb of answers, Skip, optional note. The last answer saves.
 */

import { playerLabel } from '../data/stats';
import { nextTagNumber } from '../model/session';
import {
  answeredPath, answersFromTag, nextQuestion, rewindTo, SKIPPED, tagFields,
  type Answers, type FlowContext, type Option, type Question,
} from '../model/tag-flow';
import type { Side, Tag } from '../model/types';
import type { SessionController } from '../state/session-controller';
import { newId } from '../util/id';
import { formatTime } from '../util/time';
import { h, kbd } from './dom';
import type { Player, PlayerPosition } from './player';
import { toast } from './toast';

export interface Tagger {
  el: HTMLElement;
  /** Number keys 1–9 (and 0 on the number pad). */
  pick(n: number): void;
  skip(): void;
  /** Enter: OK on the number pad / name box / Save changes. */
  confirm(): void;
  /** Escape: close the number pad / name box, or cancel editing. */
  cancel(): void;
  edit(tag: Tag): void;
  /** The tag being edited, if any (for highlighting it on the timeline). */
  editingId(): string | null;
  destroy(): void;
}

type Sub = { mode: 'numpad'; value: string } | { mode: 'text'; value: string; kind: 'play' | 'defense' };

export interface TaggerOptions {
  /** Called as the coach answers, so the checklist can highlight related items. */
  onFocus(side: Side | '', situation: string): void;
  onEditChange(): void;
}

export function createTagger(session: SessionController, player: Player, options: TaggerOptions): Tagger {
  let answers: Answers = {};
  let editing: Tag | null = null;
  let stamp: PlayerPosition | null = null;
  let resumeAfter = false;
  let sub: Sub | null = null;
  let note = '';
  let noteOpen = false;

  const el = h('section', { class: 'tagger', attrs: { 'aria-label': 'Tag this possession' } });

  const ctx = (): FlowContext => ({ plays: session.session.plays, defenses: session.session.defenses });

  function current(): Question | null {
    return nextQuestion(answers, ctx());
  }

  // ---------- options for jersey / play / defense questions ----------

  function jerseyOptions(): Option[] {
    const s = session.session;
    if (s.roster.length) return s.roster.filter((p) => p.num).map((p) => ({ label: playerLabel(s.roster, p.num), value: p.num }));
    const used = new Set<string>();
    for (const t of s.tags) for (const n of [t.player, t.inbounder, t.defender]) if (n) used.add(n);
    return [...used].sort((a, b) => Number(a) - Number(b)).map((n) => ({ label: `#${n}`, value: n }));
  }

  function optionsFor(q: Question): Option[] {
    return q.kind === 'jersey' ? jerseyOptions() : q.options;
  }

  // ---------- actions ----------

  function startPossession(): void {
    if (stamp || editing) return;
    stamp = player.position();
    if (session.session.settings.autoPause && player.isPlaying()) {
      resumeAfter = true;
      player.pause();
    }
  }

  function answer(value: string): void {
    const q = current();
    if (!q) return;
    startPossession();
    answers = { ...answers, [q.id]: value };
    sub = null;
    const typed = value.trim();
    if (q.kind === 'play' && value !== SKIPPED && !session.session.plays.includes(typed)) {
      session.update((s) => ({ plays: [...s.plays, typed] }));
    }
    if (q.kind === 'defense' && value !== SKIPPED && !q.options.some((o) => o.value === typed) && !session.session.defenses.includes(typed)) {
      session.update((s) => ({ defenses: [...s.defenses, typed] }));
    }
    if (!current() && !editing) finish();
    else render();
  }

  function finish(): void {
    const fields = tagFields(answers);
    if (editing) {
      const id = editing.id;
      const num = editing.num;
      session.update((s) => ({ tags: s.tags.map((t) => (t.id === id ? { ...t, ...fields, note: note.trim() } : t)) }), `changes to #${num}`);
      toast(`Updated ✓ #${num}`);
    } else {
      const s = session.session;
      const num = nextTagNumber(s.tags);
      const at = stamp ?? player.position();
      const tag: Tag = { id: newId(), num, film: at.clip?.path ?? '', t: Math.round(at.time * 10) / 10, ...fields, shotZone: '', note: note.trim() };
      session.update((st) => ({ tags: [...st.tags, tag] }), `tag #${num}`);
      toast(`Saved ✓ #${num}`);
    }
    reset();
  }

  function reset(): void {
    const resume = resumeAfter;
    answers = {};
    editing = null;
    stamp = null;
    resumeAfter = false;
    sub = null;
    note = '';
    noteOpen = false;
    render();
    options.onEditChange();
    if (resume) player.play();
  }

  async function deleteEditing(): Promise<void> {
    if (!editing) return;
    const { id, num } = editing;
    session.update((s) => ({ tags: s.tags.filter((t) => t.id !== id) }), `deleting #${num}`);
    toast(`Deleted #${num}. Press Undo to bring it back.`, 'info', 3000);
    reset();
  }

  // ---------- rendering ----------

  function header(): HTMLElement {
    const s = session.session;
    let status = '';
    if (editing) status = `Editing #${editing.num} · ${formatTime(editing.t)}`;
    else if (stamp) status = `Possession #${nextTagNumber(s.tags)} · ${formatTime(stamp.time)}`;
    return h(
      'div',
      { class: 'panel-head' },
      h('h2', { class: 'panel-title' }, editing ? 'Edit possession' : 'Tag this possession'),
      status ? h('span', { class: editing ? 'tag-status is-editing' : 'tag-status' }, status) : null,
    );
  }

  function breadcrumb(): HTMLElement | null {
    const path = answeredPath(answers, ctx());
    if (!path.length) return null;
    return h(
      'nav',
      { class: 'crumbs', attrs: { 'aria-label': 'Answers so far. Tap one to change it.' } },
      ...path.flatMap((step, i) => [
        i > 0 ? h('span', { class: 'crumb-sep', attrs: { 'aria-hidden': 'true' } }, '›') : null,
        h('button', {
          class: 'crumb', text: step.label,
          attrs: { type: 'button', title: 'Change this answer' },
          on: { click: () => { answers = rewindTo(answers, step.id, ctx()); sub = null; render(); } },
        }),
      ]),
    );
  }

  function optionButtons(q: Question): HTMLElement {
    const opts = optionsFor(q);
    const buttons = opts.map((o, i) =>
      h('button', {
        class: `btn btn-option${o.isDefault ? ' is-default' : ''}`,
        attrs: { type: 'button', 'data-value': o.value },
        on: { click: () => answer(o.value) },
      }, i < 9 ? kbd(String(i + 1)) : null, h('span', {}, o.label)),
    );
    if (q.kind === 'jersey') {
      buttons.push(h('button', { class: 'btn btn-option btn-more', text: opts.length ? 'Other number…' : 'Type a number…', attrs: { type: 'button' }, on: { click: () => { sub = { mode: 'numpad', value: '' }; render(); } } }));
    }
    if (q.kind === 'play') {
      buttons.push(h('button', { class: 'btn btn-option btn-more', text: '+ New play name…', attrs: { type: 'button' }, on: { click: () => { sub = { mode: 'text', value: '', kind: 'play' }; render(); } } }));
    }
    if (q.kind === 'defense') {
      buttons.push(h('button', { class: 'btn btn-option btn-more', text: 'Other…', attrs: { type: 'button' }, on: { click: () => { sub = { mode: 'text', value: '', kind: 'defense' }; render(); } } }));
    }
    const many = buttons.length > 6;
    return h('div', { class: many ? 'options options-3' : 'options' }, ...buttons);
  }

  function numpad(state: { value: string }): HTMLElement {
    const display = h('div', { class: 'numpad-display', attrs: { 'aria-live': 'polite' } }, `#${state.value || '__'}`);
    const press = (d: string): void => {
      if (state.value.length >= 2) return;
      state.value += d;
      display.textContent = `#${state.value}`;
      okBtn.disabled = false;
    };
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) =>
      h('button', { class: 'btn numpad-key', text: d, attrs: { type: 'button' }, on: { click: () => press(d) } }));
    const back = h('button', {
      class: 'btn numpad-key', text: 'Delete', attrs: { type: 'button' },
      on: { click: () => { state.value = state.value.slice(0, -1); display.textContent = `#${state.value || '__'}`; okBtn.disabled = !state.value; } },
    });
    const okBtn = h('button', { class: 'btn btn-primary numpad-ok', text: 'OK', attrs: { type: 'button', disabled: !state.value }, on: { click: () => state.value && answer(state.value) } });
    const cancel = h('button', { class: 'btn', text: 'Back', attrs: { type: 'button' }, on: { click: () => { sub = null; render(); } } });
    return h('div', { class: 'numpad' }, display, h('div', { class: 'numpad-keys' }, ...keys, back), h('div', { class: 'row-actions' }, cancel, okBtn));
  }

  function textEntry(state: { value: string; kind: 'play' | 'defense' }): HTMLElement {
    const input = h('input', {
      class: 'field-input',
      attrs: { type: 'text', placeholder: state.kind === 'play' ? 'e.g. Horns, Box, Floppy' : 'e.g. Box-and-1, 3-2 Zone', 'aria-label': state.kind === 'play' ? 'Play name' : 'Defense name', autocomplete: 'off', maxlength: 40 },
      on: {
        input: () => { state.value = input.value; add.disabled = !input.value.trim(); },
        keydown: (e) => {
          if (e.key === 'Enter' && input.value.trim()) answer(input.value.trim());
          if (e.key === 'Escape') { e.stopPropagation(); sub = null; render(); }
        },
      },
    });
    input.value = state.value;
    const add = h('button', { class: 'btn btn-primary', text: 'Add', attrs: { type: 'button', disabled: !state.value.trim() }, on: { click: () => input.value.trim() && answer(input.value.trim()) } });
    const cancel = h('button', { class: 'btn', text: 'Back', attrs: { type: 'button' }, on: { click: () => { sub = null; render(); } } });
    queueMicrotask(() => input.focus());
    return h('div', { class: 'text-entry' }, input, h('div', { class: 'row-actions' }, cancel, add));
  }

  function noteArea(): HTMLElement | null {
    if (!noteOpen) return null;
    const area = h('textarea', {
      class: 'field-input note-input',
      attrs: { rows: 2, placeholder: 'Anything worth remembering about this possession', 'aria-label': 'Note' },
      on: { input: () => { note = area.value; } },
    });
    area.value = note;
    queueMicrotask(() => area.focus());
    return area;
  }

  function footer(q: Question | null): HTMLElement {
    const noteBtn = h('button', {
      class: `btn btn-small${note.trim() ? ' has-note' : ''}`,
      text: noteOpen ? 'Hide note' : note.trim() ? 'Note ✓' : 'Add note',
      attrs: { type: 'button', 'aria-expanded': noteOpen },
      on: { click: () => { noteOpen = !noteOpen; render(); } },
    });
    const skipBtn = q?.skippable && !sub
      ? h('button', { class: 'btn btn-small', attrs: { type: 'button' }, on: { click: () => skip() } }, h('span', {}, 'Skip'), kbd('S'))
      : null;
    const cancelBtn = (editing || stamp) ? h('button', { class: 'btn btn-small', text: editing ? 'Cancel edit' : 'Start over', attrs: { type: 'button' }, on: { click: () => cancelAll() } }) : null;
    const deleteBtn = editing ? h('button', { class: 'btn btn-small btn-danger', text: 'Delete', attrs: { type: 'button' }, on: { click: () => void deleteEditing() } }) : null;
    return h('div', { class: 'tagger-foot' }, skipBtn, noteBtn, cancelBtn, deleteBtn);
  }

  function render(): void {
    const q = current();
    const body: (HTMLElement | null)[] = [header(), breadcrumb()];
    if (q) {
      body.push(h('h3', { class: 'question' }, q.prompt));
      if (sub?.mode === 'numpad') body.push(numpad(sub));
      else if (sub?.mode === 'text') body.push(textEntry(sub));
      else body.push(optionButtons(q));
    } else if (editing) {
      body.push(
        h('p', { class: 'question-hint' }, 'Tap an answer above to change it, or save.'),
        h('button', { class: 'btn btn-primary btn-wide', attrs: { type: 'button' }, on: { click: () => finish() } }, h('span', {}, 'Save changes'), kbd('↵')),
      );
    }
    body.push(noteArea(), footer(q));
    el.replaceChildren(...body.filter((b): b is HTMLElement => b !== null));
    options.onFocus((answers.side as Side | undefined) ?? '', answers.situation && answers.situation !== SKIPPED ? answers.situation : '');
  }

  function skip(): void {
    const q = current();
    if (q?.skippable && !sub) answer(SKIPPED);
  }

  function cancelAll(): void {
    reset();
  }

  render();

  return {
    el,
    pick(n) {
      if (sub?.mode === 'numpad') {
        if (sub.value.length < 2) { sub.value += String(n); render(); }
        return;
      }
      if (sub || n < 1) return;
      const q = current();
      if (!q) return;
      const opt = optionsFor(q)[n - 1];
      if (opt) answer(opt.value);
    },
    skip,
    confirm() {
      if (sub?.mode === 'numpad' && sub.value) answer(sub.value);
      else if (!sub && editing && !current()) finish();
    },
    cancel() {
      if (sub) { sub = null; render(); }
      else if (editing || stamp) cancelAll();
    },
    edit(tag) {
      editing = tag;
      answers = answersFromTag(tag, ctx());
      note = tag.note;
      noteOpen = !!tag.note;
      stamp = null;
      resumeAfter = false;
      sub = null;
      render();
      options.onEditChange();
    },
    editingId: () => editing?.id ?? null,
    destroy() {},
  };
}
