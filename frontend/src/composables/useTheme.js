import { ref } from 'vue';

const THEME_KEY = 'barbershop.theme.v2';
const isDark = ref(true);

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
    if (saved === 'light') return applyTheme(false);
    if (saved === 'dark') return applyTheme(true);
  } catch {
    /* ignore */
  }
  // Default to the Luxury Dark Navy + Gold theme
  applyTheme(true);
}

export function useTheme() {
  function toggleTheme() {
    applyTheme(!isDark.value);
  }
  return { isDark, toggleTheme };
}
