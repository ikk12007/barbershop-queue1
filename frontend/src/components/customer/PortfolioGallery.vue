<script setup>
import SafeImage from '../SafeImage.vue';
import Icon from '../Icon.vue';
import { formatMoney, formatMinutes } from '../../utils/format';
import { t } from '../../i18n';

defineProps({
  skills: { type: Array, default: () => [] },
  modelValue: { type: [Number, String], default: null },
  disabled: Boolean,
});
const emit = defineEmits(['update:modelValue']);
</script>

<template>
  <div v-if="!skills.length" class="rounded-lg bg-ink-50 p-4 text-center text-sm text-ink-600">
    {{ t('sheet.noStyles') }}
  </div>

  <div v-else class="grid grid-cols-2 gap-3" role="radiogroup" :aria-label="t('sheet.chooseStyle')">
    <button
      v-for="s in skills"
      :key="s.haircut_id"
      type="button"
      role="radio"
      :aria-checked="modelValue === s.haircut_id"
      :disabled="disabled"
      class="flex flex-col overflow-hidden rounded-lg bg-white text-left ring-1 transition-all disabled:opacity-60"
      :class="modelValue === s.haircut_id ? 'ring-2 ring-pole-500 shadow-sm' : 'ring-ink-200 hover:ring-ink-400'"
      @click="emit('update:modelValue', s.haircut_id)"
    >
      <div class="relative aspect-[4/3] w-full overflow-hidden bg-ink-100">
        <SafeImage :src="s.portfolio_image_url || s.image_url" :alt="s.name" />
        <span
          v-if="modelValue === s.haircut_id"
          class="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-pole-500 text-white shadow"
        >
          <Icon name="check" :size="16" />
        </span>
      </div>
      <div class="flex flex-1 flex-col p-3">
        <span class="text-[15px] font-semibold leading-snug text-ink-900">{{ s.name }}</span>
        <div class="mt-auto flex items-center justify-between gap-2 pt-2 text-sm">
          <span class="inline-flex items-center gap-1 text-ink-500">
            <Icon name="clock" :size="14" />
            {{ formatMinutes(s.duration_minutes) }}
          </span>
          <span class="font-bold text-ink-900">{{ formatMoney(s.price) }}</span>
        </div>
      </div>
    </button>
  </div>
</template>
