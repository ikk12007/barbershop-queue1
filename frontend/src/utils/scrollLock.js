let locks = 0;

/** Reference-counted body scroll lock, so stacked modals don't unlock each other. */
export function lockScroll() {
  if (typeof document === 'undefined') return;
  if (locks++ === 0) document.documentElement.style.overflow = 'hidden';
}

export function unlockScroll() {
  if (typeof document === 'undefined') return;
  locks = Math.max(0, locks - 1);
  if (locks === 0) document.documentElement.style.overflow = '';
}
