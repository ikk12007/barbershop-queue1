import { ref, getCurrentScope, onScopeDispose } from 'vue';

/**
 * Non-overlapping poller that pauses when the tab is hidden and marks offline after 3 consecutive failures.
 */
export function usePolling(fn, { interval = 5000, immediate = true, pauseWhenHidden = true } = {}) {
  const running = ref(false);
  const failures = ref(0);
  const offline = ref(false);

  let timer = null;
  let inFlight = false;
  let stopped = false;

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function isHidden() {
    return pauseWhenHidden && typeof document !== 'undefined' && document.hidden;
  }

  function schedule() {
    clearTimer();
    if (stopped || isHidden()) return;
    timer = setTimeout(() => {
      timer = null;
      trigger();
    }, interval);
  }

  async function trigger() {
    if (stopped || inFlight) return;
    inFlight = true;
    running.value = true;
    clearTimer();
    try {
      await fn();
      failures.value = 0;
      offline.value = false;
    } catch {
      failures.value += 1;
      if (failures.value >= 3) offline.value = true;
    } finally {
      inFlight = false;
      running.value = false;
      if (!stopped) schedule();
    }
  }

  function onVisibilityChange() {
    if (stopped) return;
    if (isHidden()) {
      clearTimer();
    } else {
      trigger();
    }
  }

  function onOnline() {
    if (!stopped && !isHidden()) trigger();
  }

  function stop() {
    stopped = true;
    clearTimer();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
    if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
  }

  function start() {
    stopped = false;
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
    if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
    if (immediate) trigger();
    else schedule();
  }

  start();
  if (getCurrentScope()) onScopeDispose(stop);

  return { running, failures, offline, trigger, stop, start };
}
