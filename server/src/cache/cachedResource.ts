export interface Snapshot<T> {
  value: T;
  fetchedAt: Date;
  /** true when the last refresh failed and an older value is served. */
  stale: boolean;
}

const RETRY_AFTER_FAILURE_MS = 30_000;

/**
 * Holds one upstream resource for `ttlMs`. Concurrent callers share a single refresh.
 * When a refresh fails, the previous value is served as stale and the next attempt
 * waits a little, so a failing upstream is not hit by every incoming request.
 */
export class CachedResource<T> {
  private snapshot: Snapshot<T> | undefined;
  private refreshing: Promise<Snapshot<T>> | undefined;
  private nextAttemptAt = 0;
  private readonly load: () => Promise<T>;
  private readonly ttlMs: number;
  private readonly onError: (error: unknown) => void;
  private readonly now: () => number;

  constructor(
    load: () => Promise<T>,
    ttlMs: number,
    onError: (error: unknown) => void,
    now: () => number = Date.now,
  ) {
    this.load = load;
    this.ttlMs = ttlMs;
    this.onError = onError;
    this.now = now;
  }

  /** The last loaded snapshot without triggering a refresh. */
  peek(): Snapshot<T> | undefined {
    return this.snapshot;
  }

  async get(): Promise<Snapshot<T>> {
    const now = this.now();
    if (this.snapshot && (now < this.nextAttemptAt || this.isFresh(now))) {
      return this.snapshot;
    }
    this.refreshing ??= this.refresh().finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  private isFresh(now: number): boolean {
    return (
      !!this.snapshot &&
      !this.snapshot.stale &&
      now - this.snapshot.fetchedAt.getTime() < this.ttlMs
    );
  }

  private async refresh(): Promise<Snapshot<T>> {
    try {
      const value = await this.load();
      this.snapshot = { value, fetchedAt: new Date(this.now()), stale: false };
      return this.snapshot;
    } catch (error) {
      this.onError(error);
      if (!this.snapshot) throw error;
      this.nextAttemptAt = this.now() + Math.min(this.ttlMs, RETRY_AFTER_FAILURE_MS);
      this.snapshot = { ...this.snapshot, stale: true };
      return this.snapshot;
    }
  }
}
