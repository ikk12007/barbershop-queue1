<script setup>
import { t } from '../i18n';
import Icon from './Icon.vue';

const steps = [
  { num: '1', icon: 'search', titleKey: 'steps.s1Title', descKey: 'steps.s1Desc' },
  { num: '2', icon: 'message', titleKey: 'steps.s2Title', descKey: 'steps.s2Desc' },
  { num: '3', icon: 'gift', titleKey: 'steps.s3Title', descKey: 'steps.s3Desc' },
];
</script>

<template>
  <section class="tile p-5 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl">{{ t('steps.heading') }}</h2>
        <p class="mt-0.5 text-sm text-ink-600">{{ t('steps.subheading') }}</p>
      </div>
      <span class="rounded-full bg-tide-100 px-3 py-1 text-xs font-semibold text-tide-700">
        {{ t('steps.badge') }}
      </span>
    </div>

    <div class="mt-4 grid gap-3 sm:grid-cols-3">
      <div
        v-for="s in steps"
        :key="s.num"
        class="rounded-lg bg-ink-50 p-4 ring-1 ring-ink-200 dark:bg-ink-800/60 dark:ring-ink-700"
      >
        <div class="flex items-center gap-2.5">
          <span class="grid size-9 shrink-0 place-items-center rounded-full bg-pole-500 font-display text-base font-bold text-white">
            {{ s.num }}
          </span>
          <Icon :name="s.icon" :size="18" class="text-tide-600" />
        </div>
        <h3 class="mt-3 text-base font-bold text-ink-900">{{ t(s.titleKey) }}</h3>
        <p class="mt-1 text-sm text-ink-600">{{ t(s.descKey) }}</p>
      </div>
    </div>
  </section>
</template>
