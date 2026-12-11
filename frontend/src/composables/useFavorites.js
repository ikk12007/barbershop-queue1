import { ref } from 'vue';

const FAV_KEY = 'barbershop.favoriteBarbers';
const RECENT_KEY = 'barbershop.recentBarbers';

function readIds(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

const favoriteIds = ref(readIds(FAV_KEY));
const recentIds = ref(readIds(RECENT_KEY));

function persist(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch { /* ignore */ }
}

export function useFavorites() {
  function isFavorite(id) {
    return favoriteIds.value.includes(Number(id));
  }

  function toggleFavorite(id) {
    const num = Number(id);
    if (!Number.isFinite(num)) return false;
    if (favoriteIds.value.includes(num)) {
      favoriteIds.value = favoriteIds.value.filter((x) => x !== num);
      persist(FAV_KEY, favoriteIds.value);
      return false;
    }
    favoriteIds.value = [num, ...favoriteIds.value].slice(0, 30);
    persist(FAV_KEY, favoriteIds.value);
    return true;
  }

  function recordViewed(id) {
    const num = Number(id);
    if (!Number.isFinite(num)) return;
    recentIds.value = [num, ...recentIds.value.filter((x) => x !== num)].slice(0, 6);
    persist(RECENT_KEY, recentIds.value);
  }

  return { favoriteIds, recentIds, isFavorite, toggleFavorite, recordViewed };
}
