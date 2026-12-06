/**
 * Shared test helper: an in-memory `localStorage`.
 *
 * `src/lib/harness.ts` persists lessons to `localStorage`, but the tests run in plain
 * Node, where that global does not exist. This stand-in implements the subset the code
 * uses and can be told to fail writes, so the "quota exceeded / private mode" branch is
 * testable too.
 */
export class MemoryStorage {
  private store = new Map<string, string>();
  /** When true, writes throw — simulates Safari private mode or a full quota. */
  failWrites = false;

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }

  get length(): number {
    return this.store.size;
  }
}

/** Install a fresh mock `localStorage` on `globalThis` and return it. */
export function installMemoryStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  (globalThis as unknown as { localStorage: Storage }).localStorage =
    storage as unknown as Storage;
  return storage;
}
