<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from './components/AppHeader.vue';
import ToastHost from './components/ToastHost.vue';
import ConfettiBurst from './components/ConfettiBurst.vue';
import Icon from './components/Icon.vue';
import { useAuth } from './composables/useAuth';
import { t } from './i18n';

const route = useRoute();
const { isAuthenticated } = useAuth();
const isFullscreenPage = computed(() => !!route.meta?.fullscreen);
const offline = ref(typeof navigator !== 'undefined' ? !navigator.onLine : false);
const onOnline = () => { offline.value = false; };
const onOffline = () => { offline.value = true; };

onMounted(() => {
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
});
onBeforeUnmount(() => {
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
});
</script>

<template>
  <a
    href="#main"
    class="sr-only z-[70] rounded-md bg-white px-4 py-2 font-semibold text-ink-900 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
  >
    {{ t('app.skipToContent') }}
  </a>
  <AppHeader v-if="!isFullscreenPage" />
  <div
    v-if="offline"
    role="status"
    class="flex items-center justify-center gap-2 bg-pole-500 px-4 py-2 text-sm font-semibold text-[#090C14]"
    :class="isAuthenticated && !isFullscreenPage ? 'lg:pl-64' : ''"
  >
    <Icon name="alert" :size="18" />
    <span>{{ t('app.offline') }}</span>
  </div>
  <main
    id="main"
    tabindex="-1"
    class="outline-none"
    :class="isFullscreenPage ? 'min-h-screen' : ['min-h-[calc(100vh-4rem)]', isAuthenticated ? 'lg:pl-64' : '']"
  >
    <RouterView />
  </main>
  <ToastHost />
  <ConfettiBurst />
</template>
