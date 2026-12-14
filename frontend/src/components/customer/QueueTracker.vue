<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { customerApi, shopApi } from '../../api';
import { usePolling } from '../../composables/usePolling';
import { useNotifications } from '../../composables/useNotifications';
import { toast } from '../../composables/useToast';
import { STATUS_LABEL, TRACK_STEPS, isActive } from '../../utils/status';
import { formatMoney, formatMinutes } from '../../utils/format';
import { errorText } from '../../api/http';
import { t, tp } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import ConfirmDialog from '../ConfirmDialog.vue';
import BookingChat from '../BookingChat.vue';
import PromptPayQr from '../PromptPayQr.vue';
import ReportBarberModal from './ReportBarberModal.vue';
import { openDirections } from '../../utils/navigation';
import Icon from '../Icon.vue';

const props = defineProps({
  initialBooking: { type: Object, required: true },
});
const emit = defineEmits(['done']);

const { notifyText } = useNotifications();

const booking = ref(props.initialBooking);
const lastId = ref(props.initialBooking?.id ?? null);
const prevStatus = ref(props.initialBooking?.status ?? null);
const statusBanner = ref('');
const shopSettings = ref({ promptpay_id: '0812345678', shop_name: 'Barbershop Queue' });

const confirmOpen = ref(false);
const reportOpen = ref(false);
const cancelling = ref(false);
const reviewRating = ref(5);
const reviewComment = ref('');
const reviewing = ref(false);
const reviewSubmitted = ref(false);
const reviewError = ref('');

onMounted(async () => {
  try {
    const s = await shopApi.settings({ silent: true });
    if (s) shopSettings.value = s;
  } catch { /* fallback default */ }
});

function handleStatusChange(nextBooking) {
  if (!nextBooking) return;
  if (prevStatus.value && nextBooking.status !== prevStatus.value) {
    const key = `notify.status_${nextBooking.status}`;
    const msg = t(key, { n: nextBooking.queue_number, barber: nextBooking.barber?.name || '' });
    statusBanner.value = msg;
    notifyText(t('notify.queueUpdateTitle'), msg);
  }
  prevStatus.value = nextBooking.status;
}

async function submitReview() {
  if (!booking.value?.id || reviewing.value) return;
  reviewing.value = true;
  reviewError.value = '';
  try {
    await customerApi.review(
      booking.value.id,
      { rating: reviewRating.value, comment: reviewComment.value.trim() },
      { silent: true },
    );
    reviewSubmitted.value = true;
    toast.success(t('review.thanksToast'));
  } catch (err) {
    if (err?.code === 'ALREADY_REVIEWED') {
      reviewSubmitted.value = true;
    } else {
      reviewError.value = errorText(err);
    }
  } finally {
    reviewing.value = false;
  }
}

watch(
  () => props.initialBooking,
  (next) => {
    if (next) {
      booking.value = next;
      lastId.value = next.id;
      prevStatus.value = next.status;
    }
  },
);

const currentStepIndex = computed(() => TRACK_STEPS.indexOf(booking.value?.status));
const progressPercent = computed(() => {
  const map = { waiting: 25, cutting: 60, almost_done: 85, completed: 100 };
  return map[booking.value?.status] ?? 0;
});
const active = computed(() => isActive(booking.value?.status));

async function pollActive() {
  if (!active.value) return;
  const fresh = await customerApi.active({ silent: true });
  if (fresh) {
    handleStatusChange(fresh);
    booking.value = fresh;
    lastId.value = fresh.id;
    return;
  }
  if (lastId.value) {
    const finalState = await customerApi.get(lastId.value, { silent: true });
    if (finalState) {
      handleStatusChange(finalState);
      booking.value = finalState;
    }
  }
  poller.stop();
}

const poller = usePolling(pollActive, { interval: 4000, immediate: true });

async function leaveQueue() {
  if (!booking.value?.id) return;
  cancelling.value = true;
  try {
    await customerApi.cancel(booking.value.id);
    confirmOpen.value = false;
    poller.stop();
    toast.info(t('tracker.cancelledToast'));
    emit('done');
  } finally {
    cancelling.value = false;
  }
}
</script>

