import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { usePolling } from '../composables/usePolling';

describe('usePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls non-overlapping on the configured interval and stops cleanly', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const poller = usePolling(fn, { interval: 4000, immediate: true });
    await vi.runOnlyPendingTimersAsync();
    expect(fn).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(4000);
    expect(fn).toHaveBeenCalledTimes(2);

    poller.stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('sets offline to true after 3 consecutive failures and resets on recovery', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('fail 1'))
      .mockRejectedValueOnce(new Error('fail 2'))
      .mockRejectedValueOnce(new Error('fail 3'))
      .mockResolvedValueOnce('recovered');

    const poller = usePolling(fn, { interval: 1000, immediate: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(poller.failures.value).toBe(1);
    expect(poller.offline.value).toBe(false);

    await vi.advanceTimersByTimeAsync(1000);
    expect(poller.failures.value).toBe(2);
    expect(poller.offline.value).toBe(false);

    await vi.advanceTimersByTimeAsync(1000);
    expect(poller.failures.value).toBe(3);
    expect(poller.offline.value).toBe(true);

    await vi.advanceTimersByTimeAsync(1000);
    expect(poller.failures.value).toBe(0);
    expect(poller.offline.value).toBe(false);

    poller.stop();
  });
});
