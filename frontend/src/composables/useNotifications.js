import { ref, computed } from 'vue';
import { toast } from './useToast';

const SOUND_KEY = 'barbershop.soundEnabled';
const supported = typeof window !== 'undefined' && 'Notification' in window;
const permission = ref(supported ? window.Notification.permission : 'unsupported');
const alerts = ref([]); // [{ id, title, body, at, read }]
let nextId = 1;

function loadSoundPref() {
  try {
    return localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

const soundEnabled = ref(loadSoundPref());

function playChime() {
  if (!soundEnabled.value || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [659.25, 880]; // Gentle E5 -> A5 chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.3);
    });
  } catch {
    /* ignore autoplay restrictions */
  }
}

export function useNotifications() {
  const unreadCount = computed(() => alerts.value.filter((a) => !a.read).length);

  function toggleSound() {
    soundEnabled.value = !soundEnabled.value;
    try {
      localStorage.setItem(SOUND_KEY, soundEnabled.value ? '1' : '0');
    } catch { /* ignore */ }
    if (soundEnabled.value) playChime();
  }

  async function requestPermission() {
    if (!supported) return 'unsupported';
    try {
      const res = await window.Notification.requestPermission();
      permission.value = res;
      return res;
    } catch {
      return permission.value;
    }
  }

  function notifyText(title, body = '') {
    const entry = {
      id: nextId++,
      title,
      body,
      read: false,
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    alerts.value = [entry, ...alerts.value].slice(0, 12);
    toast.info(body ? `${title} — ${body}` : title);
    playChime();
    if (supported && window.Notification.permission === 'granted') {
      try {
        new window.Notification(title, { body, silent: !soundEnabled.value });
      } catch { /* ignore */ }
    }
  }

  function markAllRead() {
    alerts.value = alerts.value.map((a) => ({ ...a, read: true }));
  }

  function dismissAlert(id) {
    alerts.value = alerts.value.filter((a) => a.id !== id);
  }

  function clearAlerts() {
    alerts.value = [];
  }

  return {
    supported,
    permission,
    alerts,
    unreadCount,
    soundEnabled,
    toggleSound,
    requestPermission,
    notifyText,
    markAllRead,
    dismissAlert,
    clearAlerts,
  };
}
