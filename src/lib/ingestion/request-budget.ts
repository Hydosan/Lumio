/**
 * Counts outbound requests against the Workers per-invocation subrequest
 * limit (50 on the Free plan). Work that does not fit in one sync run is
 * picked up by the next one.
 */
export class BudgetExhaustedError extends Error {
  constructor() {
    super('Subrequest budget for this run is used up');
    this.name = 'BudgetExhaustedError';
  }
}

export class RequestBudget {
  private used = 0;

  constructor(private readonly limit: number) {}

  get remaining(): number {
    return Math.max(0, this.limit - this.used);
  }

  get spent(): number {
    return this.used;
  }

  /** Reserves one request; false when none are left. */
  take(): boolean {
    if (this.used >= this.limit) return false;
    this.used += 1;
    return true;
  }

  /**
   * A fetch that spends from this budget and, with `minIntervalMs`, spaces
   * calls out (AMap's free keys reject bursts above a few per second).
   */
  wrap(fetchImpl: typeof fetch, options: { minIntervalMs?: number } = {}): typeof fetch {
    const gap = options.minIntervalMs ?? 0;
    let gate: Promise<void> = Promise.resolve();
    const budgeted = async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!this.take()) throw new BudgetExhaustedError();
      if (gap > 0) {
        const turn = gate;
        let release!: () => void;
        gate = new Promise<void>((resolve) => (release = resolve));
        await turn;
        setTimeout(release, gap);
      }
      return fetchImpl(input, init);
    };
    return budgeted as typeof fetch;
  }
}
