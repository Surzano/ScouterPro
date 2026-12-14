import type { Clip } from '../film/sources';
import { clamp, formatTime } from '../util/time';
import { h, icon, ICONS, kbd } from './dom';

export const SPEEDS = [0.5, 1, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];
const SLOW_MO: Speed = 0.5;
export const SKIP_SECONDS = 5;

export interface PlayerPosition {
  clip: Clip | undefined;
  index: number;
  time: number;
}

/** A tagged possession drawn on the timeline. */
export interface TimelineMark {
  film: string;
  t: number;
  label: string;
  /** Highlighted marks (e.g. the possession being edited). */
  active?: boolean;
}

export interface Player {
  el: HTMLElement;
  /** Area above the controls where the film screen can put the cut-up bar. */
  banner: HTMLElement;
  toggle(): void;
  play(): void;
  pause(): void;
  isPlaying(): boolean;
  skip(seconds: number): void;
  setSpeed(speed: Speed): void;
  toggleSlowMo(): void;
  nextClip(): void;
  prevClip(): void;
  goToClip(index: number, options?: { time?: number; autoplay?: boolean }): Promise<void>;
  /** Seconds into the current clip. */
  seek(time: number): void;
  position(): PlayerPosition;
  setMarks(marks: readonly TimelineMark[]): void;
  /** Cut-ups turn this off so a clip ending doesn't jump to the next clip. */
  setAutoAdvance(on: boolean): void;
  /** Called many times a second while playing, and after seeks. Returns unsubscribe. */
  onTime(listener: (position: PlayerPosition) => void): () => void;
  /** Called when the coach (or auto-advance) moves to a different clip. */
  onClip(listener: (position: PlayerPosition) => void): () => void;
  destroy(): void;
}

const UNSUPPORTED_MESSAGE =
  "This video format won't play in the browser. Try Chrome, or download the MP4 version from Hudl.";

function speedLabel(speed: number): string {
  return `${speed}×`;
}

