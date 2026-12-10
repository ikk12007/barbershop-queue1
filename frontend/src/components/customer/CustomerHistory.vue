<script setup>
import { ref, onMounted } from 'vue';
import { customerApi } from '../../api';
import { formatMoney } from '../../utils/format';
import { STATUS_LABEL } from '../../utils/status';
import { t } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import Icon from '../Icon.vue';

const emit = defineEmits(['rebook']);

const loading = ref(true);
const bookings = ref([]);
const loyalty = ref({ completed_count: 0, stamps: 0, cycle_size: 5, rewards_earned: 0, discount_baht: 50 });

async function load() {
  loading.value = true;
  try {
    const res = await customerApi.history({ silent: true });
    bookings.value = res?.bookings ?? [];
    if (res?.loyalty) loyalty.value = res.loyalty;
  } finally {
    loading.value = false;
  }
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

onMounted(load);
defineExpose({ reload: load });
</script>

<template>
  <div class="space-y-5">
    <!-- Loyalty Stamp Card -->
    <div class="tile overflow-hidden">
      <div class="pole-stripe h-1.5" aria-hidden="true" />
      <div class="p-5 sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="grid size-11 shrink-0 place-items-center rounded-full bg-pole-100 text-pole-600">
              <Icon name="gift" :size="22" />
            </span>
            <div>
              <h2 class="text-xl">{{ t('loyalty.title') }}</h2>
              <p class="text-sm text-ink-600">
                {{ t('loyalty.subtitle', { n: loyalty.cycle_size, discount: formatMoney(loyalty.discount_baht) }) }}
              </p>
            </div>
          </div>
          <span
            v-if="loyalty.rewards_earned > 0"
            class="rounded-full bg-emerald-100 px-3.5 py-1 text-sm font-bold text-emerald-800"
          >
            {{ t('loyalty.couponBadge', { n: loyalty.rewards_earned, discount: formatMoney(loyalty.discount_baht) }) }}
          </span>
        </div>

        <div class="mt-5 grid grid-cols-5 gap-2.5 sm:gap-3">
          <div
            v-for="idx in loyalty.cycle_size"
            :key="idx"
            class="flex flex-col items-center justify-center rounded-xl py-3 ring-1 transition-all"
            :class="
              idx <= loyalty.stamps
                ? 'bg-pole-500 text-white ring-pole-600 shadow-xs'
                : 'bg-ink-50 text-ink-400 ring-ink-200 dark:bg-ink-800 dark:ring-ink-700'
            "
          >
            <Icon :name="idx <= loyalty.stamps ? 'check-circle' : 'scissors'" :size="22" />
            <span class="mt-1 text-xs font-bold">#{{ idx }}</span>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-600">
          <span>{{ t('loyalty.totalCuts', { n: loyalty.completed_count }) }}</span>
          <span class="font-semibold text-tide-600">
            {{ t('loyalty.remaining', { n: loyalty.cycle_size - loyalty.stamps }) }}
          </span>
        </div>
      </div>
    </div>

    <!-- History List -->
    <div class="tile overflow-hidden">
      <div class="flex items-center justify-between border-b border-ink-100 px-5 py-4">
        <div class="flex items-center gap-2">
          <Icon name="history" :size="20" class="text-tide-600" />
          <h2 class="text-xl">{{ t('history.title') }}</h2>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" @click="load">
          <Icon name="refresh" :size="15" />
          {{ t('common.refresh') }}
        </button>
      </div>

      <div v-if="loading" class="space-y-3 p-5">
        <div v-for="i in 3" :key="i" class="skeleton h-20 w-full" />
      </div>

      <div v-else-if="!bookings.length" class="p-8 text-center">
        <div class="mx-auto grid size-12 place-items-center rounded-full bg-ink-100 text-ink-500">
          <Icon name="history" :size="22" />
        </div>
        <p class="mt-3 font-semibold text-ink-800">{{ t('history.emptyTitle') }}</p>
        <p class="mt-1 text-sm text-ink-500">{{ t('history.emptyBody') }}</p>
      </div>

      <ul v-else class="divide-y divide-ink-100">
        <li
          v-for="b in bookings"
          :key="b.id"
          class="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
        >
          <div class="flex min-w-0 items-center gap-3.5">
            <div class="size-16 shrink-0 overflow-hidden rounded-lg bg-ink-100">
              <SafeImage :src="b.haircut_image" :alt="b.haircut_name || ''" />
            </div>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-bold text-ink-900">{{ b.haircut_name }}</span>
                <span
                  class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                  :class="b.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-600'"
                >
                  {{ STATUS_LABEL[b.status]?.th }}
                </span>
                <span v-if="b.review_rating" class="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600">
                  <Icon name="star" :size="13" />
                  {{ b.review_rating }}
                </span>
              </div>
              <p class="mt-0.5 text-sm text-ink-600">
                {{ t('tracker.barberLabel') }}: <span class="font-semibold text-ink-800">{{ b.barber_name }}</span>
              </p>
              <p class="text-xs text-ink-500">
                {{ formatDate(b.completed_at || b.created_at) }} · {{ formatMoney(b.price_charged) }}
              </p>
            </div>
          </div>

          <button
            v-if="b.status === 'completed'"
            type="button"
            class="btn btn-dark btn-sm shrink-0"
            @click="emit('rebook', { barber_id: b.barber_id, haircut_id: b.haircut_id })"
          >
            <Icon name="refresh" :size="15" />
            {{ t('history.rebookBtn') }}
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
