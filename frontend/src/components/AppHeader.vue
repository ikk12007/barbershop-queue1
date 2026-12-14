<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth, homeFor } from '../composables/useAuth';
import { useTheme } from '../composables/useTheme';
import { useNotifications } from '../composables/useNotifications';
import { activeShellTab, selectShellTab } from '../composables/useShellNav';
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

const userInitials = computed(() => {
  const parts = displayName.value.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'BQ';
  return parts.slice(0, 2).map((p) => p[0]).join('').toUpperCase();
});

const roleLabel = computed(() => {
  if (role.value === 'admin') return t('role.admin');
  if (role.value === 'barber') return t('role.barber');
  if (role.value === 'customer') return t('role.customer');
  return '';
});

const sidebarItems = computed(() => {
  if (role.value === 'customer') {
    return [
      { id: 'radar', to: '/radar', icon: 'map-pin', label: t('nav.radar') },
      { id: 'history', to: '/radar', icon: 'award', label: t('history.tabLabel') },
    ];
  }
  if (role.value === 'barber') {
    return [
      { id: 'queue', to: '/barber', icon: 'clock', label: t('barber.tabQueue') },
      { id: 'earnings', to: '/barber', icon: 'chart', label: t('barber.tabEarnings') },
      { id: 'portfolio', to: '/barber', icon: 'scissors', label: t('barber.tabPortfolio') },
      { id: 'schedule', to: '/barber', icon: 'calendar', label: t('barber.tabSchedule') },
    ];
  }
  if (role.value === 'admin') {
    return [
      { id: 'analytics', to: '/admin', icon: 'chart', label: t('admin.tabAnalytics') },
      { id: 'barbers', to: '/admin', icon: 'user', label: t('admin.tabBarbers') },
      { id: 'catalog', to: '/admin', icon: 'scissors', label: t('admin.tabCatalog') },
      { id: 'reports', to: '/admin', icon: 'flag', label: t('admin.tabReports') },
    ];
  }
  return [];
});

watch(() => route.fullPath, () => {
  menuOpen.value = false;
  bellOpen.value = false;
});

function goHome() {
  window.dispatchEvent(new CustomEvent('barbershop:go-home'));
}

function handleNavClick(item) {
  menuOpen.value = false;
  if (route.path !== item.to) {
    router.push(item.to).then(() => selectShellTab(item.id));
  } else {
    selectShellTab(item.id);
    if (item.id === 'radar') goHome();
  }
}

