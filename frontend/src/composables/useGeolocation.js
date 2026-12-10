import { ref, getCurrentScope, onScopeDispose } from 'vue';

const WATCH_OPTS = { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 };

/**
 * Reactive wrapper around navigator.geolocation.watchPosition.
 * Status values: idle | asking | active | denied | unavailable | insecure | error
 */
export function useGeolocation() {
  const status = ref('idle');
  const position = ref(null);
  const errorCode = ref(null);
  let watchId = null;

  function stop() {
    if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
    }
    watchId = null;
  }

  function start() {
    stop();
    errorCode.value = null;

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      status.value = 'insecure';
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      status.value = 'unavailable';
      return;
    }

    status.value = 'asking';
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        position.value = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 0,
          at: pos.timestamp || Date.now(),
        };
        errorCode.value = null;
        status.value = 'active';
      },
      (err) => {
        errorCode.value = err?.code ?? null;
        if (err?.code === 1) status.value = 'denied';
        else if (err?.code === 2) status.value = 'unavailable';
        else status.value = 'error';
      },
      WATCH_OPTS,
    );
  }

  function retry() {
    start();
  }

  if (getCurrentScope()) onScopeDispose(stop);

  return { status, position, errorCode, start, stop, retry };
}
