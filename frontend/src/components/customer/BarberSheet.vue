<script setup>
import { ref, computed, watch } from 'vue';
import BaseModal from '../BaseModal.vue';
import PortfolioGallery from './PortfolioGallery.vue';
import Icon from '../Icon.vue';
import ReportBarberModal from './ReportBarberModal.vue';
import { openDirections } from '../../utils/navigation';
import { customerApi } from '../../api';
import { errorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { useFavorites } from '../../composables/useFavorites';
import { formatDistance, formatMinutes, formatMoney } from '../../utils/format';
import { t, tp } from '../../i18n';

const props = defineProps({
  modelValue: Boolean,
  barber: { type: Object, default: null },
  position: { type: Object, default: null },
  initialHaircutId: { type: [Number, String], default: null },
});
const emit = defineEmits(['update:modelValue', 'booked', 'refresh']);

const { isFavorite, toggleFavorite } = useFavorites();
const reportOpen = ref(false);
const selectedHaircutId = ref(null);
const bookingNote = ref('');
const booking = ref(false);
const inlineError = ref('');

const NOTE_PRESETS = ['note.preset1', 'note.preset2', 'note.preset3', 'note.preset4'];

function toggleNotePreset(key) {
  const phrase = t(key);
  const current = bookingNote.value.trim();
  const parts = current ? current.split(/\s*,\s*/).filter(Boolean) : [];
  const idx = parts.indexOf(phrase);
  if (idx >= 0) {
    parts.splice(idx, 1);
  } else {
    parts.push(phrase);
  }
  bookingNote.value = parts.join(', ').slice(0, 200);
}
const reviews = ref([]);
const reviewAvg = ref(null);
const reviewCount = ref(0);

watch(
  () => [props.modelValue, props.barber?.id, props.initialHaircutId],
  async ([open, id, presetHaircut]) => {
    const hasPreset = presetHaircut && (props.barber?.skills ?? []).some((s) => s.haircut_id === Number(presetHaircut));
    selectedHaircutId.value = hasPreset ? Number(presetHaircut) : null;
    bookingNote.value = '';
    inlineError.value = '';
    reviews.value = [];
    reviewAvg.value = props.barber?.rating_avg ?? null;
    reviewCount.value = props.barber?.review_count ?? 0;
    if (open && id) {
      try {
        const res = await customerApi.barberReviews(id, { silent: true });
        reviews.value = res?.reviews ?? [];
        reviewAvg.value = res?.average ?? null;
        reviewCount.value = res?.count ?? 0;
      } catch { /* ignore */ }
    }
  },
);

const isDayOff = computed(() => props.barber?.availability === 'day_off');
const isOnBreak = computed(() => props.barber?.availability === 'on_break');
const isUnavailable = computed(() => isDayOff.value || isOnBreak.value);
const lowAccuracy = computed(() => Number(props.position?.accuracy) > 5000);
const selectedSkill = computed(() =>
  (props.barber?.skills ?? []).find((s) => s.haircut_id === selectedHaircutId.value) ?? null,
);
const canBook = computed(() => !isUnavailable.value && !!selectedHaircutId.value && !!props.position && !booking.value);

function onToggleFav() {
  if (!props.barber) return;
  const added = toggleFavorite(props.barber.id);
  toast.info(added ? t('favorite.added', { name: props.barber.shop_name || props.barber.name }) : t('favorite.removed'));
}

async function submitJoin(retried = false) {
  if (!props.barber || !selectedHaircutId.value || !props.position) return;
  booking.value = true;
  inlineError.value = '';
  try {
    const payload = {
      barber_id: props.barber.id,
      haircut_id: selectedHaircutId.value,
      lat: props.position.lat,
      lng: props.position.lng,
    };
    const trimmedNote = bookingNote.value.trim();
    if (trimmedNote) payload.note = trimmedNote;

    const created = await customerApi.join(payload, { silent: true });
    window.dispatchEvent(new CustomEvent('barbershop:confetti'));
    toast.success(t('sheet.bookedSuccess', { n: created.queue_number }));
    emit('update:modelValue', false);
    emit('booked', created);
  } catch (err) {
    if (err?.code === 'CONCURRENT_UPDATE' && !retried) {
      return submitJoin(true);
    }
    if (err?.code === 'OUT_OF_RANGE') {
      toast.warning(t('sheet.outOfRangeToast'));
      emit('update:modelValue', false);
      emit('refresh');
      return;
    }
    if (err?.code === 'ALREADY_IN_QUEUE') {
      toast.info(errorText(err));
      emit('update:modelValue', false);
      emit('booked', null);
      return;
    }
    if (err?.code === 'BARBER_DAY_OFF' || err?.code === 'BARBER_ON_BREAK' || err?.code === 'BARBER_LOCATION_UNKNOWN') {
      inlineError.value = errorText(err);
      emit('refresh');
      return;
    }
    inlineError.value = errorText(err);
  } finally {
    booking.value = false;
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="barber?.shop_name || barber?.name || ''"
    size="lg"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="barber" class="space-y-5 p-5">
      <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div class="flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-tide-100 px-3 py-1 font-semibold text-tide-700">
            {{ formatDistance(barber.distance_m) }}
          </span>
          <span
            class="rounded-full px-3 py-1 font-semibold"
            :class="{
              'bg-ink-100 text-ink-600': isDayOff,
              'bg-amber-100 text-amber-900': isOnBreak,
              'bg-emerald-100 text-emerald-800': !isUnavailable,
            }"
          >
            {{ isDayOff ? t('radar.dayOff') : isOnBreak ? t('radar.onBreak') : t('radar.available') }}
          </span>
          <span v-if="barber.level" class="inline-flex items-center gap-1 rounded-full bg-tide-100 px-3 py-1 font-semibold text-tide-700">
            <Icon name="award" :size="14" />
            {{ t(`level.${barber.level}`) }}
          </span>
          <span class="inline-flex items-center gap-1 rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">
            <Icon name="clock" :size="14" />
            {{ t('shop.hours', { open: barber.open_time || '09:00', close: barber.close_time || '20:00' }) }}
          </span>
          <span v-if="reviewCount > 0" class="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-700">
            <Icon name="star" :size="15" />
            {{ reviewAvg }} ({{ reviewCount }})
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="barber.lat != null && barber.lng != null"
            type="button"
            class="btn btn-primary btn-sm"
            @click="openDirections(barber.lat, barber.lng, position?.lat, position?.lng)"
          >
            <Icon name="navigation" :size="16" />
            {{ t('nav.directions') }}
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            :class="isFavorite(barber.id) ? 'text-pole-500' : ''"
            @click="onToggleFav"
          >
            <Icon :name="isFavorite(barber.id) ? 'heart-filled' : 'heart'" :size="17" />
            {{ isFavorite(barber.id) ? t('favorite.savedBtn') : t('favorite.saveBtn') }}
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm text-rose-500 hover:bg-rose-500/10"
            @click="reportOpen = true"
          >
            <Icon name="flag" :size="16" />
            {{ t('report.btn') }}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-lg bg-ink-50 p-3 ring-1 ring-ink-200">
          <p class="text-xs font-semibold text-ink-500">{{ t('sheet.queueCount') }}</p>
          <p class="mt-1 text-base font-bold text-ink-900">
            {{ barber.queue_count > 0 ? tp('radar.queuesAhead', barber.queue_count) : t('radar.noQueue') }}
          </p>
        </div>
        <div class="rounded-lg bg-ink-50 p-3 ring-1 ring-ink-200">
          <p class="text-xs font-semibold text-ink-500">{{ t('sheet.waitTime') }}</p>
          <p class="mt-1 text-base font-bold text-ink-900">
            {{ formatMinutes(barber.estimated_wait_minutes) }}
          </p>
        </div>
      </div>

      <div
        v-if="lowAccuracy"
        role="status"
        class="flex items-start gap-2.5 rounded-md bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
      >
        <Icon name="alert" :size="18" class="mt-0.5 text-amber-600" />
        <span>{{ t('radar.gpsLowAccuracy', { m: Math.round(position.accuracy) }) }}</span>
      </div>

      <div
        v-if="isDayOff"
        role="status"
        class="rounded-md bg-ink-100 px-4 py-3 text-sm font-medium text-ink-700"
      >
        {{ t('sheet.dayOffNotice') }}
      </div>
      <div
        v-else-if="isOnBreak"
        role="status"
        class="rounded-md bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200"
      >
        {{ t('sheet.onBreakNotice') }}
      </div>

      <div
        v-if="inlineError"
        role="alert"
        class="flex items-start gap-2.5 rounded-md bg-pole-100 px-4 py-3 text-sm font-medium text-pole-600"
      >
        <Icon name="alert" :size="18" class="mt-0.5" />
        <span>{{ inlineError }}</span>
      </div>

      <div>
        <h3 class="mb-3 text-lg">{{ t('sheet.chooseStyle') }}</h3>
        <PortfolioGallery
          v-model="selectedHaircutId"
          :skills="barber.skills"
          :disabled="isUnavailable || booking"
        />
      </div>

      <!-- Optional Special Haircut Note + 1-tap quick chips -->
      <div v-if="!isUnavailable" class="space-y-2.5 border-t border-ink-100 pt-4">
        <div class="flex items-center justify-between gap-2">
          <label for="booking-note" class="label mb-0">{{ t('note.label') }}</label>
          <span class="text-xs text-ink-400">{{ bookingNote.length }}/200</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="pk in NOTE_PRESETS"
            :key="pk"
            type="button"
            class="chip text-xs"
            :aria-pressed="bookingNote.includes(t(pk))"
            :disabled="booking"
            @click="toggleNotePreset(pk)"
          >
            + {{ t(pk) }}
          </button>
        </div>
        <input
          id="booking-note"
          v-model="bookingNote"
          type="text"
          maxlength="200"
          :disabled="booking"
          :placeholder="t('note.placeholder')"
          class="input"
        />
      </div>

      <div v-if="reviews.length" class="space-y-2.5 border-t border-ink-100 pt-4">
        <h3 class="text-lg">{{ t('review.recentHeading', { n: reviewCount }) }}</h3>
        <ul class="space-y-2">
          <li v-for="r in reviews.slice(0, 5)" :key="r.id" class="rounded-lg bg-ink-50 p-3 text-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-ink-900">{{ r.customer_name }} · {{ r.haircut_name }}</span>
              <span class="inline-flex items-center gap-1 font-bold text-amber-600">
                <Icon name="star" :size="14" />{{ r.rating }}
              </span>
            </div>
            <p v-if="r.comment" class="mt-1 text-ink-700">{{ r.comment }}</p>
          </li>
        </ul>
      </div>
    </div>

    <template #footer>
      <div class="space-y-2">
        <p v-if="!isUnavailable && !selectedHaircutId" class="text-center text-sm text-ink-500">
          {{ t('sheet.selectStyleFirst') }}
        </p>
        <button
          type="button"
          class="btn btn-primary w-full"
          :disabled="!canBook"
          @click="submitJoin(false)"
        >
          <template v-if="booking">{{ t('sheet.booking') }}</template>
          <template v-else-if="selectedSkill">
            {{ t('sheet.bookQueue') }} · {{ formatMoney(selectedSkill.price) }}
          </template>
          <template v-else>{{ t('sheet.bookQueue') }}</template>
        </button>
      </div>
    </template>
  </BaseModal>
</template>
