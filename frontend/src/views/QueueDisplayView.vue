<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { shopApi } from '../api';
import { usePolling } from '../composables/usePolling';
import { formatMinutes } from '../utils/format';
import { STATUS_LABEL } from '../utils/status';
import { t, lang } from '../i18n';
import Icon from '../components/Icon.vue';
import LangSwitch from '../components/LangSwitch.vue';

const board = ref(null);
const loading = ref(true);
const now = ref(new Date());
const voiceEnabled = ref(false);
const isFullscreen = ref(false);
const calloutText = ref('');

let prevServing = new Map(); // barberId -> bookingId
let initialized = false;
let calloutTimer = null;
let clockTimer = null;

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 880]; // pleasant E5 -> A5 chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch { /* audio blocked */ }
}

function speakCallout(chair) {
  if (!chair?.current) return;
  const params = {
    n: chair.current.queue_number,
    name: chair.current.customer_name || '',
    barber: chair.name,
  };
  calloutText.value = t('display.calloutBanner', params);
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => { calloutText.value = ''; }, 10000);

  if (!voiceEnabled.value) return;
  playChime();
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(t('display.calloutSpeech', params));
      utter.lang = lang.value === 'th' ? 'th-TH' : 'en-US';
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    }
  } catch { /* speech unsupported */ }
}

async function fetchBoard() {
  try {
    const res = await shopApi.queueBoard({ silent: true });
    if (res?.chairs) {
      if (initialized) {
        for (const chair of res.chairs) {
          const curId = chair.current?.id ?? null;
          if (curId && prevServing.get(chair.id) !== curId && chair.current?.status === 'cutting') {
            speakCallout(chair);
          }
        }
      }
      prevServing = new Map(res.chairs.map((c) => [c.id, c.current?.id ?? null]));
      initialized = true;
    }
    board.value = res;
  } finally {
    loading.value = false;
  }
}

const poller = usePolling(fetchBoard, { interval: 4000, immediate: true, pauseWhenHidden: false });

const clockTime = computed(() =>
  new Intl.DateTimeFormat(lang.value === 'th' ? 'th-TH' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now.value),
);

const clockDate = computed(() =>
  new Intl.DateTimeFormat(lang.value === 'th' ? 'th-TH' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now.value),
);

const shopUrl = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'));

function toggleVoice() {
  voiceEnabled.value = !voiceEnabled.value;
  if (voiceEnabled.value) playChime();
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch { /* fullscreen denied */ }
}

function onFsChange() {
  isFullscreen.value = !!document.fullscreenElement;
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'B';
}

onMounted(() => {
  clockTimer = setInterval(() => { now.value = new Date(); }, 1000);
  document.addEventListener('fullscreenchange', onFsChange);
});

onBeforeUnmount(() => {
  poller.stop();
  clearInterval(clockTimer);
  clearTimeout(calloutTimer);
  document.removeEventListener('fullscreenchange', onFsChange);
});
</script>

