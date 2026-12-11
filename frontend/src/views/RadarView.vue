<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { customerApi } from '../api';
import { useGeolocation } from '../composables/useGeolocation';
import { usePolling } from '../composables/usePolling';
import { useFavorites } from '../composables/useFavorites';
import { activeShellTab } from '../composables/useShellNav';
import { toast } from '../composables/useToast';
import { haversineMeters, withinRadius } from '../utils/geo';
import { formatMinutes } from '../utils/format';
import { isActive } from '../utils/status';
import { t, tp } from '../i18n';
import RadarMap from '../components/customer/RadarMap.vue';
import BarberList from '../components/customer/BarberList.vue';
import BarberSheet from '../components/customer/BarberSheet.vue';
import FeaturedBarber from '../components/customer/FeaturedBarber.vue';
import QueueTracker from '../components/customer/QueueTracker.vue';
import CustomerHistory from '../components/customer/CustomerHistory.vue';
import HowItWorks from '../components/HowItWorks.vue';
import Icon from '../components/Icon.vue';

const geo = useGeolocation();
const { favoriteIds, recentIds, isFavorite, recordViewed } = useFavorites();

const activeBooking = ref(null);
const hideTracker = ref(false);
const checkingActive = ref(true);
const customerTab = ref('radar'); // 'radar' | 'history'
watch(customerTab, (v) => { activeShellTab.value = v; }, { immediate: true });
function onShellNav(e) {
  const next = e.detail?.tab;
  if (next === 'radar' || next === 'history') {
    customerTab.value = next;
    if (next === 'radar') browsingRadar.value = true;
  }
}

const rawBarbers = ref([]);
const demoPosition = ref(null);
const activePosition = computed(() => demoPosition.value || geo.position.value);

const searchQuery = ref('');
const sortBy = ref('nearest'); // 'nearest' | 'shortest' | 'rating'
const matchedHaircutId = ref(null); // Barber Match filter
const onlyFavorites = ref(false);

function useLoeiDemoLocation() {
  demoPosition.value = { lat: 17.4860, lng: 101.7223, accuracy: 10, at: Date.now() };
  lastFetchPos = null;
  poller.trigger();
}

function onMovePin({ lat, lng }) {
  demoPosition.value = { lat, lng, accuracy: 5, at: Date.now() };
  lastFetchPos = null;
  poller.trigger();
}

function resetToRealGps() {
  demoPosition.value = null;
  lastFetchPos = null;
  poller.trigger();
}

const loadingNearby = ref(false);
const selectedBarber = ref(null);
const presetHaircutId = ref(null);
const sheetOpen = ref(false);
const mobileTab = ref('list'); // 'list' | 'map'
let lastFetchPos = null;

const barbers = computed(() => withinRadius(rawBarbers.value));
const availableBarbersCount = computed(() => barbers.value.filter((b) => b.availability === 'available').length);
const avgWaitMinutes = computed(() => {
  const avail = barbers.value.filter((b) => b.availability === 'available');
  if (!avail.length) return 0;
  const total = avail.reduce((s, b) => s + (Number(b.estimated_wait_minutes) || 0), 0);
  return Math.round(total / avail.length);
});

// Unique haircut services offered by nearby barbers for Barber Match
const matchableServices = computed(() => {
  const map = new Map();
  for (const b of barbers.value) {
    for (const s of b.skills || []) {
      if (!map.has(s.haircut_id)) map.set(s.haircut_id, s);
    }
  }
  return Array.from(map.values()).slice(0, 8);
});

// Recently Viewed barbers that are currently in range
const recentBarbers = computed(() => {
  const byId = new Map(barbers.value.map((b) => [b.id, b]));
  return recentIds.value.map((id) => byId.get(id)).filter(Boolean);
});

