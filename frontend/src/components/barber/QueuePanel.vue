<script setup>
import { ref, onBeforeUnmount } from 'vue';
import { barberApi } from '../../api';
import { usePolling } from '../../composables/usePolling';
import { useNotifications } from '../../composables/useNotifications';
import { t, tp } from '../../i18n';
import QueueCard from './QueueCard.vue';
import WalkInModal from './WalkInModal.vue';
import Icon from '../Icon.vue';

const { notifyText } = useNotifications();
const data = ref(null);
const loading = ref(true);
const walkInOpen = ref(false);
const newBookingBanner = ref('');
let seenIds = new Set();
let initialized = false;

async function fetchQueue() {
  try {
    const res = await barberApi.queue({ silent: true });
    const list = res?.queue ?? [];
    if (initialized) {
      const newcomers = list.filter((item) => !seenIds.has(item.id));
      if (newcomers.length) {
        const latest = newcomers[newcomers.length - 1];
        const msg = t('notify.newBookingBody', {
          n: latest.queue_number,
          name: latest.customer?.name || '',
          style: latest.haircut?.name || '',
        });
        newBookingBanner.value = msg;
        notifyText(t('notify.newBookingTitle'), msg);
      }
    }
    seenIds = new Set(list.map((item) => item.id));
    initialized = true;
    data.value = res;
  } finally {
    loading.value = false;
  }
}

const poller = usePolling(fetchQueue, { interval: 4000, immediate: true });
onBeforeUnmount(() => poller.stop());
</script>

<template>
  <div class="space-y-4">
    <div v-if="poller.offline.value" role="status" class="rounded-md bg-amber-100 px-4 py-2.5 text-sm font-medium text-amber-900">
      {{ t('radar.connectionLost') }}
    </div>

    <!-- Real-time text alert banner when a new booking arrives (no sound) -->
    <div
      v-if="newBookingBanner"
      role="status"
      class="flex items-start justify-between gap-3 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200"
    >
      <div class="flex items-start gap-2">
        <Icon name="bell" :size="18" class="mt-0.5 shrink-0 text-emerald-600" />
        <span>{{ newBookingBanner }}</span>
      </div>
      <button type="button" class="text-emerald-800 hover:opacity-75" @click="newBookingBanner = ''">
        <Icon name="x" :size="16" />
      </button>
    </div>

    <!-- Summary strip -->
    <div class="grid grid-cols-3 gap-3">
      <div class="tile p-4 text-center">
        <p class="font-display text-3xl font-bold text-pole-600">{{ data?.summary?.waiting ?? 0 }}</p>
        <p class="mt-0.5 text-xs font-semibold text-ink-600">
          {{ tp('queue.waitingCount', data?.summary?.waiting ?? 0) }}
        </p>
      </div>
      <div class="tile p-4 text-center">
        <p class="font-display text-3xl font-bold text-tide-600">{{ data?.summary?.in_chair ?? 0 }}</p>
        <p class="mt-0.5 text-xs font-semibold text-ink-600">
          {{ t('queue.inChairCount', { n: data?.summary?.in_chair ?? 0 }) }}
        </p>
      </div>
      <div class="tile p-4 text-center">
        <p class="font-display text-3xl font-bold text-emerald-700">{{ data?.summary?.completed ?? 0 }}</p>
        <p class="mt-0.5 text-xs font-semibold text-ink-600">
          {{ t('queue.completedToday', { n: data?.summary?.completed ?? 0 }) }}
        </p>
      </div>
    </div>

    <div class="flex justify-end">
      <button type="button" class="btn btn-primary btn-sm w-full sm:w-auto" @click="walkInOpen = true">
        <Icon name="plus" :size="18" />
        {{ t('walkin.openBtn') }}
      </button>
    </div>

    <div v-if="loading && !data" class="space-y-3">
      <div v-for="i in 2" :key="i" class="tile p-5">
        <div class="skeleton h-20 w-full" />
      </div>
    </div>

    <div v-else-if="!data?.queue?.length" class="tile p-8 text-center">
      <div class="mx-auto grid size-12 place-items-center rounded-full bg-ink-100 text-ink-500">
        <Icon name="coffee" :size="24" />
      </div>
      <h2 class="mt-3 text-xl">{{ t('queue.emptyTitle') }}</h2>
      <p class="mt-1.5 text-sm text-ink-600">{{ t('queue.emptyBody') }}</p>
    </div>

    <div v-else class="space-y-3">
      <QueueCard
        v-for="item in data.queue"
        :key="item.id"
        :booking="item"
        :chair-busy="!!data.chair_busy"
        @updated="poller.trigger()"
      />
    </div>
    <WalkInModal v-model="walkInOpen" @added="poller.trigger()" />
  </div>
</template>
