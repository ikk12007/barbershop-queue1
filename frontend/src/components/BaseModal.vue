<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import { lockScroll, unlockScroll } from '../utils/scrollLock';
import { t } from '../i18n';

const props = defineProps({
  modelValue: Boolean,
  title: { type: String, default: '' },
  label: { type: String, default: '' },
  size: { type: String, default: 'md' }, // 'md' | 'lg'
});
const emit = defineEmits(['update:modelValue']);

const panel = ref(null);
let returnFocusTo = null;
let locked = false;

const close = () => emit('update:modelValue', false);

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function onKeydown(e) {
  if (e.key === 'Escape') {
    e.stopPropagation();
    close();
    return;
  }
  if (e.key !== 'Tab' || !panel.value) return;
  const items = [...panel.value.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
  if (!items.length) {
    e.preventDefault();
    panel.value.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.value)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      returnFocusTo = document.activeElement;
      if (!locked) { lockScroll(); locked = true; }
      await nextTick();
      panel.value?.focus({ preventScroll: true });
    } else {
      if (locked) { unlockScroll(); locked = false; }
      returnFocusTo?.focus?.({ preventScroll: true });
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (locked) unlockScroll();
});
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div
        v-if="modelValue"
        class="fixed inset-0 z-[1100] flex items-end justify-center md:items-center md:p-6"
        @keydown="onKeydown"
      >
        <div class="absolute inset-0 bg-ink-950/65" aria-hidden="true" @click="close" />
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-label="title || label || undefined"
          tabindex="-1"
          class="sheet-panel relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white outline-none md:rounded-xl"
          :class="size === 'lg' ? 'md:max-w-3xl' : 'md:max-w-lg'"
        >
          <header v-if="title" class="flex items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
            <h2 class="text-2xl">{{ title }}</h2>
            <button
              type="button"
              class="-mr-2 grid size-11 place-items-center rounded-md text-ink-600 hover:bg-ink-100"
              :aria-label="t('common.close')"
              @click="close"
            >
              <Icon name="x" :size="22" />
            </button>
          </header>
          <button
            v-else
            type="button"
            class="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-white/95 text-ink-900 shadow ring-1 ring-ink-200 hover:bg-white"
            :aria-label="t('common.close')"
            @click="close"
          >
            <Icon name="x" :size="22" />
          </button>
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <slot />
          </div>
          <footer
            v-if="$slots.footer"
            class="border-t border-ink-100 bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4"
          >
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
