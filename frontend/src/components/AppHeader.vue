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
const { supported: notifSupported, permission: notifPermission, requestPermission } = useNotifications();
const route = useRoute();
const router = useRouter();
const menuOpen = ref(false);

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

watch(() => route.fullPath, () => { menuOpen.value = false; });

function goHome() {
  window.dispatchEvent(new CustomEvent('barbershop:go-home'));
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
  router.push({ name: 'login' });
}
</script>

<template>
  <header class="sticky top-0 z-40 bg-ink-900 text-ink-50" @keydown.esc="menuOpen = false">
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
        <button
          v-if="isAuthenticated && notifSupported && notifPermission !== 'granted'"
          type="button"
          class="grid size-10 place-items-center rounded-md text-ink-200 hover:bg-ink-800 hover:text-white"
          :title="t('notify.enableBtn')"
          :aria-label="t('notify.enableBtn')"
          @click="enableNotifications"
        >
          <Icon name="bell" :size="19" />
        </button>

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
