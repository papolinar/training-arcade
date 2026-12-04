/** Beat the clock: a pausable per-problem countdown on an injected clock (ms). Pure. */
export function createCountdown(seconds, now) {
  const total = seconds * 1000;
  let startedAt = null;
  let used = 0;
  const elapsed = () => used + (startedAt == null ? 0 : now() - startedAt);
  return {
    /** Starts from full time. */
    restart() { used = 0; startedAt = now(); },
    pause() { used = elapsed(); startedAt = null; },
    /** 1 → full, 0 → out of time. */
    fraction: () => Math.max(0, 1 - elapsed() / total),
    expired: () => elapsed() >= total,
    get running() { return startedAt != null; },
  };
}
