<script setup>
import { computed } from 'vue';
import { buildPromptPayPayload, encodeQrMatrix } from '../utils/promptpay';
import { formatMoney } from '../utils/format';
import { t } from '../i18n';
import Icon from './Icon.vue';

const props = defineProps({
  promptpayId: { type: String, default: '0812345678' },
  shopName: { type: String, default: 'Barbershop Queue' },
  amount: { type: [Number, String], default: 0 },
});

const payload = computed(() => buildPromptPayPayload(props.promptpayId, props.amount));
const matrix = computed(() => (payload.value ? encodeQrMatrix(payload.value) : null));
const viewSize = computed(() => (matrix.value ? matrix.value.length + 8 : 37));

const maskedId = computed(() => {
  const d = String(props.promptpayId || '').replace(/[^0-9]/g, '');
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return d;
});
</script>

<template>
  <div class="rounded-lg bg-white p-4 text-center ring-1 ring-ink-200 dark:bg-ink-900 dark:ring-ink-700">
    <div class="flex items-center justify-center gap-2 text-tide-700 dark:text-tide-100">
      <Icon name="qr" :size="20" />
      <p class="font-display text-lg font-bold">{{ t('promptpay.title') }}</p>
    </div>
    <p class="mt-0.5 text-xs text-ink-500">{{ t('promptpay.subtitle') }}</p>

    <div v-if="matrix" class="mx-auto mt-3 inline-block rounded-lg bg-white p-3 ring-1 ring-ink-200">
      <svg
        :viewBox="`0 0 ${viewSize} ${viewSize}`"
        class="size-44 sm:size-48"
        shape-rendering="crispEdges"
        role="img"
        :aria-label="t('promptpay.title')"
      >
        <rect x="0" y="0" :width="viewSize" :height="viewSize" fill="#ffffff" />
        <template v-for="(row, r) in matrix" :key="r">
          <template v-for="(cell, c) in row" :key="c">
            <rect v-if="cell" :x="c + 4" :y="r + 4" width="1" height="1" fill="#0e1a2b" />
          </template>
        </template>
      </svg>
    </div>

    <div class="mt-3 space-y-0.5">
      <p class="text-xl font-bold text-ink-900">{{ formatMoney(amount) }}</p>
      <p class="text-xs font-medium text-ink-600">{{ shopName }} · {{ maskedId }}</p>
    </div>
  </div>
</template>
