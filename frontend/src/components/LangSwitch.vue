<script setup>
import { useI18n } from '../i18n';

const { lang, setLang, t } = useI18n();
</script>

<template>
  <div
    class="inline-flex rounded-md bg-ink-800 p-0.5 text-sm font-semibold ring-1 ring-ink-700"
    role="group"
    :aria-label="t('nav.langLabel')"
  >
    <button
      type="button"
      class="min-h-9 min-w-10 rounded px-2.5 transition-colors"
      :class="lang === 'th' ? 'bg-white text-ink-900' : 'text-ink-300 hover:text-white'"
      :aria-pressed="lang === 'th'"
      @click="setLang('th')"
    >
      TH
    </button>
    <button
      type="button"
      class="min-h-9 min-w-10 rounded px-2.5 transition-colors"
      :class="lang === 'en' ? 'bg-white text-ink-900' : 'text-ink-300 hover:text-white'"
      :aria-pressed="lang === 'en'"
      @click="setLang('en')"
    >
      EN
    </button>
  </div>
</template>