function isItemActive(item) {
  if (route.path !== item.to) return false;
  if (!activeShellTab.value) return sidebarItems.value[0]?.id === item.id;
  return activeShellTab.value === item.id;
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
  <!-- Desktop Luxury Dark Sidebar (Barber Assist style) -->
  <aside
    v-if="isAuthenticated"
    class="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-ink-200 bg-white dark:border-[#1E2638] dark:bg-[#090C14] lg:flex"
  >
    <RouterLink
      :to="homePath"
      class="flex items-center gap-3 px-5 py-5"
      :aria-label="t('nav.homeAria', { name: t('app.name') })"
      @click="goHome"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-pole-500 text-[#090C14] shadow-md shadow-pole-500/20">
        <Icon name="scissors" :size="20" />
      </span>
      <div class="min-w-0">
        <p class="truncate font-display text-xl font-bold tracking-wide text-ink-900 dark:text-white">{{ t('app.name') }}</p>
        <p class="truncate text-xs text-ink-500 dark:text-slate-400">{{ roleLabel }}</p>
      </div>
    </RouterLink>

    <div class="px-5 pb-2 pt-2">
      <p class="text-[11px] font-bold uppercase tracking-widest text-ink-400 dark:text-slate-500">
        {{ t('nav.main') }}
      </p>
    </div>

    <nav class="flex-1 space-y-1 px-3 py-1" :aria-label="t('nav.main')">
      <button
        v-for="item in sidebarItems"
        :key="item.id"
        type="button"
        class="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[15px] font-medium transition-all"
        :class="
          isItemActive(item)
            ? 'border-l-2 border-pole-500 bg-pole-500/12 font-semibold text-pole-600 dark:text-pole-400'
            : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:text-slate-400 dark:hover:bg-[#151B2B] dark:hover:text-white'
        "
        @click="handleNavClick(item)"
      >
        <Icon :name="item.icon" :size="18" />
        <span class="truncate">{{ item.label }}</span>
      </button>
    </nav>

    <div class="border-t border-ink-200 p-4 space-y-2 dark:border-[#1E2638]">
      <RouterLink
        to="/display"
        class="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-ink-600 transition-colors hover:bg-pole-500/12 hover:text-pole-600 dark:text-slate-300 dark:hover:bg-[#151B2B] dark:hover:text-pole-400"
      >
        <Icon name="tv" :size="18" />
        <span>{{ t('nav.tvBoard') }}</span>
      </RouterLink>
      <button
        type="button"
        class="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-ink-600 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
        @click="signOut"
      >
        <Icon name="logout" :size="18" />
        <span>{{ t('nav.signOut') }}</span>
      </button>
    </div>
  </aside>

  <!-- Sleek Top Header Bar -->
  <header
    class="sticky top-0 z-30 border-b border-ink-200/80 bg-white/95 backdrop-blur-md dark:border-[#1E2638] dark:bg-[#0C101B]/95"
    :class="isAuthenticated ? 'lg:pl-64' : ''"
    @keydown.esc="menuOpen = false; bellOpen = false"
  >
    <div class="page flex h-16 items-center gap-2 sm:gap-3">
      <!-- Brand on mobile or when signed out -->
      <RouterLink
        :to="homePath"
        class="flex min-w-0 items-center gap-2.5 font-display text-[20px] font-bold tracking-wide text-ink-900 dark:text-white sm:text-[22px]"
        :class="isAuthenticated ? 'lg:hidden' : ''"
        :aria-label="t('nav.homeAria', { name: t('app.name') })"
        @click="goHome"
      >
        <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-pole-500 text-[#090C14]">
          <Icon name="scissors" :size="19" />
        </span>
        <span class="truncate">{{ t('app.name') }}</span>
      </RouterLink>

      <!-- Desktop subtle role pill on the left of topbar -->
      <div v-if="isAuthenticated" class="hidden items-center gap-2 lg:flex">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-pole-500/12 px-3 py-1 text-xs font-semibold text-pole-600 ring-1 ring-pole-500/25 dark:text-pole-400">
          <span class="size-1.5 rounded-full bg-emerald-500" />
          {{ roleLabel }}
        </span>
      </div>

      <div class="ml-auto flex items-center gap-2">
        <!-- Quick Live TV Queue Board link -->
        <RouterLink
          to="/display"
          class="grid size-10 place-items-center rounded-full bg-ink-100 text-ink-700 ring-1 ring-ink-200 transition-colors hover:bg-ink-200 dark:bg-[#151B2B] dark:text-slate-300 dark:ring-[#232C42] dark:hover:text-pole-400"
          :title="t('nav.tvBoard')"
          :aria-label="t('nav.tvBoard')"
        >
          <Icon name="tv" :size="18" />
        </RouterLink>

        <!-- Notification Bell pill -->
        <div v-if="isAuthenticated" class="relative">
          <button
            type="button"
            class="relative grid size-10 place-items-center rounded-full bg-ink-100 text-ink-700 ring-1 ring-ink-200 transition-colors hover:bg-ink-200 dark:bg-[#151B2B] dark:text-slate-300 dark:ring-[#232C42] dark:hover:text-white"
            :title="t('notify.bellTitle')"
            :aria-label="t('notify.bellTitle')"
            @click="toggleBell"
          >
            <Icon name="bell" :size="18" />
            <span
              v-if="unreadCount > 0"
              class="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-pole-500 px-1 text-[10px] font-bold leading-4 text-[#090C14]"
            >
              {{ unreadCount > 9 ? '9+' : unreadCount }}
            </span>
          </button>

          <div
            v-if="bellOpen"
            class="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl bg-white text-ink-900 shadow-2xl ring-1 ring-ink-200 dark:bg-[#151B2B] dark:text-slate-100 dark:ring-[#26314A]"
          >
            <div class="flex items-center justify-between border-b border-ink-100 px-4 py-3 dark:border-[#232C42]">
              <span class="text-sm font-bold">{{ t('notify.bellTitle') }}</span>
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors"
                :class="soundEnabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-ink-100 text-ink-600 dark:bg-[#1C2438] dark:text-slate-400'"
                @click="toggleSound"
              >
                <Icon :name="soundEnabled ? 'volume' : 'volume-off'" :size="14" />
                {{ soundEnabled ? t('notify.soundOn') : t('notify.soundOff') }}
              </button>
            </div>

            <div v-if="notifSupported && notifPermission !== 'granted'" class="border-b border-ink-100 bg-pole-500/10 px-4 py-2 text-xs dark:border-[#232C42]">
              <button type="button" class="font-semibold text-pole-600 underline dark:text-pole-400" @click="enableNotifications">
                {{ t('notify.enableBtn') }}
              </button>
            </div>

            <div class="max-h-64 overflow-y-auto divide-y divide-ink-100 dark:divide-[#232C42]">
              <p v-if="!alerts.length" class="px-4 py-6 text-center text-xs text-ink-500">
                {{ t('notify.empty') }}
              </p>
              <div v-for="a in alerts" :key="a.id" class="px-4 py-2.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-ink-900 dark:text-white">{{ a.title }}</span>
                  <span class="text-[11px] text-ink-400">{{ a.at }}</span>
                </div>
                <p v-if="a.body" class="mt-0.5 text-ink-600 dark:text-slate-300">{{ a.body }}</p>
              </div>
            </div>

            <div v-if="alerts.length" class="border-t border-ink-100 px-4 py-2 text-right dark:border-[#232C42]">
              <button type="button" class="text-xs font-semibold text-ink-500 hover:text-pole-500" @click="clearAlerts">
                {{ t('notify.clearAll') }}
              </button>
            </div>
          </div>
        </div>

        <!-- Theme Toggle -->
        <button
          type="button"
          class="grid size-10 place-items-center rounded-full bg-ink-100 text-ink-700 ring-1 ring-ink-200 transition-colors hover:bg-ink-200 dark:bg-[#151B2B] dark:text-pole-400 dark:ring-[#232C42] dark:hover:bg-[#1C2438]"
          :title="isDark ? t('theme.light') : t('theme.dark')"
          :aria-label="isDark ? t('theme.light') : t('theme.dark')"
          @click="toggleTheme"
        >
          <Icon :name="isDark ? 'sun' : 'moon'" :size="18" />
        </button>

        <LangSwitch />

        <!-- Gold Avatar Profile Pill (matching Barber Assist RC badge) -->
        <div v-if="isAuthenticated" class="hidden items-center gap-2.5 rounded-full bg-ink-100 py-1 pl-1.5 pr-3.5 ring-1 ring-ink-200 dark:bg-[#151B2B] dark:ring-[#232C42] md:flex">
          <span class="grid size-8 shrink-0 place-items-center rounded-full bg-pole-500 text-xs font-bold text-[#090C14]">
            {{ userInitials }}
          </span>
          <div class="min-w-0 leading-tight">
            <p class="max-w-32 truncate text-xs font-bold text-ink-900 dark:text-white">{{ displayName }}</p>
            <p class="text-[10px] text-ink-500 dark:text-slate-400">{{ roleLabel }}</p>
          </div>
        </div>
        <RouterLink v-else to="/login" class="btn btn-primary btn-sm hidden md:inline-flex">{{ t('nav.signIn') }}</RouterLink>

        <!-- Mobile hamburger -->
        <button
          type="button"
          class="grid size-10 place-items-center rounded-xl bg-ink-100 text-ink-900 ring-1 ring-ink-200 dark:bg-[#151B2B] dark:text-white dark:ring-[#232C42] lg:hidden"
          :aria-expanded="menuOpen"
          aria-controls="mobile-menu"
          :aria-label="t('nav.menu')"
          @click="menuOpen = !menuOpen"
        >
          <Icon :name="menuOpen ? 'x' : 'menu'" :size="20" />
        </button>
      </div>
    </div>

    <!-- Mobile Navigation Drawer -->
    <div v-if="menuOpen" id="mobile-menu" class="border-t border-ink-200 bg-white dark:border-[#1E2638] dark:bg-[#090C14] lg:hidden">
      <nav class="page flex flex-col gap-1 py-3" :aria-label="t('nav.menu')">
        <button
          v-for="item in sidebarItems"
          :key="item.id"
          type="button"
          class="flex items-center gap-3 rounded-xl px-3.5 py-3 text-left text-base font-semibold transition-colors"
          :class="
            isItemActive(item)
              ? 'bg-pole-500/15 text-pole-600 dark:text-pole-400'
              : 'text-ink-700 hover:bg-ink-100 dark:text-slate-300 dark:hover:bg-[#151B2B]'
          "
          @click="handleNavClick(item)"
        >
          <Icon :name="item.icon" :size="18" />
          <span>{{ item.label }}</span>
        </button>
        <template v-if="isAuthenticated">
          <RouterLink
            to="/display"
            class="flex items-center gap-3 rounded-xl px-3.5 py-3 text-left text-base font-semibold text-ink-700 hover:bg-ink-100 dark:text-slate-300 dark:hover:bg-[#151B2B]"
            @click="menuOpen = false"
          >
            <Icon name="tv" :size="18" />
            <span>{{ t('nav.tvBoard') }}</span>
          </RouterLink>
          <div class="my-1 border-t border-ink-200 dark:border-[#1E2638]" />
          <p class="px-3.5 pt-1 text-xs text-ink-400">{{ t('nav.signedInAs', { name: displayName }) }}</p>
          <button
            type="button"
            class="flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-left text-base font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
            @click="signOut"
          >
            <Icon name="logout" :size="18" />
            <span>{{ t('nav.signOut') }}</span>
          </button>
        </template>
        <RouterLink v-else to="/login" class="btn btn-primary mt-2" @click="menuOpen = false">{{ t('nav.signIn') }}</RouterLink>
      </nav>
    </div>
  </header>
</template>
