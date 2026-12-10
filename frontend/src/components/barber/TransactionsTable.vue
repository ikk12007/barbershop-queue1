<script setup>
import { formatMoney, formatTime, formatDay } from '../../utils/format';
import { t } from '../../i18n';

defineProps({
  rows: { type: Array, default: () => [] },
  timezone: { type: String, default: undefined },
  hasMore: Boolean,
  loading: Boolean,
});
const emit = defineEmits(['load-more']);
</script>

<template>
  <div class="tile overflow-hidden">
    <div class="border-b border-ink-100 px-4 py-3.5 sm:px-5">
      <h3 class="text-xl">{{ t('earnings.txTitle') }}</h3>
    </div>

    <div v-if="!rows.length && !loading" class="p-6 text-center text-sm text-ink-500">
      {{ t('earnings.txEmpty') }}
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead class="bg-ink-50 text-xs font-semibold text-ink-600">
          <tr>
            <th class="px-4 py-3">{{ t('earnings.txTime') }}</th>
            <th class="px-3 py-3">{{ t('earnings.txQueue') }}</th>
            <th class="px-3 py-3">{{ t('earnings.txCustomer') }}</th>
            <th class="px-3 py-3">{{ t('earnings.txStyle') }}</th>
            <th class="px-4 py-3 text-right">{{ t('earnings.txPrice') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-ink-100">
          <tr v-for="tx in rows" :key="tx.id" class="hover:bg-ink-50/60">
            <td class="whitespace-nowrap px-4 py-3 text-ink-700">
              <div>{{ formatTime(tx.completed_at, timezone) }}</div>
              <div class="text-xs text-ink-400">{{ formatDay(tx.completed_at, timezone) }}</div>
            </td>
            <td class="whitespace-nowrap px-3 py-3 font-semibold text-ink-900">#{{ tx.queue_number }}</td>
            <td class="px-3 py-3 text-ink-800">{{ tx.customer_name }}</td>
            <td class="px-3 py-3 text-ink-700">{{ tx.haircut_name }}</td>
            <td class="whitespace-nowrap px-4 py-3 text-right font-bold text-ink-900">
              {{ formatMoney(tx.price_charged) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="hasMore" class="border-t border-ink-100 p-4 text-center">
      <button type="button" class="btn btn-secondary btn-sm" :disabled="loading" @click="emit('load-more')">
        {{ loading ? t('common.loading') : t('common.loadMore') }}
      </button>
    </div>
  </div>
</template>
