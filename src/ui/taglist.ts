import { describeTag } from '../model/describe';
import type { Tag } from '../model/types';
import type { SessionController } from '../state/session-controller';
import { formatTime } from '../util/time';
import { h, kbd, setChildren } from './dom';
import { toast } from './toast';

export interface TagListOptions {
  onJump(tag: Tag): void;
  onEdit(tag: Tag): void;
  editingId(): string | null;
}

const RECENT = 5;

/** "Last 5 tags" with Jump / Edit, a Show all toggle and the big Undo button. */
export function createTagList(session: SessionController, options: TagListOptions): { el: HTMLElement; render(): void; destroy(): void } {
  let showAll = false;
  const el = h('section', { class: 'taglist', attrs: { 'aria-label': 'Tagged possessions' } });

  function row(tag: Tag): HTMLElement {
    const s = session.session;
    return h(
      'li',
      { class: tag.id === options.editingId() ? 'tag-row is-editing' : 'tag-row' },
      h('div', { class: 'tag-text', attrs: { title: `#${tag.num} · ${formatTime(tag.t)} · ${describeTag(tag, s.roster)}${tag.note ? ` · “${tag.note}”` : ''}` } },
        h('strong', {}, `#${tag.num}`),
        h('span', { class: 'tag-time' }, formatTime(tag.t)),
        h('span', { class: 'tag-desc' }, describeTag(tag, s.roster), tag.note ? h('span', { class: 'tag-note' }, ` “${tag.note}”`) : null),
      ),
      h('div', { class: 'tag-actions' },
        h('button', { class: 'btn btn-tiny', text: 'Jump', attrs: { type: 'button', 'aria-label': `Jump to possession ${tag.num}` }, on: { click: () => options.onJump(tag) } }),
        h('button', { class: 'btn btn-tiny', text: 'Edit', attrs: { type: 'button', 'aria-label': `Edit possession ${tag.num}` }, on: { click: () => options.onEdit(tag) } }),
      ),
    );
  }

  function render(): void {
    const tags = session.session.tags;
    el.classList.toggle('is-all', showAll);
    const newestFirst = [...tags].sort((a, b) => b.num - a.num);
    const visible = showAll ? newestFirst : newestFirst.slice(0, RECENT);
    const label = session.nextUndoLabel();
    const undo = h(
      'button',
      {
        class: 'btn btn-undo',
        attrs: { type: 'button', disabled: !label, title: label ? `Undo ${label}` : 'Nothing to undo' },
        on: { click: () => { const undone = session.undo(); if (undone) toast(`Undid ${undone}`, 'info'); } },
      },
      h('span', {}, 'Undo'), kbd('⌫'),
    );
    setChildren(
      el,
      h('div', { class: 'panel-head' },
        h('h2', { class: 'panel-title' }, showAll ? `All tags (${tags.length})` : 'Recent tags'),
        undo,
      ),
      visible.length
        ? h('ol', { class: 'tag-rows' }, ...visible.map(row))
        : h('p', { class: 'panel-placeholder' }, 'No possessions tagged yet. Tap "They have the ball" to start.'),
      tags.length > 3
        ? h('button', { class: 'btn btn-small btn-link', text: showAll ? 'Show recent only' : `Show all ${tags.length}`, attrs: { type: 'button' }, on: { click: () => { showAll = !showAll; render(); } } })
        : null,
    );
  }

  const offTags = session.store.subscribe((s, prev) => { if (s.tags !== prev.tags || s.roster !== prev.roster) render(); });
  const offUndo = session.undoStore.subscribe(render);
  render();
  return { el, render, destroy: () => { offTags(); offUndo(); } };
}
