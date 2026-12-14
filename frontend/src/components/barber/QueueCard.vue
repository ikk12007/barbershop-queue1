<script setup>
import { ref } from 'vue';
import { barberApi } from '../../api';
import { errorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { ACTIONS, STATUS_LABEL } from '../../utils/status';
import { formatMoney, formatMinutes } from '../../utils/format';
import { t } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import ConfirmDialog from '../ConfirmDialog.vue';
import BaseModal from '../BaseModal.vue';
import BookingChat from '../BookingChat.vue';
import Icon from '../Icon.vue';

const props = defineProps({
  booking: { type: Object, required: true },
  chairBusy: Boolean,
});
const emit = defineEmits(['updated']);

const busy = ref(false);
const confirmOpen = ref(false);
const chatOpen = ref(false);

function isActionEnabled(action) {
  if (busy.value) return false;
  if (props.booking.status !== action.from) return false;
  if (action.to === 'cutting' && props.chairBusy) return false;
  return true;
}

function actionClass(action) {
  if (!isActionEnabled(action)) return 'bg-ink-100 text-ink-400 ring-1 ring-inset ring-ink-200';
  if (action.to === 'cutting') return 'bg-tide-600 text-white hover:bg-tide-700';
  if (action.to === 'almost_done') return 'bg-amber-500 text-ink-950 hover:bg-amber-600';
  return 'bg-emerald-600 text-white hover:bg-emerald-700';
}

async function applyStatus(nextStatus) {
  if (busy.value) return;
  busy.value = true;
  try {
    await barberApi.setStatus(props.booking.id, nextStatus, { silent: true });
    toast.success(t('queue.statusUpdated'));
    confirmOpen.value = false;
    emit('updated');
  } catch (err) {
    toast.warning(errorText(err));
    emit('updated');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <article class="tile overflow-hidden p-4 sm:p-5">
    <div class="flex items-start gap-3.5">
      <div class="size-20 shrink-0 overflow-hidden rounded-md bg-ink-100">
        <SafeImage :src="booking.haircut?.image_url" :alt="booking.haircut?.name || ''" />
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="rounded bg-ink-900 px-2.5 py-0.5 font-display text-lg font-bold text-white">
              #{{ booking.queue_number }}
            </span>
            <h3 class="text-xl">{{ booking.customer?.name }}</h3>
            <span
              v-if="booking.is_walk_in"
              class="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-700"
            >
              {{ t('walkin.badge') }}
            </span>
          </div>
          <span
            class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
            :class="{
              'bg-tide-100 text-tide-700': booking.status === 'waiting',
              'bg-amber-100 text-amber-900': booking.status === 'cutting' || booking.status === 'almost_done',
            }"
          >
            {{ STATUS_LABEL[booking.status]?.th }} · {{ STATUS_LABEL[booking.status]?.en }}
          </span>
        </div>

        <p class="mt-1 font-medium text-ink-800">{{ booking.haircut?.name }}</p>
        <div class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
          <span class="inline-flex items-center gap-1">
            <Icon name="clock" :size="14" />
            {{ formatMinutes(booking.haircut?.duration_minutes) }}
          </span>
          <span class="font-bold text-ink-900">{{ formatMoney(booking.price_charged) }}</span>
          <span v-if="booking.status === 'waiting' && booking.estimated_wait_minutes != null">
            {{ t('radar.estWait', { time: formatMinutes(booking.estimated_wait_minutes) }) }}
          </span>
        </div>

        <div
          v-if="booking.note"
          data-testid="booking-note"
          class="mt-2 flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:ring-amber-700/40"
        >
          <Icon name="note" :size="14" class="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span><strong>{{ t('note.badge') }}:</strong> {{ booking.note }}</span>
        </div>
      </div>
    </div>

    <!-- Three one-tap bilingual buttons (min-h-14 = 56px) -->
    <div class="mt-4 grid gap-2.5 sm:grid-cols-3">
      <button
        v-for="action in ACTIONS"
        :key="action.to"
        type="button"
        :data-action="action.to"
        :disabled="!isActionEnabled(action)"
        class="flex min-h-14 w-full flex-col items-center justify-center rounded-md px-4 py-2 text-center font-semibold transition-colors disabled:cursor-not-allowed"
        :class="actionClass(action)"
        @click="applyStatus(action.to)"
      >
        <span class="text-base leading-tight">{{ action.th }} ({{ action.en }})</span>
        <span
          v-if="action.to === 'cutting' && booking.status === 'waiting' && chairBusy"
          class="mt-0.5 text-xs font-normal"
        >
          {{ t('queue.finishCurrentFirst') }}
        </span>
        <span
          v-else-if="action.to === 'completed' && booking.status === 'almost_done'"
          class="mt-0.5 text-xs font-medium opacity-95"
        >
          {{ t('queue.collectAmount', { amount: formatMoney(booking.price_charged) }) }}
        </span>
      </button>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
      <button
        v-if="!booking.is_walk_in"
        type="button"
        class="btn btn-secondary btn-sm"
        @click="chatOpen = true"
      >
        <Icon name="message" :size="16" />
        {{ t('chat.openBarberBtn') }}
      </button>
      <span v-else />

      <button
        type="button"
        class="btn btn-ghost btn-sm text-pole-600 hover:bg-pole-100"
        :disabled="busy"
        @click="confirmOpen = true"
      >
        <Icon name="trash" :size="16" />
        {{ t('queue.removeBtn') }}
      </button>
    </div>

    <BaseModal v-model="chatOpen" :title="`${t('chat.title')} · #${booking.queue_number} ${booking.customer?.name || ''}`" size="md">
      <div class="p-4">
        <BookingChat :booking-id="booking.id" :partner-name="booking.customer?.name || ''" />
      </div>
    </BaseModal>

    <ConfirmDialog
      v-model="confirmOpen"
      :title="t('queue.removeTitle')"
      :message="t('queue.removeMessage', { n: booking.queue_number, name: booking.customer?.name || '' })"
      :confirm-label="t('queue.removeConfirm')"
      :cancel-label="t('queue.removeCancel')"
      :loading="busy"
      @confirm="applyStatus('cancelled')"
    />
  </article>
</template>
