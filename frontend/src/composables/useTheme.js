import { ref } from 'vue';

const THEME_KEY = 'barbershop.theme';
const isDark = ref(false);

function applyTheme(dark) {
  isDark.value = dark;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', dark);
  }
  try {
    localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  } catch {
    /* ignore */
  }
}

export function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') return applyTheme(true);
    if (saved === 'light') return applyTheme(false);
  } catch {
    /* ignore */
  }
  applyTheme(false);
}

export function useTheme() {
  function toggleTheme() {
    applyTheme(!isDark.value);
  }
  return { isDark, toggleTheme };
}
