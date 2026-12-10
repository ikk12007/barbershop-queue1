<script setup>
import BaseModal from './BaseModal.vue';
import { t } from '../i18n';

defineProps({
  modelValue: Boolean,
  title: { type: String, required: true },
  message: { type: String, default: '' },
  confirmLabel: { type: String, default: '' },
  cancelLabel: { type: String, default: '' },
  tone: { type: String, default: 'danger' }, // 'danger' | 'primary'
  loading: Boolean,
});
const emit = defineEmits(['update:modelValue', 'confirm']);
</script>

<template>
  <BaseModal :model-value="modelValue" :title="title" @update:model-value="emit('update:modelValue', $event)">
    <p v-if="message" class="px-5 py-5 text-ink-700">{{ message }}</p>
    <slot />
    <template #footer>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="emit('update:modelValue', false)">
          {{ cancelLabel || t('common.cancel') }}
        </button>
        <button
          type="button"
          class="btn"
          :class="tone === 'danger' ? 'btn-danger' : 'btn-primary'"
          :disabled="loading"
          @click="emit('confirm')"
        >
          {{ loading ? t('common.working') : (confirmLabel || t('common.confirm')) }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>
