<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth, homeFor } from '../composables/useAuth';
import { useTheme } from '../composables/useTheme';
import { useNotifications } from '../composables/useNotifications';
import { toast } from '../composables/useToast';
import { t } from '../i18n';
import Icon from './Icon.vue';
import LangSwitch from './LangSwitch.vue';

const { user, role, isAuthenticated, logout } = useAuth();
const { isDark, toggleTheme } = useTheme();
const {
  supported: notifSupported,
  permission: notifPermission,
  alerts,
  unreadCount,
  soundEnabled,
  toggleSound,
  requestPermission,
  markAllRead,
  clearAlerts,
} = useNotifications();
const route = useRoute();
const router = useRouter();
const menuOpen = ref(false);
const bellOpen = ref(false);

const homePath = computed(() => (isAuthenticated.value ? homeFor(role.value) : '/login'));
const displayName = computed(() => {
  if (!user.value) return '';
  if (user.value.name) return user.value.name;
  return [user.value.first_name, user.value.last_name].filter(Boolean).join(' ') || user.value.gmail || '';
});

const links = computed(() => {
  if (role.value === 'customer') return [{ to: '/radar', label: t('nav.radar') }];
  if (role.value === 'barber') return [{ to: '/barber', label: t('nav.barber') }];
  if (role.value === 'admin') return [{ to: '/admin', label: t('nav.admin') }];
  return [];
});

watch(() => route.fullPath, () => {
  menuOpen.value = false;
  bellOpen.value = false;
});

function goHome() {
  window.dispatchEvent(new CustomEvent('barbershop:go-home'));
}

function toggleBell() {
  bellOpen.value = !bellOpen.value;
  if (bellOpen.value && unreadCount.value > 0) markAllRead();
}

async function enableNotifications() {
  const res = await requestPermission();
  if (res === 'granted') {
    toast.success(t('notify.enabledToast'));
  } else if (res === 'denied') {
    toast.warning(t('notify.deniedToast'));
  }
}

function signOut() {
  logout();
  menuOpen.value = false;
  bellOpen.value = false;
  router.push({ name: 'login' });
}
</script>

