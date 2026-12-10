import { reactive } from 'vue';

const state = reactive({ items: [] });
let seq = 0;

function dismiss(id) {
  const i = state.items.findIndex((t) => t.id === id);
  if (i !== -1) state.items.splice(i, 1);
}

function push(kind, message, timeout) {
  if (!message) return null;
  // The same message twice (e.g. several failed requests at once) shows once.
  const dup = state.items.find((t) => t.kind === kind && t.message === message);
  if (dup) return dup.id;
  const id = ++seq;
  state.items.push({ id, kind, message });
  if (state.items.length > 3) state.items.shift();
  if (timeout > 0) setTimeout(() => dismiss(id), timeout);
  return id;
}

/** Usable outside components (axios interceptors, router). */
export const toast = {
  success: (m, t = 4000) => push('success', m, t),
  info: (m, t = 4500) => push('info', m, t),
  warning: (m, t = 6000) => push('warning', m, t),
  error: (m, t = 7000) => push('error', m, t),
  dismiss,
  clear: () => state.items.splice(0),
};

export function useToast() {
  return { toasts: state, ...toast };
}
