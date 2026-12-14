/**
 * Keyboard shortcuts are an optional speed-up; every action also has a button.
 * Keys never fire while the coach is typing in a text box.
 */

export type ShortcutHandler = (event: KeyboardEvent) => void;
/** Keys are names from `keyName`, e.g. "Space", "ArrowLeft", "N", "1", "Mod+Z". */
export type ShortcutMap = Partial<Record<string, ShortcutHandler>>;

const TEXT_INPUT_TYPES = new Set([
  'text', 'search', 'email', 'number', 'password', 'tel', 'url', 'date', 'time', 'datetime-local', 'month', 'week',
]);

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) return TEXT_INPUT_TYPES.has(target.type);
  return false;
}

/** Normalizes a key event to a stable name, or undefined for keys we never bind. */
export function keyName(event: KeyboardEvent): string | undefined {
  const mod = event.metaKey || event.ctrlKey;
  if (event.altKey) return undefined;
  const key = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  if (mod) return key === 'Z' && !event.shiftKey ? 'Mod+Z' : undefined;
  return key;
}

/** Binds shortcuts on `target` and returns a function that unbinds them. */
export function bindShortcuts(map: ShortcutMap, target: Window | HTMLElement = window): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || isTypingTarget(event.target)) return;
    // A window (dialog) is open on top: its own buttons handle the keys.
    if (document.querySelector('dialog[open]')) return;
    const name = keyName(event);
    const handler = name === undefined ? undefined : map[name];
    if (!handler) return;
    // Stops Space from also "clicking" a focused button or scrolling the page.
    event.preventDefault();
    if (event.repeat && name === 'Space') return;
    handler(event);
  };
  // A focused button activates on Space keyup; swallow it so Space only toggles play.
  const onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === ' ' && map['Space'] && !isTypingTarget(event.target)) event.preventDefault();
  };
  target.addEventListener('keydown', onKeyDown as EventListener);
  target.addEventListener('keyup', onKeyUp as EventListener);
  return () => {
    target.removeEventListener('keydown', onKeyDown as EventListener);
    target.removeEventListener('keyup', onKeyUp as EventListener);
  };
}
