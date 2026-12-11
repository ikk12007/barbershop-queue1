<script setup>
import { computed } from 'vue';
import { formatMoney, formatWeekday } from '../../utils/format';
import { t } from '../../i18n';

const props = defineProps({
  days: { type: Array, default: () => [] }, // [{ date, revenue, cuts }]
  todayDate: { type: String, default: '' },
});

const maxRevenue = computed(() => Math.max(0, ...props.days.map((d) => Number(d.revenue) || 0)));

const bars = computed(() => {
  const max = maxRevenue.value;
  const chartH = 120;
  const topPad = 24;
  return props.days.map((d, i) => {
    const rev = Number(d.revenue) || 0;
    const h = max > 0 ? Math.max(rev > 0 ? 4 : 0, Math.round((rev / max) * chartH)) : 0;
    return {
      ...d,
      x: i * 48 + 12,
      y: topPad + (chartH - h),
      h,
      label: formatWeekday(d.date),
      isToday: d.date === props.todayDate,
    };
  });
});
</script>

<template>
  <div>
    <svg
      :viewBox="`0 0 ${Math.max(1, days.length) * 48} 174`"
      class="h-48 w-full"
      role="img"
      :aria-label="t('earnings.chartCaption')"
    >
      <line x1="6" y1="144" :x2="Math.max(1, days.length) * 48 - 6" y2="144" stroke="currentColor" stroke-opacity="0.18" stroke-width="1" />
      <g v-for="bar in bars" :key="bar.date">
        <rect
          :x="bar.x"
          :y="bar.y"
          width="24"
          :height="bar.h"
          rx="4"
          :fill="bar.isToday ? '#F5B727' : '#D99B10'" :fill-opacity="bar.isToday ? '1' : '0.6'"
        />
        <text
          v-if="bar.revenue > 0"
          :x="bar.x + 12"
          :y="bar.y - 6"
          text-anchor="middle"
          font-size="10"
          font-weight="600"
          fill="currentColor" class="text-ink-700 dark:text-slate-300"
        >
          {{ formatMoney(bar.revenue) }}
        </text>
        <text
          :x="bar.x + 12"
          y="162"
          text-anchor="middle"
          font-size="11"
          :font-weight="bar.isToday ? '700' : '500'"
          :fill="bar.isToday ? '#F5B727' : 'currentColor'" class="text-ink-500 dark:text-slate-400"
        >
          {{ bar.label }}
        </text>
      </g>
    </svg>

    <!-- Accessible data table fallback for screen readers -->
    <table class="sr-only">
      <caption>{{ t('earnings.chartCaption') }}</caption>
      <thead>
        <tr>
          <th>{{ t('earnings.txTime') }}</th>
          <th>{{ t('earnings.revenue') }}</th>
          <th>{{ t('earnings.cuts') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in days" :key="d.date">
          <td>{{ d.date }}</td>
          <td>{{ formatMoney(d.revenue) }}</td>
          <td>{{ d.cuts }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
