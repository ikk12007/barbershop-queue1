<script setup>
import { ref, computed, onMounted } from 'vue';
import { customerApi } from '../../api';
import { formatMoney } from '../../utils/format';
import { STATUS_LABEL } from '../../utils/status';
import { t } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import ReportBarberModal from './ReportBarberModal.vue';
import Icon from '../Icon.vue';

const emit = defineEmits(['rebook']);

const loading = ref(true);
const myReports = ref([]);
const reportTarget = ref(null);
const reportOpen = ref(false);
function openReport(b) { reportTarget.value = b; reportOpen.value = true; }
const bookings = ref([]);
const loyalty = ref({
  completed_count: 0,
  reviews_count: 0,
  stamps: 0,
  cycle_size: 5,
  rewards_earned: 0,
  discount_baht: 50,
});

const progressPct = computed(() =>
  Math.min(100, Math.round(((loyalty.value.stamps || 0) / (loyalty.value.cycle_size || 5)) * 100)),
);

const customerRank = computed(() => {
  const n = loyalty.value.completed_count || 0;
  if (n >= 10) return 'legend';
  if (n >= 5) return 'vip';
  if (n >= 3) return 'regular';
  if (n >= 1) return 'member';
  return 'newcomer';
});

const badges = computed(() => {
  const cuts = loyalty.value.completed_count || 0;
  const revs = loyalty.value.reviews_count || 0;
  return [
    { id: 'first', icon: 'scissors', titleKey: 'ach.firstCut', descKey: 'ach.firstCutDesc', unlocked: cuts >= 1, current: Math.min(cuts, 1), target: 1 },
    { id: 'regular', icon: 'award', titleKey: 'ach.regular', descKey: 'ach.regularDesc', unlocked: cuts >= 3, current: Math.min(cuts, 3), target: 3 },
    { id: 'vip', icon: 'gift', titleKey: 'ach.vip', descKey: 'ach.vipDesc', unlocked: cuts >= 5, current: Math.min(cuts, 5), target: 5 },
    { id: 'legend', icon: 'sparkles', titleKey: 'ach.legend', descKey: 'ach.legendDesc', unlocked: cuts >= 10, current: Math.min(cuts, 10), target: 10 },
    { id: 'reviewer', icon: 'star', titleKey: 'ach.reviewer', descKey: 'ach.reviewerDesc', unlocked: revs >= 1, current: Math.min(revs, 1), target: 1 },
  ];
});

const unlockedCount = computed(() => badges.value.filter((b) => b.unlocked).length);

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
    <!-- Loyalty Stamp Card + Progress Bar -->
    <div class="tile overflow-hidden">
      <div class="pole-stripe h-1.5" aria-hidden="true" />
      <div class="p-5 sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="grid size-11 shrink-0 place-items-center rounded-full bg-pole-100 text-pole-600">
              <Icon name="gift" :size="22" />
            </span>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-xl">{{ t('loyalty.title') }}</h2>
                <span class="rounded-full bg-tide-100 px-2.5 py-0.5 text-xs font-bold text-tide-700">
                  {{ t(`ach.rank_${customerRank}`) }}
                </span>
              </div>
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

        <!-- Points Progress Bar -->
        <div class="mt-4">
          <div class="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-600">
            <span>{{ t('ach.progressLabel') }}</span>
            <span class="text-pole-600">{{ loyalty.stamps }}/{{ loyalty.cycle_size }} ({{ progressPct }}%)</span>
          </div>
          <div class="h-3 w-full overflow-hidden rounded-full bg-ink-100 ring-1 ring-ink-200">
            <div
              class="h-full rounded-full bg-gradient-to-r from-tide-600 to-pole-500 transition-all duration-700"
              :style="{ width: `${progressPct}%` }"
            />
          </div>
        </div>

        <div class="mt-4 grid grid-cols-5 gap-2.5 sm:gap-3">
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

    <!-- Achievements & Medals -->
    <div class="tile p-5 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Icon name="award" :size="22" class="text-amber-500" />
          <h2 class="text-xl">{{ t('ach.heading') }}</h2>
        </div>
        <span class="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-900">
          {{ t('ach.unlockedCount', { n: unlockedCount, total: badges.length }) }}
        </span>
      </div>

      <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div
          v-for="b in badges"
          :key="b.id"
          class="flex flex-col items-center rounded-xl p-3.5 text-center ring-1 transition-all"
          :class="
            b.unlocked
              ? 'bg-amber-50/70 ring-amber-300 dark:bg-amber-950/30 dark:ring-amber-700'
              : 'bg-ink-50 opacity-65 ring-ink-200 dark:bg-ink-800/50 dark:ring-ink-700'
          "
        >
          <span
            class="grid size-12 place-items-center rounded-full"
            :class="b.unlocked ? 'bg-amber-400 text-ink-950 shadow-sm' : 'bg-ink-200 text-ink-500 dark:bg-ink-700'"
          >
            <Icon :name="b.icon" :size="22" />
          </span>
          <p class="mt-2.5 text-sm font-bold text-ink-900">{{ t(b.titleKey) }}</p>
          <p class="mt-0.5 text-xs text-ink-600">{{ t(b.descKey) }}</p>
          <span
            class="mt-2 rounded-full px-2 py-0.5 text-[11px] font-bold"
            :class="b.unlocked ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-500'"
          >
            {{ b.unlocked ? t('ach.unlockedBadge') : `${b.current}/${b.target}` }}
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

          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <button
              v-if="b.status === 'completed'"
              type="button"
              class="btn btn-dark btn-sm"
              @click="emit('rebook', { barber_id: b.barber_id, haircut_id: b.haircut_id })"
            >
              <Icon name="refresh" :size="15" />
              {{ t('history.rebookBtn') }}
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm text-rose-500 hover:bg-rose-500/10"
              @click="openReport(b)"
            >
              <Icon name="flag" :size="15" />
              {{ t('report.btn') }}
            </button>
          </div>
        </li>
      </ul>
    </div>

    <!-- Submitted Reports & Status -->
    <div v-if="myReports.length" class="tile overflow-hidden">
      <div class="border-b border-ink-100 px-5 py-4">
        <h2 class="text-xl">{{ t('report.myReportsHeading') }}</h2>
      </div>
      <ul class="divide-y divide-ink-100">
        <li v-for="r in myReports" :key="r.id" class="space-y-1.5 px-5 py-4 text-sm">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-500">
                {{ t(`report.reason_${r.reason}`) }}
              </span>
              <span v-if="r.extra_amount != null" class="rounded-full bg-pole-500/20 px-2 py-0.5 text-xs font-bold text-pole-500">
                +{{ formatMoney(r.extra_amount) }}
              </span>
              <span class="font-semibold text-ink-900">{{ r.barber_shop_name || r.barber_name }}</span>
            </div>
            <span class="rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-semibold text-ink-700">
              {{ t(`report.status_${r.status}`) }}
            </span>
          </div>
          <p class="text-ink-600">{{ r.details }}</p>
          <p v-if="r.admin_note" class="rounded-lg bg-pole-500/10 px-3 py-1.5 text-xs text-pole-600 dark:text-pole-400">
            {{ t('report.adminNoteLabel') }}: {{ r.admin_note }}
          </p>
        </li>
      </ul>
    </div>

    <ReportBarberModal
      v-model="reportOpen"
      :barber-id="reportTarget?.barber_id ?? null"
      :barber-name="reportTarget?.barber_name || ''"
      :booking-id="reportTarget?.id ?? null"
      @submitted="load"
    />
  </div>
</template>