const filteredBarbers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  let list = barbers.value;
  if (onlyFavorites.value) {
    list = list.filter((b) => isFavorite(b.id));
  }
  if (matchedHaircutId.value) {
    list = list.filter((b) => (b.skills || []).some((s) => s.haircut_id === Number(matchedHaircutId.value)));
  }
  if (q) {
    list = list.filter((b) => {
      const inName = String(b.name || '').toLowerCase().includes(q) || String(b.shop_name || '').toLowerCase().includes(q);
      const inSkills = (b.skills || []).some((s) => String(s.name || '').toLowerCase().includes(q));
      return inName || inSkills;
    });
  }
  const copy = [...list];
  if (sortBy.value === 'shortest') {
    copy.sort((a, b) => (a.queue_count - b.queue_count) || (a.distance_m - b.distance_m));
  } else if (sortBy.value === 'rating') {
    copy.sort((a, b) => ((b.rating_avg ?? 0) - (a.rating_avg ?? 0)) || (a.distance_m - b.distance_m));
  } else {
    copy.sort((a, b) => a.distance_m - b.distance_m);
  }
  return copy;
});

const lowAccuracy = computed(() => Number(activePosition.value?.accuracy) > 5000);

async function fetchNearby() {
  if (!activePosition.value || (activeBooking.value && !hideTracker.value)) return;
  loadingNearby.value = true;
  try {
    const pos = activePosition.value;
    lastFetchPos = { lat: pos.lat, lng: pos.lng };
    const res = await customerApi.nearby(pos, { silent: true });
    rawBarbers.value = res?.barbers ?? [];
    if (selectedBarber.value) {
      const updated = barbers.value.find((b) => b.id === selectedBarber.value.id);
      if (updated) selectedBarber.value = updated;
    }
  } finally {
    loadingNearby.value = false;
  }
}

const poller = usePolling(fetchNearby, { interval: 5000, immediate: false });

watch(
  () => geo.position.value,
  (pos) => {
    if (!pos || (activeBooking.value && !hideTracker.value)) return;
    if (!lastFetchPos || haversineMeters(lastFetchPos, pos) >= 3) {
      poller.trigger();
    }
  },
);

async function loadActive() {
  checkingActive.value = true;
  try {
    activeBooking.value = await customerApi.active({ silent: true });
  } catch {
    activeBooking.value = null;
  } finally {
    checkingActive.value = false;
  }
}

function selectBarber(barber, haircutId = null) {
  selectedBarber.value = barber;
  presetHaircutId.value = haircutId || matchedHaircutId.value || null;
  recordViewed(barber.id);
  sheetOpen.value = true;
}

function onRebook({ barber_id, haircut_id }) {
  customerTab.value = 'radar';
  const match = barbers.value.find((b) => b.id === barber_id);
  if (match) {
    selectBarber(match, haircut_id);
  } else {
    toast.warning(t('history.barberOfflineToast'));
    if (activePosition.value) poller.trigger();
  }
}

async function onBooked(booking) {
  hideTracker.value = false;
  customerTab.value = 'radar';
  if (booking) {
    activeBooking.value = booking;
  } else {
    await loadActive();
  }
}

function onTrackerDone() {
  activeBooking.value = null;
  hideTracker.value = false;
  if (activePosition.value) poller.trigger();
  else geo.start();
}

function onGoHome() {
  customerTab.value = 'radar';
  if (!activeBooking.value) return;
  if (!isActive(activeBooking.value.status)) {
    onTrackerDone();
  } else {
    hideTracker.value = true;
    if (activePosition.value) poller.trigger();
  }
}

