<script setup>
import { ref, computed, onMounted } from 'vue';
import { barberApi } from '../../api';
import { formatMoney, formatNumber, formatRange } from '../../utils/format';
import { t } from '../../i18n';
import BarChart from './BarChart.vue';
import TransactionsTable from './TransactionsTable.vue';
import Icon from '../Icon.vue';

const mode = ref('today'); // 'today' | 'week'
const anchorDate = ref('');
const data = ref(null);
const loadingEarnings = ref(true);

const txRows = ref([]);
const txHasMore = ref(false);
const loadingTx = ref(false);
const TX_LIMIT = 20;

function shiftDate(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

async function loadEarnings(dateStr = '') {
  loadingEarnings.value = true;
  try {
    data.value = await barberApi.earnings(dateStr || undefined);
    anchorDate.value = data.value?.date || dateStr;
  } finally {
    loadingEarnings.value = false;
  }
}

async function loadTransactions(reset = false) {
  loadingTx.value = true;
  try {
    const offset = reset ? 0 : txRows.value.length;
    const res = await barberApi.transactions({ limit: TX_LIMIT, offset });
    txRows.value = reset ? res.rows : [...txRows.value, ...res.rows];
    txHasMore.value = res.hasMore;
  } finally {
    loadingTx.value = false;
  }
}

function stepWeek(delta) {
  if (!anchorDate.value) return;
  loadEarnings(shiftDate(anchorDate.value, delta * 7));
}

const summary = computed(() => {
  if (!data.value) return { revenue: 0, cuts: 0, avg: 0 };
  if (mode.value === 'today') {
    const rev = Number(data.value.today?.revenue) || 0;
    const cuts = Number(data.value.today?.cuts) || 0;
    return { revenue: rev, cuts, avg: cuts ? rev / cuts : 0 };
  }
  return {
    revenue: Number(data.value.week?.revenue) || 0,
    cuts: Number(data.value.week?.cuts) || 0,
    avg: Number(data.value.week?.average_price) || 0,
  };
});

onMounted(() => {
  loadEarnings();
  loadTransactions(true);
});
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex gap-2" role="group">
        <button type="button" class="chip" :aria-pressed="mode === 'today'" @click="mode = 'today'">
          {{ t('earnings.todayTab') }}
        </button>
        <button type="button" class="chip" :aria-pressed="mode === 'week'" @click="mode = 'week'">
          {{ t('earnings.weekTab') }}
        </button>
      </div>

      <div v-if="mode === 'week' && data?.week" class="flex items-center gap-2">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :aria-label="t('earnings.prevWeek')"
          @click="stepWeek(-1)"
        >
          <Icon name="chevron-left" :size="18" />
        </button>
        <span class="text-sm font-semibold text-ink-800">
          {{ formatRange(data.week.start, data.week.end) }}
        </span>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :aria-label="t('earnings.nextWeek')"
          @click="stepWeek(1)"
        >
          <Icon name="chevron-right" :size="18" />
        </button>
      </div>
    </div>

    <!-- Summary cards -->
    <div class="grid grid-cols-3 gap-3">
      <div class="tile p-4">
        <p class="text-xs font-semibold text-ink-500">{{ t('earnings.revenue') }}</p>
        <p class="mt-1 font-display text-2xl font-bold text-ink-900 sm:text-3xl">
          {{ loadingEarnings && !data ? '—' : formatMoney(summary.revenue) }}
        </p>
      </div>
      <div class="tile p-4">
        <p class="text-xs font-semibold text-ink-500">{{ t('earnings.cuts') }}</p>
        <p class="mt-1 font-display text-2xl font-bold text-ink-900 sm:text-3xl">
          {{ loadingEarnings && !data ? '—' : formatNumber(summary.cuts) }}
        </p>
      </div>
      <div class="tile p-4">
        <p class="text-xs font-semibold text-ink-500">{{ t('earnings.avgPrice') }}</p>
        <p class="mt-1 font-display text-2xl font-bold text-ink-900 sm:text-3xl">
          {{ loadingEarnings && !data ? '—' : formatMoney(summary.avg) }}
        </p>
      </div>
    </div>

    <!-- 3% Admin Platform Commission & 97% Net Barber Earnings -->
    <div class="tile flex flex-wrap items-center justify-between gap-3 bg-ink-50/60 p-4 text-sm">
      <div>
        <span class="text-ink-500">{{ t('earnings.adminFee3') }}: </span>
        <strong class="text-pole-600">-{{ formatMoney(Math.round(summary.revenue * 3) / 100) }}</strong>
      </div>
      <div>
        <span class="text-ink-500">{{ t('earnings.netBarber97') }}: </span>
        <strong class="text-emerald-700">{{ formatMoney(Math.round(summary.revenue * 97) / 100) }}</strong>
      </div>
    </div>

    <!-- Weekly chart + style breakdown -->
    <template v-if="mode === 'week' && data?.week">
      <div class="tile p-4 sm:p-5">
        <h3 class="mb-3 text-xl">{{ t('earnings.byDay') }}</h3>
        <BarChart :days="data.week.by_day" :today-date="data.today?.date" />
      </div>

      <div class="tile p-4 sm:p-5">
        <h3 class="mb-3 text-xl">{{ t('earnings.byStyle') }}</h3>
        <p v-if="!data.week.by_style?.length" class="text-sm text-ink-500">{{ t('earnings.noData') }}</p>
        <ul v-else class="divide-y divide-ink-100">
          <li
            v-for="row in data.week.by_style"
            :key="row.haircut_id"
            class="flex items-center justify-between gap-3 py-2.5 text-sm"
          >
            <span class="font-medium text-ink-800">{{ row.name }}</span>
            <span class="shrink-0 text-ink-600">
              {{ formatNumber(row.cuts) }} × · <strong class="text-ink-900">{{ formatMoney(row.revenue) }}</strong>
            </span>
          </li>
        </ul>
      </div>
    </template>

    <TransactionsTable
      :rows="txRows"
      :timezone="data?.timezone"
      :has-more="txHasMore"
      :loading="loadingTx"
      @load-more="loadTransactions(false)"
    />
  </div>
</template>
