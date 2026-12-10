<script setup>
import { ref, watch } from 'vue';
import Icon from './Icon.vue';
import { t } from '../i18n';

const props = defineProps({
  src: { type: String, default: '' },
  alt: { type: String, default: '' },
  imgClass: { type: String, default: 'object-cover' },
  eager: Boolean,
});

// A broken or missing photo falls back to the floor-tile placeholder instead of a broken-image icon.
const failed = ref(false);
watch(() => props.src, () => { failed.value = false; });
</script>

<template>
  <img
    v-if="src && !failed"
    :src="src"
    :alt="alt"
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
    class="size-full"
    :class="imgClass"
    @error="failed = true"
  />
  <div
    v-else
    class="tile-floor grid size-full place-items-center text-ink-400"
    role="img"
    :aria-label="alt ? t('common.noPhotoOf', { alt }) : t('common.noPhoto')"
  >
    <span class="grid size-12 place-items-center rounded-full bg-white/90"><Icon name="scissors" :size="22" /></span>
  </div>
</template>
