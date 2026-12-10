<script setup>
import { ref, nextTick, watch, onBeforeUnmount } from 'vue';
import { chatApi } from '../api';
import { useAuth } from '../composables/useAuth';
import { usePolling } from '../composables/usePolling';
import { useNotifications } from '../composables/useNotifications';
import { compressImageFile } from '../utils/imageUpload';
import { toast } from '../composables/useToast';
import { errorText } from '../api/http';
import { t } from '../i18n';
import Icon from './Icon.vue';

const props = defineProps({
  bookingId: { type: [Number, String], required: true },
  partnerName: { type: String, default: '' },
  readonly: Boolean,
});

const { user } = useAuth();
const { notifyText } = useNotifications();

const messages = ref([]);
const loading = ref(true);
const draft = ref('');
const pendingImage = ref('');
const sending = ref(false);
const listEl = ref(null);
const fileInput = ref(null);
let lastMessageId = 0;

function scrollBottom() {
  nextTick(() => {
    if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight;
  });
}

async function fetchMessages() {
  if (!props.bookingId) return;
  try {
    const rows = (await chatApi.list(props.bookingId, { silent: true })) ?? [];
    const prevLast = lastMessageId;
    messages.value = rows;
    if (rows.length) {
      const newest = rows[rows.length - 1];
      lastMessageId = newest.id;
      if (prevLast > 0 && newest.id > prevLast && newest.sender_id !== user.value?.id) {
        notifyText(
          t('chat.newMsgTitle', { name: newest.sender_name || props.partnerName }),
          newest.message || t('chat.sentPhoto'),
        );
      }
      if (newest.id !== prevLast) scrollBottom();
    }
  } finally {
    loading.value = false;
  }
}

const poller = usePolling(fetchMessages, { interval: 4000, immediate: true });
onBeforeUnmount(() => poller.stop());

watch(
  () => props.bookingId,
  () => {
    lastMessageId = 0;
    messages.value = [];
    loading.value = true;
    poller.trigger();
  },
);

async function onPickImage(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    pendingImage.value = await compressImageFile(file, { maxDim: 720, quality: 0.75 });
  } catch {
    toast.warning(t('chat.imageError'));
  }
}

async function send() {
  const text = draft.value.trim();
  if ((!text && !pendingImage.value) || sending.value || props.readonly) return;
  sending.value = true;
  try {
    const created = await chatApi.send(
      props.bookingId,
      { message: text, image_data: pendingImage.value || null },
      { silent: true },
    );
    draft.value = '';
    pendingImage.value = '';
    if (created) {
      messages.value.push(created);
      lastMessageId = created.id;
      scrollBottom();
    }
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    sending.value = false;
  }
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
</script>

<template>
  <div class="rounded-lg bg-ink-50 ring-1 ring-ink-200 dark:bg-ink-800/60 dark:ring-ink-700">
    <div class="flex items-center justify-between border-b border-ink-200 px-4 py-2.5 dark:border-ink-700">
      <div class="flex items-center gap-2">
        <Icon name="message" :size="18" class="text-tide-600" />
        <h3 class="text-base font-bold text-ink-900">{{ t('chat.title') }}</h3>
        <span v-if="partnerName" class="text-xs text-ink-500">· {{ partnerName }}</span>
      </div>
      <span class="text-xs text-ink-500">{{ t('chat.liveBadge') }}</span>
    </div>

    <div ref="listEl" class="max-h-64 space-y-2.5 overflow-y-auto p-3.5">
      <p v-if="loading" class="py-6 text-center text-sm text-ink-500">{{ t('common.loading') }}</p>
      <p v-else-if="!messages.length" class="py-6 text-center text-sm text-ink-500">
        {{ t('chat.empty') }}
      </p>
      <div
        v-for="m in messages"
        :key="m.id"
        class="flex flex-col"
        :class="m.sender_id === user?.id ? 'items-end' : 'items-start'"
      >
        <div
          class="max-w-[82%] rounded-xl px-3.5 py-2 text-sm shadow-xs"
          :class="
            m.sender_id === user?.id
              ? 'bg-tide-600 text-white'
              : 'bg-white text-ink-900 ring-1 ring-ink-200 dark:bg-ink-900 dark:text-ink-100 dark:ring-ink-700'
          "
        >
          <img
            v-if="m.image_data"
            :src="m.image_data"
            :alt="t('chat.photoAlt')"
            class="mb-1.5 max-h-44 rounded-lg object-cover"
          />
          <p v-if="m.message" class="whitespace-pre-wrap break-words">{{ m.message }}</p>
        </div>
        <span class="mt-0.5 px-1 text-[11px] text-ink-500">
          {{ m.sender_name }} · {{ formatTime(m.created_at) }}
        </span>
      </div>
    </div>

    <div v-if="!readonly" class="border-t border-ink-200 p-2.5 dark:border-ink-700">
      <div v-if="pendingImage" class="mb-2 flex items-center gap-2 rounded-md bg-white p-2 ring-1 ring-ink-200 dark:bg-ink-900">
        <img :src="pendingImage" :alt="t('chat.photoAlt')" class="size-12 rounded object-cover" />
        <span class="flex-1 text-xs text-ink-600">{{ t('chat.photoReady') }}</span>
        <button type="button" class="btn btn-ghost btn-sm" @click="pendingImage = ''">
          <Icon name="x" :size="16" />
        </button>
      </div>

      <form class="flex items-center gap-2" @submit.prevent="send">
        <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onPickImage" />
        <button
          type="button"
          class="grid size-11 shrink-0 place-items-center rounded-md bg-white text-ink-600 ring-1 ring-ink-300 hover:bg-ink-100 dark:bg-ink-900 dark:text-ink-200 dark:ring-ink-700"
          :title="t('chat.attachPhoto')"
          :aria-label="t('chat.attachPhoto')"
          @click="fileInput?.click()"
        >
          <Icon name="camera" :size="18" />
        </button>
        <input
          v-model="draft"
          type="text"
          maxlength="500"
          :placeholder="t('chat.placeholder')"
          class="input min-h-11 flex-1 py-2 text-sm"
        />
        <button
          type="submit"
          class="btn btn-dark btn-sm min-h-11 shrink-0 px-3.5"
          :disabled="sending || (!draft.trim() && !pendingImage)"
          :aria-label="t('chat.send')"
        >
          <Icon name="send" :size="17" />
        </button>
      </form>
    </div>
  </div>
</template>
