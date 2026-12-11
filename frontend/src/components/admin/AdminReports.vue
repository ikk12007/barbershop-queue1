<script setup>
import { ref, computed, onMounted } from 'vue';
import { adminApi } from '../../api';
import { toast } from '../../composables/useToast';
import { t } from '../../i18n';
import { formatMoney, formatDay, formatTime } from '../../utils/format';
import Icon from '../Icon.vue';

const emit = defineEmits(['open-count']);

const reports = ref([]);
const loading = ref(true);
const filterStatus = ref('all');
const notesDraft = ref({});
const savingId = ref(null);

const openCount = computed(() => reports.value.filter((r) => r.status === 'open').length);
const reviewingCount = computed(() => reports.value.filter((r) => r.status === 'reviewing').length);
const resolvedCount = computed(() => reports.value.filter((r) => r.status === 'resolved' || r.status === 'dismissed').length);

const filtered = computed(() => {
  if (filterStatus.value === 'all') return reports.value;
  return reports.value.filter((r) => r.status === filterStatus.value);
});

async function load() {
  loading.value = true;
  try {
    const res = await adminApi.reports();
    reports.value = res.reports || [];
    for (const r of reports.value) {
      notesDraft.value[r.id] = r.admin_note || '';
    }
    emit('open-count', res.open_count ?? 0);
  } finally {
    loading.value = false;
  }
}

async function setStatus(report, status) {
  savingId.value = report.id;
  try {
    const updated = await adminApi.updateReport(report.id, {
      status,
      admin_note: notesDraft.value[report.id] ?? '',
    });
    const idx = reports.value.findIndex((r) => r.id === report.id);
    if (idx >= 0) {
      reports.value[idx] = { ...reports.value[idx], ...updated };
    }
    emit('open-count', reports.value.filter((r) => r.status === 'open' || r.status === 'reviewing').length);
    toast.success(t('report.adminUpdatedToast'));
  } finally {
    savingId.value = null;
  }
}

function statusBadgeClass(status) {
  if (status === 'open') return 'bg-rose-500/15 text-rose-600 ring-1 ring-rose-500/30 dark:text-rose-400';
  if (status === 'reviewing') return 'bg-pole-500/15 text-pole-600 ring-1 ring-pole-500/30 dark:text-pole-400';
  if (status === 'resolved') return 'bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-400';
  return 'bg-ink-100 text-ink-600 dark:bg-[#1C2438] dark:text-slate-400';
}

onMounted(load);
</script>

<template>
  <section class="space-y-5">
    <!-- KPI Row matching Barber Assist Dashboard -->
    <div class="grid gap-4 sm:grid-cols-3">
      <div class="tile p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold text-ink-500">{{ t('report.kpiOpen') }}</p>
          <span class="grid size-9 place-items-center rounded-xl bg-rose-500/15 text-rose-500 ring-1 ring-rose-500/25">
            <Icon name="flag" :size="17" />
          </span>
        </div>
        <p class="mt-2 font-display text-3xl font-bold text-rose-500">{{ openCount }}</p>
      </div>

      <div class="tile p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold text-ink-500">{{ t('report.kpiReviewing') }}</p>
          <span class="grid size-9 place-items-center rounded-xl bg-pole-500/15 text-pole-500 ring-1 ring-pole-500/25">
            <Icon name="clock" :size="17" />
          </span>
        </div>
        <p class="mt-2 font-display text-3xl font-bold text-pole-500">{{ reviewingCount }}</p>
      </div>

      <div class="tile p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold text-ink-500">{{ t('report.kpiResolved') }}</p>
          <span class="grid size-9 place-items-center rounded-xl bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/25">
            <Icon name="check-circle" :size="17" />
          </span>
        </div>
        <p class="mt-2 font-display text-3xl font-bold text-emerald-500">{{ resolvedCount }}</p>
      </div>
    </div>

    <!-- Filter Chips -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-2">
        <button
          v-for="st in ['all', 'open', 'reviewing', 'resolved', 'dismissed']"
          :key="st"
          type="button"
          class="chip"
          :aria-pressed="filterStatus === st"
          @click="filterStatus = st"
        >
          {{ t(`report.status_${st}`) }}
        </button>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="loading" @click="load">
        <Icon name="refresh" :size="15" />
        {{ t('common.refresh') }}
      </button>
    </div>

    <!-- Report Cards -->
    <div v-if="loading" class="space-y-3">
      <div v-for="n in 3" :key="n" class="skeleton h-32" />
    </div>

    <div v-else-if="!filtered.length" class="tile p-8 text-center text-ink-500">
      <Icon name="check-circle" :size="28" class="mx-auto mb-2 text-emerald-500" />
      <p class="font-semibold">{{ t('report.adminEmpty') }}</p>
    </div>

    <div v-else class="space-y-4">
      <article v-for="r in filtered" :key="r.id" class="tile p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                <Icon name="flag" :size="12" />
                {{ t(`report.reason_${r.reason}`) }}
              </span>
              <span
                v-if="r.extra_amount != null"
                class="inline-flex items-center rounded-full bg-pole-500/20 px-2.5 py-0.5 text-xs font-bold text-pole-600 dark:text-pole-400"
              >
                +{{ formatMoney(r.extra_amount) }}
              </span>
              <span class="rounded-full px-2.5 py-0.5 text-xs font-semibold" :class="statusBadgeClass(r.status)">
                {{ t(`report.status_${r.status}`) }}
              </span>
            </div>
            <p class="text-sm text-ink-600">
              {{ t('report.barberLabel') }}: <strong class="text-ink-900 dark:text-white">{{ r.barber_shop_name || r.barber_name }}</strong>
              <span v-if="r.barber_shop_name" class="text-xs text-ink-500">({{ r.barber_name }})</span>
              · {{ t('report.customerLabel') }}: <strong class="text-ink-900 dark:text-white">{{ r.customer_name }}</strong>
              <span v-if="r.queue_number"> · #{{ r.queue_number }}</span>
            </p>
          </div>
          <span class="text-xs text-ink-400">{{ formatDay(r.created_at) }} {{ formatTime(r.created_at) }}</span>
        </div>

        <p class="mt-3 rounded-xl bg-ink-50 p-3.5 text-sm text-ink-800 dark:bg-[#0F1422] dark:text-slate-200">
          {{ r.details }}
        </p>

        <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div class="flex-1">
            <label :for="`note-${r.id}`" class="label text-xs">{{ t('report.adminNoteLabel') }}</label>
            <input
              :id="`note-${r.id}`"
              v-model="notesDraft[r.id]"
              type="text"
              class="input min-h-10 text-sm"
              :placeholder="t('report.adminNotePlaceholder')"
            />
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              :disabled="savingId === r.id"
              @click="setStatus(r, 'reviewing')"
            >
              {{ t('report.status_reviewing') }}
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="savingId === r.id"
              @click="setStatus(r, 'resolved')"
            >
              {{ t('report.status_resolved') }}
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="savingId === r.id"
              @click="setStatus(r, 'dismissed')"
            >
              {{ t('report.status_dismissed') }}
            </button>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