<template>
  <header class="sticky top-0 z-40 bg-ink-900 text-ink-50" @keydown.esc="menuOpen = false; bellOpen = false">
    <div class="page flex h-16 items-center gap-2 sm:gap-3">
      <RouterLink
        :to="homePath"
        class="flex min-w-0 items-center gap-2.5 font-display text-[22px] font-bold tracking-wide text-white sm:text-[26px]"
        :aria-label="t('nav.homeAria', { name: t('app.name') })"
        @click="goHome"
      >
        <span class="grid size-9 shrink-0 place-items-center rounded-md bg-white text-ink-900">
          <Icon name="scissors" :size="20" />
        </span>
        <span class="truncate">{{ t('app.name') }}</span>
      </RouterLink>

      <nav v-if="links.length" class="ml-3 hidden items-center gap-1 md:flex" :aria-label="t('nav.main')">
        <RouterLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="rounded-md px-3 py-2 text-[16px] font-medium text-ink-200 hover:bg-ink-800 hover:text-white"
          exact-active-class="bg-ink-800 text-white"
          @click="goHome"
        >
          {{ l.label }}
        </RouterLink>
      </nav>

      <div class="ml-auto flex items-center gap-1.5 sm:gap-2">
        <!-- Notification Bell with badge counter & Sound Effect toggle -->
        <div v-if="isAuthenticated" class="relative">
          <button
            type="button"
            class="relative grid size-10 place-items-center rounded-md text-ink-200 hover:bg-ink-800 hover:text-white"
            :title="t('notify.bellTitle')"
            :aria-label="t('notify.bellTitle')"
            @click="toggleBell"
          >
            <Icon name="bell" :size="19" />
            <span
              v-if="unreadCount > 0"
              class="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-pole-500 px-1 text-[10px] font-bold leading-4 text-white"
            >
              {{ unreadCount > 9 ? '9+' : unreadCount }}
            </span>
          </button>

          <div
            v-if="bellOpen"
            class="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-lg bg-white text-ink-900 shadow-xl ring-1 ring-ink-200 dark:bg-ink-900 dark:text-ink-100 dark:ring-ink-700"
          >
            <div class="flex items-center justify-between border-b border-ink-100 px-3.5 py-2.5 dark:border-ink-800">
              <span class="text-sm font-bold">{{ t('notify.bellTitle') }}</span>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors"
                  :class="soundEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-600'"
                  @click="toggleSound"
                >
                  <Icon :name="soundEnabled ? 'volume' : 'volume-off'" :size="14" />
                  {{ soundEnabled ? t('notify.soundOn') : t('notify.soundOff') }}
                </button>
              </div>
            </div>

            <div v-if="notifSupported && notifPermission !== 'granted'" class="border-b border-ink-100 bg-tide-100/60 px-3.5 py-2 text-xs dark:border-ink-800 dark:bg-ink-800">
              <button type="button" class="font-semibold text-tide-700 underline dark:text-tide-100" @click="enableNotifications">
                {{ t('notify.enableBtn') }}
              </button>
            </div>

            <div class="max-h-64 overflow-y-auto divide-y divide-ink-100 dark:divide-ink-800">
              <p v-if="!alerts.length" class="px-4 py-6 text-center text-xs text-ink-500">
                {{ t('notify.empty') }}
              </p>
              <div v-for="a in alerts" :key="a.id" class="px-3.5 py-2.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-ink-900 dark:text-white">{{ a.title }}</span>
                  <span class="text-[11px] text-ink-400">{{ a.at }}</span>
                </div>
                <p v-if="a.body" class="mt-0.5 text-ink-600 dark:text-ink-300">{{ a.body }}</p>
              </div>
            </div>

            <div v-if="alerts.length" class="border-t border-ink-100 px-3.5 py-2 text-right dark:border-ink-800">
              <button type="button" class="text-xs font-semibold text-ink-500 hover:text-ink-900" @click="clearAlerts">
                {{ t('notify.clearAll') }}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="grid size-10 place-items-center rounded-md text-ink-200 hover:bg-ink-800 hover:text-white"
          :title="isDark ? t('theme.light') : t('theme.dark')"
          :aria-label="isDark ? t('theme.light') : t('theme.dark')"
          @click="toggleTheme"
        >
          <Icon :name="isDark ? 'sun' : 'moon'" :size="19" />
        </button>

        <LangSwitch />

        <div class="hidden items-center gap-2 md:flex">
          <template v-if="isAuthenticated">
            <span class="max-w-40 truncate text-[15px] text-ink-200">{{ displayName }}</span>
            <button type="button" class="btn btn-ondark btn-sm" @click="signOut">
              <Icon name="logout" :size="18" />
              {{ t('nav.signOut') }}
            </button>
          </template>
          <RouterLink v-else to="/login" class="btn btn-ondark btn-sm">{{ t('nav.signIn') }}</RouterLink>
        </div>

        <button
          type="button"
          class="grid size-11 place-items-center rounded-md text-white hover:bg-ink-800 md:hidden"
          :aria-expanded="menuOpen"
          aria-controls="mobile-menu"
          :aria-label="t('nav.menu')"
          @click="menuOpen = !menuOpen"
        >
          <Icon :name="menuOpen ? 'x' : 'menu'" :size="24" />
        </button>
      </div>
    </div>

    <div v-if="menuOpen" id="mobile-menu" class="border-t border-ink-800 md:hidden">
      <nav class="page flex flex-col gap-1 py-3" :aria-label="t('nav.menu')">
        <RouterLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="rounded-md px-3 py-3 text-lg font-medium text-ink-100 hover:bg-ink-800"
          exact-active-class="bg-ink-800 text-white"
          @click="goHome"
        >
          {{ l.label }}
        </RouterLink>
        <template v-if="isAuthenticated">
          <p class="px-3 pt-2 text-sm text-ink-400">{{ t('nav.signedInAs', { name: displayName }) }}</p>
          <button
            type="button"
            class="flex min-h-12 items-center gap-2 rounded-md px-3 py-3 text-left text-lg font-medium text-ink-100 hover:bg-ink-800"
            @click="signOut"
          >
            <Icon name="logout" :size="20" />
            {{ t('nav.signOut') }}
          </button>
        </template>
        <template v-else>
          <RouterLink to="/login" class="rounded-md px-3 py-3 text-lg font-medium text-ink-100 hover:bg-ink-800">
            {{ t('nav.signIn') }}
          </RouterLink>
          <RouterLink to="/register" class="rounded-md px-3 py-3 text-lg font-medium text-ink-100 hover:bg-ink-800">
            {{ t('nav.register') }}
          </RouterLink>
        </template>
      </nav>
    </div>
    <div class="pole-stripe h-1.5" aria-hidden="true" />
  </header>
</template>