export function createPlayer(clips: readonly Clip[]): Player {
  let index = 0;
  let speed: Speed = 1;
  let speedBeforeSlowMo: Speed = 1;
  let objectUrl: string | undefined;
  let loadToken = 0;
  let frame = 0;
  /** Play as soon as the clip that's loading is ready (cleared by Pause). */
  let playWhenReady = false;
  let marks: readonly TimelineMark[] = [];
  let autoAdvance = true;
  const timeListeners = new Set<(p: PlayerPosition) => void>();
  const clipListeners = new Set<(p: PlayerPosition) => void>();
  const position = (): PlayerPosition => ({ clip: clips[index], index, time: video.currentTime });

  // ---------- elements ----------
  const video = h('video', {
    class: 'player-video',
    attrs: { playsinline: true, preload: 'auto', 'aria-label': 'Game film' },
  });
  const message = h('div', { class: 'player-message', attrs: { role: 'alert', hidden: true } });
  const loading = h('div', { class: 'player-loading', attrs: { hidden: true } }, 'Loading clip…');
  const stage = h('div', { class: 'player-stage', on: { click: () => toggle() } }, video, loading, message);

  const playIcon = h('span', { class: 'icon-slot' });
  const playText = h('span', {}, 'Play');
  const playBtn = h(
    'button',
    { class: 'btn btn-primary btn-play', attrs: { type: 'button' }, on: { click: () => toggle() } },
    playIcon, playText, kbd('␣'),
  );
  const backBtn = h(
    'button',
    { class: 'btn', attrs: { type: 'button', 'aria-label': 'Back 5 seconds' }, on: { click: () => skip(-SKIP_SECONDS) } },
    icon(ICONS.back), h('span', {}, '5s'), kbd('←'),
  );
  const fwdBtn = h(
    'button',
    { class: 'btn', attrs: { type: 'button', 'aria-label': 'Forward 5 seconds' }, on: { click: () => skip(SKIP_SECONDS) } },
    h('span', {}, '5s'), icon(ICONS.forward), kbd('→'),
  );

  const speedButtons = SPEEDS.map((s) =>
    h('button', {
      class: 'btn btn-seg',
      text: speedLabel(s),
      attrs: { type: 'button', 'aria-pressed': false, 'aria-label': `Speed ${s} times` },
      on: { click: () => setSpeed(s) },
    }),
  );
  const speedGroup = h(
    'div',
    { class: 'speed-group', attrs: { role: 'group', 'aria-label': 'Playback speed' } },
    h('span', { class: 'control-label', attrs: { 'aria-hidden': 'true' } }, 'Speed'),
    h('div', { class: 'seg' }, ...speedButtons),
  );
  const slowBtn = h(
    'button',
    { class: 'btn btn-toggle', attrs: { type: 'button', 'aria-pressed': false }, on: { click: () => toggleSlowMo() } },
    h('span', {}, 'Slow-mo'), kbd('↓'),
  );

  const timeText = h('span', { class: 'time-text' }, '0:00 / 0:00');
  const fill = h('div', { class: 'timeline-fill' });
  const knob = h('div', { class: 'timeline-knob' });
  const marksLayer = h('div', { class: 'timeline-marks' });
  const track = h(
    'div',
    {
      class: 'timeline-track',
      attrs: { role: 'slider', tabindex: 0, 'aria-label': 'Position in clip', 'aria-valuemin': 0 },
    },
    h('div', { class: 'timeline-rail' }, fill),
    marksLayer,
    knob,
  );

  const clipName = h('span', { class: 'clip-name' });
  const clipCount = h('strong', { class: 'clip-count' });
  const prevBtn = h(
    'button',
    { class: 'btn btn-small', attrs: { type: 'button', 'aria-label': 'Previous clip' }, on: { click: () => prevClip() } },
    icon(ICONS.prev), h('span', {}, 'Prev'),
  );
  const nextBtn = h(
    'button',
    { class: 'btn btn-small', attrs: { type: 'button', 'aria-label': 'Next clip' }, on: { click: () => nextClip() } },
    h('span', {}, 'Next clip'), icon(ICONS.next), kbd('N'),
  );
  const multi = clips.length > 1;
  const clipBar = h(
    'div',
    { class: 'clip-bar' },
    h('div', { class: 'clip-info' }, multi ? clipCount : null, clipName),
    multi ? h('div', { class: 'clip-nav' }, prevBtn, nextBtn) : null,
  );

  const controls = h(
    'div',
    { class: 'player-controls' },
    h('div', { class: 'transport' }, backBtn, playBtn, fwdBtn),
    h('div', { class: 'rate' }, speedGroup, slowBtn),
  );
  const timeline = h('div', { class: 'player-timeline' }, timeText, track);
  const banner = h('div', { class: 'player-banner' });
  const el = h('section', { class: 'player', attrs: { 'aria-label': 'Film' } }, stage, banner, controls, timeline, clipBar);

  // ---------- rendering ----------
  function renderPlayState(): void {
    const playing = isPlaying();
    playIcon.replaceChildren(icon(playing ? ICONS.pause : ICONS.play));
    playText.textContent = playing ? 'Pause' : 'Play';
  }

  function renderRate(): void {
    speedButtons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(SPEEDS[i] === speed)));
    slowBtn.setAttribute('aria-pressed', String(speed === SLOW_MO));
  }

  function renderTime(): void {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const current = video.currentTime;
    const pct = duration > 0 ? clamp((current / duration) * 100, 0, 100) : 0;
    timeText.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
    fill.style.width = `${pct}%`;
    knob.style.left = `${pct}%`;
    track.setAttribute('aria-valuemax', String(Math.round(duration)));
    track.setAttribute('aria-valuenow', String(Math.round(current)));
    track.setAttribute('aria-valuetext', `${formatTime(current)} of ${formatTime(duration)}`);
    for (const listener of timeListeners) listener(position());
  }

  function renderMarks(): void {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const path = clips[index]?.path;
    marksLayer.replaceChildren();
    if (!duration || !path) return;
    for (const mark of marks) {
      if (mark.film !== path) continue;
      const pct = clamp((mark.t / duration) * 100, 0, 100);
      const dot = h('button', {
        class: mark.active ? 'timeline-mark is-active' : 'timeline-mark',
        attrs: { type: 'button', tabindex: -1, title: mark.label, 'aria-label': `Jump to ${mark.label}` },
        on: {
          pointerdown: (e) => e.stopPropagation(),
          click: (e) => { e.stopPropagation(); seek(mark.t); },
        },
      });
      dot.style.left = `${pct}%`;
      marksLayer.append(dot);
    }
  }

  function renderClip(): void {
    const clip = clips[index];
    clipName.textContent = clip?.name ?? '';
    clipName.title = clip?.path ?? '';
    clipCount.textContent = `Clip ${index + 1} of ${clips.length}`;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index >= clips.length - 1;
  }

  function showMessage(text: string | undefined): void {
    message.hidden = !text;
    message.replaceChildren();
    if (!text) return;
    message.append(h('p', {}, text));
    if (index < clips.length - 1) {
      message.append(
        h('button', {
          class: 'btn',
          text: 'Skip to the next clip',
          attrs: { type: 'button' },
          on: { click: (e) => { e.stopPropagation(); nextClip(); } },
        }),
      );
    }
  }

  // Smooth timeline while playing; timeupdate alone only fires ~4×/second.
  function tick(): void {
    renderTime();
    frame = requestAnimationFrame(tick);
  }

  // ---------- actions ----------
  function isPlaying(): boolean {
    return playWhenReady || (!video.paused && !video.ended);
  }

  function play(): void {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) {
      playWhenReady = true;
      renderPlayState();
      return;
    }
    video.play().catch(() => {
      // Autoplay can be refused before the first click; the Play button still works.
    });
  }

  function pause(): void {
    playWhenReady = false;
    video.pause();
    renderPlayState();
  }

  function toggle(): void {
    if (isPlaying()) pause();
    else play();
  }

  function seek(time: number): void {
    if (!Number.isFinite(video.duration)) return;
    video.currentTime = clamp(time, 0, video.duration);
    renderTime();
  }

  function skip(seconds: number): void {
    if (!Number.isFinite(video.duration)) return;
    video.currentTime = clamp(video.currentTime + seconds, 0, video.duration);
    renderTime();
  }

  function setSpeed(next: Speed): void {
    speed = next;
    // The browser resets playbackRate to the default whenever a new clip loads.
    video.defaultPlaybackRate = speed;
    video.playbackRate = speed;
    renderRate();
  }

  function toggleSlowMo(): void {
    if (speed === SLOW_MO) {
      setSpeed(speedBeforeSlowMo === SLOW_MO ? 1 : speedBeforeSlowMo);
    } else {
      speedBeforeSlowMo = speed;
      setSpeed(SLOW_MO);
    }
  }

  async function goToClip(target: number, options: { time?: number; autoplay?: boolean } = {}): Promise<void> {
    const clip = clips[target];
    if (!clip) return;
    const token = ++loadToken;
    const autoplay = options.autoplay ?? isPlaying();

    const changed = index !== target;
    index = target;
    renderClip();
    marksLayer.replaceChildren();
    if (changed) for (const listener of clipListeners) listener(position());
    showMessage(undefined);
    video.pause();
    playWhenReady = autoplay;
    renderPlayState();

    const slow = setTimeout(() => { if (token === loadToken) loading.hidden = false; }, 250);
    let blob: Blob;
    try {
      blob = await clip.open();
    } catch {
      if (token === loadToken) {
        playWhenReady = false;
        renderPlayState();
        showMessage(`"${clip.name}" couldn't be opened. The file may be damaged.`);
      }
      return;
    } finally {
      clearTimeout(slow);
      if (token === loadToken) loading.hidden = true;
    }
    if (token !== loadToken) return;

    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    video.src = objectUrl;
    video.addEventListener(
      'loadedmetadata',
      () => {
        if (token !== loadToken) return;
        video.playbackRate = speed;
        if (options.time) video.currentTime = clamp(options.time, 0, video.duration);
        renderTime();
        renderMarks();
        if (playWhenReady) {
          playWhenReady = false;
          play();
        }
      },
      { once: true },
    );
  }

  function nextClip(): void {
    if (index < clips.length - 1) void goToClip(index + 1);
  }

  function prevClip(): void {
    if (index > 0) void goToClip(index - 1);
  }

  // ---------- timeline seeking (click or drag) ----------
  function seekFromPointer(event: PointerEvent): void {
    if (!Number.isFinite(video.duration)) return;
    const rect = track.getBoundingClientRect();
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    video.currentTime = ratio * video.duration;
    renderTime();
  }
  track.addEventListener('pointerdown', (event) => {
    track.setPointerCapture(event.pointerId);
    seekFromPointer(event);
  });
  track.addEventListener('pointermove', (event) => {
    if (track.hasPointerCapture(event.pointerId)) seekFromPointer(event);
  });

  // ---------- video events ----------
  video.addEventListener('play', () => {
    renderPlayState();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  });
  video.addEventListener('pause', () => {
    renderPlayState();
    cancelAnimationFrame(frame);
    renderTime();
  });
  video.addEventListener('timeupdate', () => { if (video.paused) renderTime(); });
  video.addEventListener('durationchange', () => { renderTime(); renderMarks(); });
  video.addEventListener('ended', () => {
    renderPlayState();
    if (autoAdvance && index < clips.length - 1) void goToClip(index + 1, { autoplay: true });
  });
  video.addEventListener('error', () => {
    if (!video.getAttribute('src')) return;
    playWhenReady = false;
    renderPlayState();
    const code = video.error?.code;
    const unsupported = code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED || code === MediaError.MEDIA_ERR_DECODE;
    showMessage(unsupported ? UNSUPPORTED_MESSAGE : "This clip couldn't be loaded.");
  });

  renderPlayState();
  renderRate();
  renderClip();
  renderTime();
  void goToClip(0, { autoplay: false });

  return {
    el,
    toggle,
    play,
    pause,
    isPlaying,
    skip,
    setSpeed,
    toggleSlowMo,
    nextClip,
    prevClip,
    goToClip,
    seek,
    position,
    banner,
    setAutoAdvance(on) {
      autoAdvance = on;
    },
    setMarks(next) {
      marks = next;
      renderMarks();
    },
    onTime(listener) {
      timeListeners.add(listener);
      return () => timeListeners.delete(listener);
    },
    onClip(listener) {
      clipListeners.add(listener);
      return () => clipListeners.delete(listener);
    },
    destroy() {
      loadToken++;
      playWhenReady = false;
      cancelAnimationFrame(frame);
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    },
  };
}
