<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { barberApi } from '../../api';
import { errorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { localDateString } from '../../utils/validators';
import { formatMonth } from '../../utils/format';
import { locale, t, tp } from '../../i18n';
import Icon from '../Icon.vue';

const now = new Date();
const todayStr = localDateString(now);
const baseYear = now.getFullYear();
const baseMonth = now.getMonth();

const monthOffset = ref(0); // 0..12
const serverDays = reactive({}); // { 'YYYY-MM-DD': boolean (true=working, false=day_off) }
const edits = reactive({}); // { 'YYYY-MM-DD': boolean }
const loading = ref(false);
const saving = ref(false);
const errorMsg = ref('');

const viewDate = computed(() => new Date(Date.UTC(baseYear, baseMonth + monthOffset.value, 1)));
const viewYear = computed(() => viewDate.value.getUTCFullYear());
const viewMonth = computed(() => viewDate.value.getUTCMonth());

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

const weekdayHeaders = computed(() => {
  // 2024-01-01 is a Monday
  const fmt = new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' });
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 1 + i))));
});

const calendarCells = computed(() => {
  const y = viewYear.value;
  const m = viewMonth.value;
  const firstDow = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells = Array.from({ length: firstDow }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    const date = ymd(y, m, d);
    cells.push({ day: d, date, isPast: date < todayStr, isToday: date === todayStr });
  }
  return cells;
});

function isAvailable(date) {
  if (edits[date] !== undefined) return edits[date];
  if (serverDays[date] !== undefined) return serverDays[date];
  return true;
}

const pendingDiff = computed(() =>
  Object.entries(edits)
    .filter(([date, val]) => val !== (serverDays[date] ?? true))
    .map(([date, is_available]) => ({ date, is_available }))
    .sort((a, b) => a.date.localeCompare(b.date)),
);

function toggleDay(cell) {
  if (!cell || cell.isPast) return;
  const next = !isAvailable(cell.date);
  const orig = serverDays[cell.date] ?? true;
  if (next === orig) delete edits[cell.date];
  else edits[cell.date] = next;
}

async function loadMonth() {
  loading.value = true;
  errorMsg.value = '';
  const y = viewYear.value;
  const m = viewMonth.value;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  try {
    const rows = await barberApi.schedule({ from: ymd(y, m, 1), to: ymd(y, m, lastDay) }, { silent: true });
    for (const r of rows ?? []) {
      const key = String(r.day_off_date || r.date).slice(0, 10);
      serverDays[key] = Boolean(r.is_available);
    }
  } catch (err) {
    errorMsg.value = errorText(err);
  } finally {
    loading.value = false;
  }
}

async function saveChanges() {
  const diff = pendingDiff.value;
  if (!diff.length) return;
  saving.value = true;
  errorMsg.value = '';
  try {
    for (let i = 0; i < diff.length; i += 62) {
      await barberApi.saveSchedule(diff.slice(i, i + 62), { silent: true });
    }
    for (const item of diff) {
      serverDays[item.date] = item.is_available;
      delete edits[item.date];
    }
    toast.success(t('calendar.savedToast'));
  } catch (err) {
    errorMsg.value = errorText(err);
  } finally {
    saving.value = false;
  }
}

watch(monthOffset, loadMonth);
onMounted(loadMonth);
</script>

<template>
  <div class="tile p-4 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-2xl">{{ t('calendar.title') }}</h2>
        <p class="mt-1 text-sm text-ink-600">{{ t('calendar.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :disabled="monthOffset <= 0"
          :aria-label="t('calendar.prevMonth')"
          @click="monthOffset -= 1"
        >
          <Icon name="chevron-left" :size="18" />
        </button>
        <span class="min-w-36 text-center font-display text-lg font-bold">
          {{ formatMonth(viewYear, viewMonth) }}
        </span>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :disabled="monthOffset >= 12"
          :aria-label="t('calendar.nextMonth')"
          @click="monthOffset += 1"
        >
          <Icon name="chevron-right" :size="18" />
        </button>
      </div>
    </div>

    <div
      v-if="errorMsg"
      role="alert"
      class="mt-4 flex items-start gap-2 rounded-md bg-pole-100 px-4 py-3 text-sm font-medium text-pole-600"
    >
      <Icon name="alert" :size="18" class="mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <div class="mt-5 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-ink-500">
      <div v-for="w in weekdayHeaders" :key="w" class="py-1">{{ w }}</div>
    </div>

    <div class="mt-1 grid grid-cols-7 gap-1.5">
      <template v-for="(cell, idx) in calendarCells" :key="idx">
        <div v-if="!cell" class="h-12" />
        <button
          v-else
          type="button"
          :data-date="cell.date"
          :disabled="cell.isPast || loading"
          :aria-pressed="!isAvailable(cell.date)"
          class="relative flex h-12 flex-col items-center justify-center rounded-md text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
          :class="[
            !isAvailable(cell.date)
              ? 'bg-pole-500 text-white hover:bg-pole-600'
              : 'bg-ink-50 text-ink-900 ring-1 ring-ink-200 hover:bg-ink-100',
            cell.isToday ? 'ring-2 ring-tide-500 ring-offset-1' : '',
          ]"
          @click="toggleDay(cell)"
        >
          <span>{{ cell.day }}</span>
          <span v-if="!isAvailable(cell.date)" class="text-[10px] leading-none">{{ t('calendar.dayOff') }}</span>
        </button>
      </template>
    </div>

    <div class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
      <div class="flex items-center gap-4 text-xs text-ink-600">
        <span class="inline-flex items-center gap-1.5">
          <span class="size-3 rounded bg-ink-50 ring-1 ring-ink-300" />
          {{ t('calendar.working') }}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <span class="size-3 rounded bg-pole-500" />
          {{ t('calendar.dayOff') }}
        </span>
      </div>

      <div class="flex items-center gap-3">
        <span class="text-sm font-medium text-ink-600">
          {{ pendingDiff.length ? tp('calendar.unsaved', pendingDiff.length) : t('calendar.noChanges') }}
        </span>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          :disabled="!pendingDiff.length || saving"
          @click="saveChanges"
        >
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
    </div>
  </div>
</template>
