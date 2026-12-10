import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useGeolocation } from '../composables/useGeolocation';

describe('useGeolocation', () => {
  const originalGeo = navigator.geolocation;
  const originalSecure = window.isSecureContext;

  beforeEach(() => {
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', { value: originalGeo, configurable: true });
    Object.defineProperty(window, 'isSecureContext', { value: originalSecure, configurable: true });
  });

  it('reports insecure when window.isSecureContext is false', () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
    const geo = useGeolocation();
    geo.start();
    expect(geo.status.value).toBe('insecure');
  });

  it('updates position and status on watchPosition success and maps errors', () => {
    let onSuccess;
    let onError;
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((ok, err) => {
      onSuccess = ok;
      onError = err;
      return 42;
    });
    Object.defineProperty(navigator, 'geolocation', {
      value: { watchPosition, clearWatch },
      configurable: true,
    });

    const geo = useGeolocation();
    geo.start();
    expect(geo.status.value).toBe('asking');

    onSuccess({ coords: { latitude: 13.7456, longitude: 100.534, accuracy: 8 }, timestamp: 1000 });
    expect(geo.status.value).toBe('active');
    expect(geo.position.value).toEqual({ lat: 13.7456, lng: 100.534, accuracy: 8, at: 1000 });

    onError({ code: 1 });
    expect(geo.status.value).toBe('denied');
    onError({ code: 2 });
    expect(geo.status.value).toBe('unavailable');
    onError({ code: 3 });
    expect(geo.status.value).toBe('error');

    geo.stop();
    expect(clearWatch).toHaveBeenCalledWith(42);
  });
});
