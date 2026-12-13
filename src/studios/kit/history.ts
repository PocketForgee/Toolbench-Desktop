// Undo/redo for studio documents: the last 100 states, with quick edits to one thing (typing in a field) merged.

export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private lastKey: string | null = null;
  private lastAt = 0;

  constructor(
    public now: T,
    private max = 100,
    private mergeMs = 800,
  ) {}

  /**
   * Moves to `next`. Edits with the same `key` within `mergeMs` of each other become one undo step,
   * so a typed word undoes as a word, not a letter at a time.
   */
  push(next: T, key: string | null = null, at = Date.now()) {
    if (Object.is(next, this.now)) return;
    const merge = key != null && key === this.lastKey && at - this.lastAt < this.mergeMs;
    if (!merge) {
      this.past.push(this.now);
      if (this.past.length > this.max) this.past.shift();
    }
    this.now = next;
    this.future = [];
    this.lastKey = key;
    this.lastAt = at;
  }

  undo() {
    const prev = this.past.pop();
    if (prev === undefined) return false;
    this.future.push(this.now);
    this.now = prev;
    this.lastKey = null;
    return true;
  }

  redo() {
    const next = this.future.pop();
    if (next === undefined) return false;
    this.past.push(this.now);
    this.now = next;
    this.lastKey = null;
    return true;
  }

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
}
