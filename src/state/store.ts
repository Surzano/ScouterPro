export type Listener<T> = (state: T, prev: T) => void;
type Patch<T> = Partial<T> | ((state: T) => Partial<T>);

/** A small observable state container. State is replaced, never mutated. */
export class Store<T extends object> {
  #state: T;
  readonly #listeners = new Set<Listener<T>>();

  constructor(initial: T) {
    this.#state = initial;
  }

  get(): T {
    return this.#state;
  }

  set(patch: Patch<T>): void {
    const prev = this.#state;
    const changes = typeof patch === 'function' ? patch(prev) : patch;
    this.#state = { ...prev, ...changes };
    for (const listener of this.#listeners) listener(this.#state, prev);
  }

  /** Swaps in a whole new state (no merging). */
  replace(next: T): void {
    const prev = this.#state;
    this.#state = next;
    for (const listener of this.#listeners) listener(this.#state, prev);
  }

  /** Returns an unsubscribe function. */
  subscribe(listener: Listener<T>): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}
