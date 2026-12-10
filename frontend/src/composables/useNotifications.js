import { ref } from 'vue';
import { toast } from './useToast';

const supported = typeof window !== 'undefined' && 'Notification' in window;
const permission = ref(supported ? window.Notification.permission : 'unsupported');
const alerts = ref([]); // Recent in-app text notifications [{ id, title, body, at }]
let nextId = 1;

export function useNotifications() {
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

  /**
   * Text-only notification (no audio/sound): pushes to in-app text feed,
   * shows a visible toast banner, and fires a silent OS/browser text notification if permitted.
   */
  function notifyText(title, body = '') {
    const entry = { id: nextId++, title, body, at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
    alerts.value = [entry, ...alerts.value].slice(0, 6);
    toast.info(body ? `${title} — ${body}` : title);
    if (supported && window.Notification.permission === 'granted') {
      try {
        new window.Notification(title, { body, silent: true });
      } catch {
        /* ignore browser restrictions */
      }
    }
  }

  function dismissAlert(id) {
    alerts.value = alerts.value.filter((a) => a.id !== id);
  }

  function clearAlerts() {
    alerts.value = [];
  }

  return { supported, permission, alerts, requestPermission, notifyText, dismissAlert, clearAlerts };
}
