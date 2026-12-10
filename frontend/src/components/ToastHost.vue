<script setup>
import { useToast } from '../composables/useToast';
import { t } from '../i18n';
import Icon from './Icon.vue';

const { toasts, dismiss } = useToast();

const ICON = { success: 'check-circle', error: 'alert', warning: 'alert', info: 'info' };
const EDGE = {
  success: 'border-emerald-500',
  error: 'border-pole-400',
  warning: 'border-amber-400',
  info: 'border-tide-500',
};
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 top-0 z-[1200] flex flex-col items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+5rem)] sm:items-end sm:px-5"
    aria-live="polite"
  >
    <TransitionGroup name="toast">
      <div
        v-for="item in toasts.items"
        :key="item.id"
        :role="item.kind === 'error' ? 'alert' : 'status'"
        class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border-l-4 bg-ink-900 p-3.5 text-ink-50 shadow-lg shadow-ink-950/30"
        :class="EDGE[item.kind]"
      >
        <Icon :name="ICON[item.kind]" :size="20" class="mt-0.5" />
        <p class="flex-1 text-[15px] leading-snug">{{ item.message }}</p>
        <button
          type="button"
          class="-m-1 grid size-8 place-items-center rounded text-ink-300 hover:bg-ink-700 hover:text-white"
          :aria-label="t('common.dismissNotification')"
          @click="dismiss(item.id)"
        >
          <Icon name="x" :size="18" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
