/**
 * Cut-ups: play each possession from a few seconds before its tag to a few
 * seconds after, back to back. Big Previous / Replay / Next / Exit buttons.
 */

import { clipIndexFor } from '../film/match';
import type { Clip } from '../film/sources';
import { describeTag } from '../model/describe';
import type { Tag } from '../model/types';
import type { SessionController } from '../state/session-controller';
import { h } from './dom';
import type { Player } from './player';

export interface Cutup {
  el: HTMLElement;
  next(): void;
  prev(): void;
  replay(): void;
  stop(): void;
}

export function startCutup(
  title: string,
  tags: readonly Tag[],
  clips: readonly Clip[],
  player: Player,
  session: SessionController,
  onExit: () => void,
): Cutup | null {
  const playable = [...tags]
    .filter((t) => clipIndexFor(clips, t.film) >= 0)
    .sort((a, b) => a.num - b.num);
  if (!playable.length) return null;

  let i = 0;
  let stopped = false;
  const label = h('span', { class: 'cutup-count' });
  const info = h('span', { class: 'cutup-info' });
  const prevBtn = h('button', { class: 'btn', text: 'Previous', attrs: { type: 'button' }, on: { click: () => prev() } });
  const replayBtn = h('button', { class: 'btn', text: 'Replay', attrs: { type: 'button' }, on: { click: () => replay() } });
  const nextBtn = h('button', { class: 'btn btn-primary', text: 'Next', attrs: { type: 'button' }, on: { click: () => next() } });
  const exitBtn = h('button', { class: 'btn', text: 'Exit cut-up', attrs: { type: 'button' }, on: { click: () => stop() } });
  const el = h('div', { class: 'cutup-bar', attrs: { role: 'region', 'aria-label': 'Cut-up' } },
    h('div', { class: 'cutup-text' }, h('strong', {}, title), label, info),
    h('div', { class: 'cutup-buttons' }, prevBtn, replayBtn, nextBtn, exitBtn),
  );

  const window = (): { start: number; end: number } => {
    const { cutBefore, cutAfter } = session.session.settings;
    const t = playable[i]!.t;
    return { start: Math.max(0, t - cutBefore), end: t + cutAfter };
  };

  function show(): void {
    const tag = playable[i]!;
    label.textContent = `${i + 1} of ${playable.length}`;
    info.textContent = `#${tag.num} · ${describeTag(tag, session.session.roster)}`;
    prevBtn.disabled = i === 0;
    nextBtn.textContent = i === playable.length - 1 ? 'Done' : 'Next';
    const index = clipIndexFor(clips, tag.film);
    const { start } = window();
    if (player.position().index === index) {
      player.seek(start);
      player.play();
    } else {
      void player.goToClip(index, { time: start, autoplay: true });
    }
  }

  const offTime = player.onTime((pos) => {
    if (stopped || !player.isPlaying()) return;
    const tag = playable[i]!;
    if (pos.clip?.path !== clips[clipIndexFor(clips, tag.film)]?.path) return;
    if (pos.time >= window().end) {
      if (i < playable.length - 1) { i++; show(); }
      else player.pause();
    }
  });

  function next(): void {
    if (i < playable.length - 1) { i++; show(); }
    else stop();
  }
  function prev(): void {
    if (i > 0) { i--; show(); }
  }
  function replay(): void {
    show();
  }
  function stop(): void {
    if (stopped) return;
    stopped = true;
    offTime();
    player.setAutoAdvance(true);
    player.pause();
    el.remove();
    onExit();
  }

  player.setAutoAdvance(false);
  show();
  return { el, next, prev, replay, stop };
}
