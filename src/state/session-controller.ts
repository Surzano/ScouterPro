import { createSession } from '../model/session';
import type { Session } from '../model/types';
import { saveSession } from './storage';
import { Store } from './store';

export interface UndoEntry {
  /** What Undo will take back, e.g. "tag #14". */
  label: string;
  before: Session;
}

const MAX_UNDO = 100;

/**
 * Holds the session being worked on. Every change goes through `update`,
 * which records undo history and autosaves.
 */
export class SessionController {
  readonly store: Store<Session>;
  readonly undoStore = new Store<{ entries: UndoEntry[] }>({ entries: [] });
  #persist: boolean;
  /** Resolves when the latest autosave has finished (used by tests and before leaving). */
  saved: Promise<void> = Promise.resolve();

  constructor(session: Session = createSession(), options: { persist?: boolean } = {}) {
    this.store = new Store(session);
    this.#persist = options.persist ?? true;
  }

  get session(): Session {
    return this.store.get();
  }

  /** Replaces the whole session (new session, continue, open file). Clears undo. */
  load(session: Session): void {
    this.undoStore.set({ entries: [] });
    this.store.replace(session);
  }

  /**
   * Applies a change. `undoLabel` makes it undoable; leave it out for typing
   * in text boxes and other changes that shouldn't fill the undo list.
   */
  update(change: (s: Session) => Partial<Session>, undoLabel?: string): void {
    const before = this.store.get();
    const patch = change(before);
    if (undoLabel) {
      const entries = [...this.undoStore.get().entries, { label: undoLabel, before }].slice(-MAX_UNDO);
      this.undoStore.set({ entries });
    }
    this.store.set({ ...patch, updatedAt: new Date().toISOString() });
    this.save();
  }

  canUndo(): boolean {
    return this.undoStore.get().entries.length > 0;
  }

  nextUndoLabel(): string | undefined {
    return this.undoStore.get().entries.at(-1)?.label;
  }

  undo(): string | undefined {
    const entries = [...this.undoStore.get().entries];
    const last = entries.pop();
    if (!last) return undefined;
    this.undoStore.set({ entries });
    this.store.replace({ ...last.before, updatedAt: new Date().toISOString() });
    this.save();
    return last.label;
  }

  save(): void {
    if (!this.#persist) return;
    const session = this.store.get();
    // Only keep sessions the coach actually started.
    if (!session.opponent && session.tags.length === 0 && session.films.length === 0 && !session.stats) return;
    this.saved = saveSession(session).catch(() => {
      // Private browsing or full disk: keep working; the session file export still works.
    });
  }
}
