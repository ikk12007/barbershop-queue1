import { ref } from 'vue';

// Shared active section key so the sidebar and view tabs stay synchronized.
export const activeShellTab = ref('');

export function selectShellTab(tab) {
  activeShellTab.value = tab;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('barbershop:nav', { detail: { tab } }));
  }
}