onMounted(async () => {
  window.addEventListener('barbershop:go-home', onGoHome);
  window.addEventListener('barbershop:nav', onShellNav);
  geo.start();
  await loadActive();
  if (!activeBooking.value && geo.position.value) {
    poller.trigger();
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('barbershop:go-home', onGoHome);
  window.removeEventListener('barbershop:nav', onShellNav);
  poller.stop();
  geo.stop();
});
</script>

<template>
  <div class="page py-6 sm:py-8">
    <div v-if="checkingActive" class="mx-auto max-w-xl space-y-4">
      <div class="skeleton h-10 w-60" />
      <div class="skeleton h-64 w-full" />
    </div>

    <!-- Active booking hides the radar and shows the live tracker -->
    <QueueTracker v-else-if="activeBooking && !hideTracker" :initial-booking="activeBooking" @done="onTrackerDone" />

    <!-- Customer home: Radar / History & Loyalty -->
    <section v-else class="space-y-5">
      <div
        v-if="activeBooking && hideTracker"
        class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-tide-100 px-4 py-3 text-sm font-semibold text-tide-700"
      >
        <span>{{ t('tracker.queueNumber', { n: activeBooking.queue_number }) }} · {{ activeBooking.barber?.name }}</span>
        <button type="button" class="btn btn-dark btn-sm" @click="hideTracker = false">
          {{ t('tracker.backToQueue') }}
        </button>
      </div>

      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="text-3xl">{{ customerTab === 'radar' ? t('radar.title') : t('history.pageTitle') }}</h1>
          <p class="mt-1 text-[15px] text-ink-600">
            {{ customerTab === 'radar' ? t('radar.subtitle') : t('history.pageSubtitle') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            class="chip"
            :aria-selected="customerTab === 'radar'"
            :aria-pressed="customerTab === 'radar'"
            @click="customerTab = 'radar'"
          >
            <Icon name="scissors" :size="16" />
            {{ t('nav.radar') }}
          </button>
          <button
            type="button"
            role="tab"
            class="chip"
            :aria-selected="customerTab === 'history'"
            :aria-pressed="customerTab === 'history'"
            @click="customerTab = 'history'"
          >
            <Icon name="award" :size="16" />
            {{ t('history.tabLabel') }}
          </button>
        </div>
      </div>

      <!-- History, Loyalty & Achievements tab -->
      <CustomerHistory v-if="customerTab === 'history'" @rebook="onRebook" />

      <!-- Radar tab -->
      <template v-else>
        <div v-if="geo.status.value === 'active'" class="flex flex-wrap items-center justify-end gap-2 text-sm text-ink-600">
          <span>{{ t('radar.gpsAccuracy', { m: Math.round(activePosition?.accuracy ?? 0) }) }}</span>
          <button
            v-if="demoPosition"
            type="button"
            class="btn btn-secondary btn-sm"
            @click="resetToRealGps"
          >
            {{ t('radar.resetGps') }}
          </button>
          <button type="button" class="btn btn-dark btn-sm" @click="useLoeiDemoLocation">
            {{ t('radar.useDemoLoei') }}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" @click="poller.trigger()">
            <Icon name="refresh" :size="16" />
            {{ t('common.refresh') }}
          </button>
        </div>

        <!-- GPS status panels -->
        <div v-if="geo.status.value === 'asking' || geo.status.value === 'idle'" class="tile p-6 text-center">
          <div class="mx-auto grid size-12 place-items-center rounded-full bg-tide-100 text-tide-600">
            <Icon name="info" :size="24" />
          </div>
          <h2 class="mt-3 text-2xl">{{ t('radar.gpsAskingTitle') }}</h2>
          <p class="mt-2 text-ink-600">{{ t('radar.gpsAskingBody') }}</p>
        </div>

        <div v-else-if="geo.status.value === 'denied'" class="tile p-6 text-center" role="alert">
          <div class="mx-auto grid size-12 place-items-center rounded-full bg-pole-100 text-pole-600">
            <Icon name="alert" :size="24" />
          </div>
          <h2 class="mt-3 text-2xl">{{ t('radar.gpsDeniedTitle') }}</h2>
          <p class="mt-2 text-ink-600">{{ t('radar.gpsDeniedBody') }}</p>
          <button type="button" class="btn btn-primary mt-5" @click="geo.retry()">{{ t('common.retry') }}</button>
        </div>

        <div v-else-if="geo.status.value === 'insecure'" class="tile p-6 text-center" role="alert">
          <div class="mx-auto grid size-12 place-items-center rounded-full bg-amber-100 text-amber-800">
            <Icon name="alert" :size="24" />
          </div>
          <h2 class="mt-3 text-2xl">{{ t('radar.gpsInsecureTitle') }}</h2>
          <p class="mt-2 text-ink-600">{{ t('radar.gpsInsecureBody') }}</p>
        </div>

        <div v-else-if="geo.status.value === 'unavailable' || geo.status.value === 'error'" class="tile p-6 text-center" role="alert">
          <div class="mx-auto grid size-12 place-items-center rounded-full bg-pole-100 text-pole-600">
            <Icon name="alert" :size="24" />
          </div>
          <h2 class="mt-3 text-2xl">{{ t('radar.gpsErrorTitle') }}</h2>
          <p class="mt-2 text-ink-600">{{ t('radar.gpsErrorBody') }}</p>
          <button type="button" class="btn btn-primary mt-5" @click="geo.retry()">{{ t('common.retry') }}</button>
        </div>

        <!-- Active GPS: KPI summary + Barber Match + search/sort + map + list + Featured Barber -->
        <template v-else-if="activePosition">
          <div v-if="poller.offline.value" role="status" class="rounded-md bg-amber-100 px-4 py-2.5 text-sm font-medium text-amber-900">
            {{ t('radar.connectionLost') }}
          </div>

          <div
            v-if="lowAccuracy"
            role="status"
            class="flex items-start gap-2.5 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
          >
            <Icon name="alert" :size="18" class="mt-0.5 text-amber-600" />
            <span>{{ t('radar.gpsLowAccuracy', { m: Math.round(activePosition.accuracy) }) }}</span>
          </div>

          <!-- Summary KPI cards -->
          <div class="grid grid-cols-3 gap-3">
            <div class="tile p-3.5 sm:p-4">
              <p class="text-xs font-semibold text-ink-500">{{ t('radar.statOnline') }}</p>
              <p class="mt-1 font-display text-2xl font-bold text-emerald-600 sm:text-3xl">{{ availableBarbersCount }}</p>
            </div>
            <div class="tile p-3.5 sm:p-4">
              <p class="text-xs font-semibold text-ink-500">{{ t('radar.statAvgWait') }}</p>
              <p class="mt-1 font-display text-2xl font-bold text-tide-600 sm:text-3xl">{{ formatMinutes(avgWaitMinutes) }}</p>
            </div>
            <div class="tile p-3.5 sm:p-4">
              <p class="text-xs font-semibold text-ink-500">{{ t('radar.statTotalInRadius') }}</p>
              <p class="mt-1 font-display text-2xl font-bold text-ink-900 sm:text-3xl">{{ barbers.length }}</p>
            </div>
          </div>

          <!-- Barber Match (recommend barbers by selected service) -->
          <div v-if="matchableServices.length" class="tile p-3.5">
            <div class="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink-600">
              <Icon name="sparkles" :size="15" class="text-pole-500" />
              <span>{{ t('match.heading') }}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                class="chip min-h-8 px-3 text-xs"
                :aria-pressed="!matchedHaircutId"
                @click="matchedHaircutId = null"
              >
                {{ t('match.allStyles') }}
              </button>
              <button
                v-for="s in matchableServices"
                :key="s.haircut_id"
                type="button"
                class="chip min-h-8 px-3 text-xs"
                :aria-pressed="matchedHaircutId === s.haircut_id"
                @click="matchedHaircutId = matchedHaircutId === s.haircut_id ? null : s.haircut_id"
              >
                {{ s.name.split(' (')[0] }}
              </button>
            </div>
          </div>

          <!-- Search, Favorites & Sort bar -->
          <div class="tile flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
            <div class="relative flex-1">
              <Icon name="search" :size="18" class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
              <input
                v-model="searchQuery"
                type="search"
                :placeholder="t('radar.searchPlaceholder')"
                class="input min-h-11 pl-10 text-sm"
              />
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                class="chip min-h-9 px-3 text-xs"
                :aria-pressed="onlyFavorites"
                @click="onlyFavorites = !onlyFavorites"
              >
                <Icon :name="onlyFavorites ? 'heart-filled' : 'heart'" :size="14" :class="onlyFavorites ? 'text-white' : 'text-pole-500'" />
                {{ t('favorite.filterBtn', { n: favoriteIds.length }) }}
              </button>
              <button
                type="button"
                class="chip min-h-9 px-3 text-xs"
                :aria-pressed="sortBy === 'nearest'"
                @click="sortBy = 'nearest'"
              >
                {{ t('radar.sortNearest') }}
              </button>
              <button
                type="button"
                class="chip min-h-9 px-3 text-xs"
                :aria-pressed="sortBy === 'shortest'"
                @click="sortBy = 'shortest'"
              >
                {{ t('radar.sortShortest') }}
              </button>
              <button
                type="button"
                class="chip min-h-9 px-3 text-xs"
                :aria-pressed="sortBy === 'rating'"
                @click="sortBy = 'rating'"
              >
                {{ t('radar.sortRating') }}
              </button>
            </div>
          </div>

          <!-- Recently Viewed strip -->
          <div v-if="recentBarbers.length" class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-semibold text-ink-500">{{ t('recent.heading') }}:</span>
            <button
              v-for="rb in recentBarbers"
              :key="rb.id"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-100 dark:bg-ink-900 dark:text-ink-200 dark:ring-ink-700"
              @click="selectBarber(rb)"
            >
              <span
                class="size-2 rounded-full"
                :class="rb.availability === 'available' ? 'bg-emerald-500' : 'bg-ink-400'"
              />
              {{ rb.shop_name || rb.name }}
            </button>
          </div>

          <div class="flex items-center justify-between gap-3">
            <p class="text-sm font-semibold text-ink-700">{{ tp('radar.barberCount', filteredBarbers.length) }}</p>
            <div class="flex gap-1.5 md:hidden" role="group">
              <button
                type="button"
                class="chip"
                :aria-pressed="mobileTab === 'list'"
                @click="mobileTab = 'list'"
              >
                {{ t('radar.viewList') }}
              </button>
              <button
                type="button"
                class="chip"
                :aria-pressed="mobileTab === 'map'"
                @click="mobileTab = 'map'"
              >
                {{ t('radar.viewMap') }}
              </button>
            </div>
          </div>

          <div class="grid gap-5 md:grid-cols-12">
            <div class="md:col-span-7" :class="mobileTab === 'map' ? 'block' : 'hidden md:block'">
              <RadarMap
                :position="activePosition"
                :barbers="filteredBarbers"
                :selected-id="selectedBarber?.id"
                @select="selectBarber"
                @move-pin="onMovePin"
              />
            </div>
            <div class="md:col-span-5" :class="mobileTab === 'list' ? 'block' : 'hidden md:block'">
              <BarberList
                :barbers="filteredBarbers"
                :selected-id="selectedBarber?.id"
                :matched-haircut-id="matchedHaircutId"
                :loading="loadingNearby"
                @select="selectBarber"
              />
            </div>
          </div>

          <!-- Featured Barber directly below the map -->
          <FeaturedBarber :barbers="barbers" @select="selectBarber" />
        </template>

        <HowItWorks />
      </template>

      <BarberSheet
        v-model="sheetOpen"
        :barber="selectedBarber"
        :position="activePosition"
        :initial-haircut-id="presetHaircutId"
        @booked="onBooked"
        @refresh="poller.trigger()"
      />
    </section>
  </div>
</template>