<template>
  <div class="min-h-screen bg-[#090C14] text-slate-100 flex flex-col">
    <!-- Top TV Header Bar -->
    <header class="border-b border-[#1E2638] bg-[#0C101B]/95 px-5 py-4 sm:px-8">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3.5">
          <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-pole-500 text-[#090C14] shadow-lg shadow-pole-500/25">
            <Icon name="scissors" :size="24" />
          </span>
          <div>
            <div class="flex flex-wrap items-center gap-2.5">
              <h1 class="font-display text-2xl font-bold tracking-wide text-white sm:text-3xl">
                {{ board?.shop_name || t('app.name') }}
              </h1>
              <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-400 ring-1 ring-emerald-500/30">
                <span class="size-2 animate-pulse rounded-full bg-emerald-400" />
                {{ t('display.liveBadge') }}
              </span>
            </div>
            <p class="text-xs text-slate-400 sm:text-sm">{{ t('display.title') }} · {{ clockDate }}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <div class="rounded-xl bg-[#151B2B] px-4 py-2 text-right ring-1 ring-[#26314A]">
            <p class="font-display text-2xl font-bold tabular-nums leading-none text-pole-400 sm:text-3xl">
              {{ clockTime }}
            </p>
          </div>

          <button
            type="button"
            class="inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ring-1"
            :class="
              voiceEnabled
                ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40'
                : 'bg-[#151B2B] text-slate-300 ring-[#26314A] hover:text-white'
            "
            @click="toggleVoice"
          >
            <Icon :name="voiceEnabled ? 'volume' : 'volume-off'" :size="16" />
            <span>{{ voiceEnabled ? t('display.voiceOn') : t('display.voiceOff') }}</span>
          </button>

          <button
            type="button"
            class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#151B2B] px-3.5 text-xs font-semibold text-slate-300 ring-1 ring-[#26314A] transition-colors hover:text-white"
            @click="toggleFullscreen"
          >
            <Icon name="maximize" :size="16" />
            <span class="hidden sm:inline">{{ isFullscreen ? t('display.exitFullscreen') : t('display.fullscreen') }}</span>
          </button>

          <LangSwitch />

          <RouterLink
            to="/"
            class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#151B2B] px-3.5 text-xs font-semibold text-slate-200 ring-1 ring-[#26314A] transition-colors hover:bg-[#1E2638]"
          >
            <Icon name="chevron-left" :size="16" />
            <span>{{ t('display.backToApp') }}</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <div class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8">
      <!-- Offline warning -->
      <div
        v-if="poller.offline.value"
        role="status"
        class="flex items-center gap-2 rounded-xl bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-300 ring-1 ring-amber-500/30"
      >
        <Icon name="alert" :size="18" />
        <span>{{ t('radar.connectionLost') }}</span>
      </div>

      <!-- Callout Spotlight Banner -->
      <div
        v-if="calloutText"
        role="status"
        class="flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-pole-500 to-amber-400 px-6 py-4 text-[#090C14] shadow-xl shadow-pole-500/20"
      >
        <div class="flex items-center gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-[#090C14]/15">
            <Icon name="bell" :size="22" />
          </span>
          <p class="font-display text-xl font-bold sm:text-2xl">{{ calloutText }}</p>
        </div>
        <button type="button" class="rounded-lg p-1.5 hover:bg-black/10" @click="calloutText = ''">
          <Icon name="x" :size="20" />
        </button>
      </div>

      <!-- Summary KPI Strip -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div class="rounded-2xl bg-[#121726] p-4 ring-1 ring-[#1E2638]">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ t('display.statServing') }}</p>
          <p class="mt-1 font-display text-4xl font-bold text-pole-400">{{ board?.summary?.in_chair ?? 0 }}</p>
        </div>
        <div class="rounded-2xl bg-[#121726] p-4 ring-1 ring-[#1E2638]">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ t('display.statWaiting') }}</p>
          <p class="mt-1 font-display text-4xl font-bold text-sky-400">{{ board?.summary?.waiting ?? 0 }}</p>
        </div>
        <div class="rounded-2xl bg-[#121726] p-4 ring-1 ring-[#1E2638]">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ t('display.statAvailable') }}</p>
          <p class="mt-1 font-display text-4xl font-bold text-emerald-400">{{ board?.summary?.available_barbers ?? 0 }}</p>
        </div>
        <div class="rounded-2xl bg-[#121726] p-4 ring-1 ring-[#1E2638]">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">{{ t('display.statCompleted') }}</p>
          <p class="mt-1 font-display text-4xl font-bold text-slate-100">{{ board?.summary?.completed_today ?? 0 }}</p>
        </div>
      </div>

      <!-- Loading Skeleton -->
      <div v-if="loading && !board" class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <div v-for="i in 3" :key="i" class="h-72 animate-pulse rounded-3xl bg-[#121726] ring-1 ring-[#1E2638]" />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="!board?.chairs?.length"
        class="rounded-3xl bg-[#121726] p-12 text-center ring-1 ring-[#1E2638]"
      >
        <Icon name="scissors" :size="36" class="mx-auto text-slate-500" />
        <p class="mt-3 text-lg font-semibold text-slate-300">{{ t('display.emptyBarbers') }}</p>
      </div>

      <!-- Barber Chair Live Grid -->
      <div v-else class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="chair in board.chairs"
          :key="chair.id"
          class="flex flex-col overflow-hidden rounded-3xl bg-[#121726] ring-1 transition-all"
          :class="
            chair.current
              ? 'ring-pole-500/60 shadow-lg shadow-pole-500/10'
              : chair.availability === 'available'
                ? 'ring-[#232D45]'
                : 'opacity-70 ring-[#1B2234]'
          "
        >
          <!-- Barber Chair Header -->
          <div class="flex items-center justify-between gap-3 border-b border-[#1E2638] px-5 py-4">
            <div class="flex min-w-0 items-center gap-3">
              <img
                v-if="chair.avatar_url"
                :src="chair.avatar_url"
                :alt="chair.name"
                class="size-12 shrink-0 rounded-full object-cover ring-2 ring-pole-500/40"
              />
              <span
                v-else
                class="grid size-12 shrink-0 place-items-center rounded-full bg-pole-500/15 font-display text-lg font-bold text-pole-400 ring-1 ring-pole-500/30"
              >
                {{ initials(chair.name) }}
              </span>
              <div class="min-w-0">
                <h2 class="truncate font-display text-xl font-bold text-white">{{ chair.name }}</h2>
                <p class="truncate text-xs text-slate-400">
                  {{ chair.shop_name || t('shop.hours', { open: chair.open_time, close: chair.close_time }) }}
                </p>
              </div>
            </div>

            <span
              class="shrink-0 rounded-full px-3 py-1 text-xs font-bold"
              :class="{
                'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40': chair.current?.status === 'almost_done',
                'bg-pole-500/20 text-pole-300 ring-1 ring-pole-400/40': chair.current?.status === 'cutting',
                'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30': !chair.current && chair.availability === 'available',
                'bg-amber-500/15 text-amber-300': !chair.current && chair.availability === 'on_break',
                'bg-slate-700/60 text-slate-400': !chair.current && chair.availability === 'day_off',
              }"
            >
              <template v-if="chair.current">
                {{ STATUS_LABEL[chair.current.status]?.th }} · {{ STATUS_LABEL[chair.current.status]?.en }}
              </template>
              <template v-else-if="chair.availability === 'on_break'">{{ t('radar.onBreak') }}</template>
              <template v-else-if="chair.availability === 'day_off'">{{ t('radar.dayOff') }}</template>
              <template v-else>{{ t('radar.available') }}</template>
            </span>
          </div>

          <!-- NOW SERVING Panel -->
          <div class="flex-1 p-5">
            <div
              v-if="chair.current"
              class="rounded-2xl bg-gradient-to-br from-pole-500/18 via-[#181F33] to-[#141A2C] p-5 ring-1 ring-pole-500/35"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="text-[11px] font-bold uppercase tracking-widest text-pole-400">
                    {{ t('display.nowServing') }}
                  </p>
                  <p class="mt-1 font-display text-6xl font-extrabold leading-none text-white">
                    #{{ chair.current.queue_number }}
                  </p>
                </div>
                <div class="text-right">
                  <p class="text-lg font-bold text-white">{{ chair.current.customer_name }}</p>
                  <p class="mt-0.5 text-sm font-medium text-pole-300">{{ chair.current.haircut_name }}</p>
                  <p class="mt-1 text-xs text-slate-400">{{ formatMinutes(chair.current.duration_minutes) }}</p>
                </div>
              </div>
              <p
                v-if="chair.current.note"
                class="mt-3 flex items-center gap-1.5 rounded-lg bg-[#0C101B]/70 px-3 py-1.5 text-xs text-amber-200 ring-1 ring-amber-400/20"
              >
                <Icon name="note" :size="14" class="text-amber-400" />
                <span class="truncate">{{ chair.current.note }}</span>
              </p>
            </div>

            <div
              v-else
              class="flex min-h-32 flex-col items-center justify-center rounded-2xl border border-dashed border-[#27324B] bg-[#0D1220] p-5 text-center"
            >
              <p class="font-display text-2xl font-bold text-emerald-400">
                {{ chair.availability === 'available' ? t('display.chairIdle') : chair.availability === 'on_break' ? t('radar.onBreak') : t('radar.dayOff') }}
              </p>
              <p v-if="chair.availability === 'available'" class="mt-1 text-sm text-slate-400">
                {{ t('display.chairIdleSub') }}
              </p>
            </div>

            <!-- UP NEXT Queue List -->
            <div class="mt-4">
              <div class="mb-2 flex items-center justify-between text-xs font-semibold text-slate-400">
                <span class="uppercase tracking-wider">{{ t('display.upNext') }} ({{ chair.waiting_count }})</span>
                <span v-if="chair.estimated_wait_minutes > 0" class="text-sky-300">
                  {{ t('radar.estWait', { time: formatMinutes(chair.estimated_wait_minutes) }) }}
                </span>
              </div>

              <div v-if="chair.waiting?.length" class="flex flex-wrap gap-2">
                <div
                  v-for="w in chair.waiting.slice(0, 6)"
                  :key="w.id"
                  class="flex items-center gap-2 rounded-xl bg-[#182035] px-3 py-2 text-sm ring-1 ring-[#26314A]"
                >
                  <span class="font-display text-base font-bold text-pole-400">#{{ w.queue_number }}</span>
                  <span class="max-w-28 truncate font-medium text-slate-200">{{ w.customer_name }}</span>
                </div>
                <span
                  v-if="chair.waiting.length > 6"
                  class="inline-flex items-center rounded-xl bg-[#182035] px-3 py-2 text-xs font-bold text-slate-400"
                >
                  +{{ chair.waiting.length - 6 }}
                </span>
              </div>
              <p v-else class="text-xs text-slate-500">{{ t('display.noWaiting') }}</p>
            </div>
          </div>
        </article>
      </div>

      <!-- Footer Ticker -->
      <footer class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#1E2638] pt-4 text-xs text-slate-400">
        <span class="flex items-center gap-2">
          <Icon name="qr" :size="15" class="text-pole-400" />
          {{ t('display.scanHint') }}
        </span>
        <span class="font-mono text-pole-400">{{ shopUrl }}</span>
      </footer>
    </div>
  </div>
</template>