<template>
  <section class="mx-auto max-w-xl space-y-5">
    <div v-if="poller.offline.value && active" role="status" class="rounded-md bg-amber-100 px-4 py-2.5 text-sm font-medium text-amber-900">
      {{ t('radar.connectionLost') }}
    </div>

    <!-- Real-time text notification banner (no sound) -->
    <div
      v-if="statusBanner"
      role="status"
      class="flex items-start justify-between gap-3 rounded-lg bg-tide-100 px-4 py-3 text-sm font-semibold text-tide-700 ring-1 ring-tide-500/30"
    >
      <div class="flex items-start gap-2">
        <Icon name="bell" :size="18" class="mt-0.5 shrink-0" />
        <span>{{ statusBanner }}</span>
      </div>
      <button type="button" class="text-tide-700 hover:opacity-75" @click="statusBanner = ''">
        <Icon name="x" :size="16" />
      </button>
    </div>

    <div class="tile overflow-hidden">
      <div class="pole-stripe h-2" aria-hidden="true" />
      <div class="p-5 sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-sm font-semibold text-ink-500">{{ t('tracker.title') }}</p>
            <h1 class="mt-1 text-4xl">{{ t('tracker.queueNumber', { n: booking.queue_number }) }}</h1>
          </div>
          <span
            class="rounded-full px-3 py-1 text-sm font-semibold"
            :class="{
              'bg-tide-100 text-tide-700': booking.status === 'waiting',
              'bg-amber-100 text-amber-900': booking.status === 'cutting' || booking.status === 'almost_done',
              'bg-emerald-100 text-emerald-800': booking.status === 'completed',
              'bg-ink-100 text-ink-600': booking.status === 'cancelled',
            }"
          >
            {{ STATUS_LABEL[booking.status]?.th }} · {{ STATUS_LABEL[booking.status]?.en }}
          </span>
        </div>

        <!-- Terminal banners -->
        <div
          v-if="booking.status === 'completed'"
          class="mt-5 rounded-lg bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200"
        >
          <p class="font-display text-xl font-bold">{{ t('tracker.doneTitle') }}</p>
          <p class="mt-1 text-base font-semibold">
            {{ t('tracker.doneAmount', { amount: formatMoney(booking.price_charged) }) }}
          </p>
        </div>

        <div
          v-else-if="booking.status === 'cancelled'"
          class="mt-5 rounded-lg bg-ink-100 p-4 text-ink-800"
        >
          <p class="font-display text-xl font-bold">{{ t('tracker.cancelledTitle') }}</p>
        </div>

        <!-- Animated Queue Progress Bar -->
        <div v-if="booking.status !== 'cancelled'" class="mt-5">
          <div class="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-600">
            <span>{{ t('tracker.progressLabel') }}</span>
            <span class="text-pole-600">{{ progressPercent }}%</span>
          </div>
          <div class="h-3 w-full overflow-hidden rounded-full bg-ink-100 ring-1 ring-ink-200">
            <div
              class="pole-stripe h-full rounded-full transition-all duration-700 ease-out"
              :style="{ width: `${progressPercent}%` }"
            />
          </div>
        </div>

        <!-- 4-step live stepper -->
        <ol v-if="booking.status !== 'cancelled'" class="mt-6 grid grid-cols-4 gap-2" aria-label="Status">
          <li
            v-for="(step, idx) in TRACK_STEPS"
            :key="step"
            class="flex flex-col items-center text-center"
          >
            <span
              class="grid size-9 place-items-center rounded-full text-sm font-bold transition-colors"
              :class="
                idx < currentStepIndex
                  ? 'bg-emerald-600 text-white'
                  : idx === currentStepIndex
                    ? 'bg-pole-500 text-white ring-4 ring-pole-100'
                    : 'bg-ink-100 text-ink-400'
              "
            >
              <Icon v-if="idx < currentStepIndex" name="check" :size="18" />
              <span v-else>{{ idx + 1 }}</span>
            </span>
            <span class="mt-2 text-xs font-semibold leading-tight text-ink-800">
              {{ STATUS_LABEL[step].th }}
            </span>
            <span class="text-[11px] leading-tight text-ink-500">
              {{ STATUS_LABEL[step].en }}
            </span>
          </li>
        </ol>

        <!-- Queue position & wait -->
        <div v-if="active" class="mt-6 grid grid-cols-2 gap-3">
          <div class="rounded-lg bg-ink-50 p-3.5 ring-1 ring-ink-200">
            <p class="text-xs font-semibold text-ink-500">{{ t('sheet.queueCount') }}</p>
            <p class="mt-1 text-lg font-bold text-ink-900">
              <template v-if="booking.status === 'waiting'">
                {{ booking.ahead > 0 ? tp('radar.queuesAhead', booking.ahead) : t('radar.noQueue') }}
              </template>
              <template v-else>{{ t('tracker.inChair') }}</template>
            </p>
          </div>
          <div class="rounded-lg bg-ink-50 p-3.5 ring-1 ring-ink-200">
            <p class="text-xs font-semibold text-ink-500">{{ t('tracker.waitLabel') }}</p>
            <p class="mt-1 text-lg font-bold text-ink-900">
              {{ formatMinutes(booking.estimated_wait_minutes ?? booking.estimated_finish_minutes ?? 0) }}
            </p>
          </div>
        </div>

        <!-- Barber + haircut summary -->
        <div class="mt-6 flex items-center gap-4 rounded-lg bg-ink-50 p-3.5 ring-1 ring-ink-200">
          <div class="size-20 shrink-0 overflow-hidden rounded-md bg-ink-100">
            <SafeImage :src="booking.haircut?.image_url" :alt="booking.haircut?.name || ''" />
          </div>
          <div class="min-w-0 flex-1 space-y-1 text-sm">
            <p class="text-ink-500">
              {{ t('tracker.barberLabel') }}:
              <span class="font-semibold text-ink-900">{{ booking.barber?.name }}</span>
            </p>
            <p class="text-ink-500">
              {{ t('tracker.styleLabel') }}:
              <span class="font-semibold text-ink-900">{{ booking.haircut?.name }}</span>
            </p>
            <p class="text-ink-500">
              {{ t('tracker.priceLabel') }}:
              <span class="font-bold text-ink-900">{{ formatMoney(booking.price_charged) }}</span>
            </p>
            <p v-if="booking.barber?.open_time" class="text-xs text-ink-500">
              {{ t('shop.hours', { open: booking.barber.open_time, close: booking.barber.close_time || '20:00' }) }}
            </p>
            <p
              v-if="booking.note"
              class="mt-1.5 flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:ring-amber-700/40"
            >
              <Icon name="note" :size="14" class="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span><strong>{{ t('note.badge') }}:</strong> {{ booking.note }}</span>
            </p>
          </div>
        </div>

        <!-- Navigate to shop + Report barber quick actions -->
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            v-if="booking.barber?.lat != null && booking.barber?.lng != null"
            type="button"
            class="btn btn-primary btn-sm flex-1"
            @click="openDirections(booking.barber.lat, booking.barber.lng)"
          >
            <Icon name="navigation" :size="16" />
            {{ t('nav.directionsToShop') }}
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm text-rose-500 hover:bg-rose-500/10"
            @click="reportOpen = true"
          >
            <Icon name="flag" :size="16" />
            {{ t('report.btn') }}
          </button>
        </div>

        <!-- PromptPay QR when completed -->
        <div v-if="booking.status === 'completed'" class="mt-5">
          <PromptPayQr
            :promptpay-id="shopSettings.promptpay_id"
            :shop-name="shopSettings.shop_name"
            :amount="booking.price_charged"
          />
        </div>

        <!-- In-App Chat with Barber -->
        <div v-if="booking.status !== 'cancelled'" class="mt-5">
          <BookingChat
            :booking-id="booking.id"
            :partner-name="booking.barber?.name || ''"
            :readonly="!active"
          />
        </div>

        <!-- Post-cut review form -->
        <div
          v-if="booking.status === 'completed'"
          class="mt-5 rounded-lg bg-ink-50 p-4 ring-1 ring-ink-200"
        >
          <p v-if="reviewSubmitted" class="flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <Icon name="check-circle" :size="18" />
            {{ t('review.thanksTitle') }}
          </p>
          <form v-else class="space-y-3" @submit.prevent="submitReview">
            <p class="text-base font-bold text-ink-900">{{ t('review.title') }}</p>
            <div class="flex items-center gap-1.5" role="radiogroup" :aria-label="t('review.ratingLabel')">
              <button
                v-for="star in 5"
                :key="star"
                type="button"
                role="radio"
                :aria-checked="reviewRating === star"
                class="grid size-11 place-items-center rounded-md transition-colors"
                :class="star <= reviewRating ? 'bg-amber-100 text-amber-500' : 'bg-white text-ink-300 ring-1 ring-ink-200'"
                @click="reviewRating = star"
              >
                <Icon name="star" :size="24" />
              </button>
              <span class="ml-2 text-sm font-semibold text-ink-700">{{ reviewRating }}/5</span>
            </div>
            <textarea
              v-model="reviewComment"
              rows="2"
              maxlength="500"
              :placeholder="t('review.commentPlaceholder')"
              class="input min-h-20 py-2.5"
            />
            <p v-if="reviewError" class="field-error">
              <Icon name="alert" :size="16" class="mt-0.5" />
              {{ reviewError }}
            </p>
            <button type="submit" class="btn btn-dark btn-sm w-full" :disabled="reviewing">
              {{ reviewing ? t('common.saving') : t('review.submitBtn') }}
            </button>
          </form>
        </div>

        <!-- Actions -->
        <div class="mt-6">
          <button
            v-if="booking.status === 'waiting'"
            type="button"
            class="btn btn-secondary w-full"
            @click="confirmOpen = true"
          >
            {{ t('tracker.leaveQueue') }}
          </button>
          <button
            v-else-if="!active"
            type="button"
            class="btn btn-primary w-full"
            @click="emit('done')"
          >
            {{ t('tracker.bookAgain') }}
          </button>
        </div>
      </div>
    </div>

    <ConfirmDialog
      v-model="confirmOpen"
      :title="t('tracker.leaveTitle')"
      :message="t('tracker.leaveMessage')"
      :confirm-label="t('tracker.leaveConfirm')"
      :cancel-label="t('tracker.leaveCancel')"
      :loading="cancelling"
      @confirm="leaveQueue"
    />
    <ReportBarberModal
      v-model="reportOpen"
      :barber-id="booking.barber?.id ?? null"
      :barber-name="booking.barber?.shop_name || booking.barber?.name || ''"
      :booking-id="booking.id"
    />
  </section>
</template>
