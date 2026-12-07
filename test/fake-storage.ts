import type { SaveStorage } from '../src/app/storage';

/** In-memory storage; `broken` makes every call throw, like a full or blocked localStorage. */
export class FakeStorage implements SaveStorage {
  readonly items = new Map<string, string>();
  broken = false;

  getItem(key: string): string | null {
    if (this.broken) throw new Error('SecurityError');
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.broken) throw new Error('QuotaExceededError');
    this.items.set(key, value);
  }
}
