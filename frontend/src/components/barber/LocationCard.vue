<script setup>
import { ref, onMounted } from 'vue';
import { barberApi } from '../../api';
import { errorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { formatTime } from '../../utils/format';
import { t } from '../../i18n';
import Icon from '../Icon.vue';
import LocationPickerModal from './LocationPickerModal.vue';

const location = ref(null);
const loading = ref(true);
const busy = ref(false);
const errorMsg = ref('');
const pickerOpen = ref(false);
const onBreak = ref(false);

async function load() {
  loading.value = true;
  try {
    const res = await barberApi.getLocation({ silent: true });
    location.value = res?.lat != null ? res : null;
    onBreak.value = !!res?.is_on_break;
  } catch {
    location.value = null;
  } finally {
    loading.value = false;
  }
}

function readGps() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    );
  });
}

async function shareLocation() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const coords = await readGps();
    const saved = await barberApi.setLocation(coords, { silent: true });
    location.value = saved;
    toast.success(t('location.sharedToast'));
  } catch (err) {
    errorMsg.value = err?.code && typeof err.code === 'string' ? errorText(err) : t('location.gpsFailed');
  } finally {
    busy.value = false;
  }
}

async function savePinnedLocation(coords) {
  busy.value = true;
  errorMsg.value = '';
  try {
    const saved = await barberApi.setLocation(coords, { silent: true });
    location.value = saved;
    pickerOpen.value = false;
    toast.success(t('location.sharedToast'));
  } catch (err) {
    errorMsg.value = errorText(err);
  } finally {
    busy.value = false;
  }
}

async function toggleBreak() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await barberApi.setBreak(!onBreak.value, { silent: true });
    onBreak.value = !!res.is_on_break;
    toast.info(onBreak.value ? t('break.startedToast') : t('break.resumedToast'));
  } catch (err) {
    errorMsg.value = errorText(err);
  } finally {
    busy.value = false;
  }
}

async function stopSharing() {
  busy.value = true;
  errorMsg.value = '';
  try {
    await barberApi.clearLocation();
    location.value = null;
    toast.info(t('location.stoppedToast'));
  } catch (err) {
    errorMsg.value = errorText(err);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="tile p-4 sm:p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-xl">{{ t('location.title') }}</h2>
        <p class="mt-1 text-sm text-ink-600">{{ t('location.hint') }}</p>
      </div>
      <div v-if="!loading" class="flex flex-wrap items-center gap-1.5">
        <span
          v-if="onBreak"
          class="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900"
        >
          {{ t('radar.onBreak') }}
        </span>
        <span
          class="rounded-full px-3 py-1 text-xs font-semibold"
          :class="location ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-600'"
        >
          {{ location ? t('location.sharing') : t('admin.sharingNo') }}
        </span>
      </div>
    </div>

    <p v-if="!loading && location" class="mt-3 text-sm font-medium text-emerald-800">
      {{ t('location.sharingSince', { time: formatTime(location.updated_at || location.location_updated_at) }) }}
    </p>
    <p v-else-if="!loading" class="mt-3 text-sm font-medium text-amber-800">
      {{ t('location.notSharing') }}
    </p>

    <div
      v-if="errorMsg"
      role="alert"
      class="mt-3 flex items-start gap-2 rounded-md bg-pole-100 px-3.5 py-2.5 text-sm font-medium text-pole-600"
    >
      <Icon name="alert" :size="18" class="mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <div class="mt-4 flex flex-wrap gap-2.5">
      <button type="button" class="btn btn-primary btn-sm flex-1 sm:flex-none" :disabled="busy" @click="pickerOpen = true">
        {{ t('location.pinOnMapBtn') }}
      </button>
      <button type="button" class="btn btn-dark btn-sm flex-1 sm:flex-none" :disabled="busy" @click="shareLocation">
        {{ busy ? t('common.working') : (location ? t('location.updateBtn') : t('location.shareBtn')) }}
      </button>
      <button
        type="button"
        class="btn btn-sm"
        :class="onBreak ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-amber-500 text-ink-950 hover:bg-amber-600'"
        :disabled="busy"
        @click="toggleBreak"
      >
        <Icon name="coffee" :size="16" />
        {{ onBreak ? t('break.resumeBtn') : t('break.takeBtn') }}
      </button>
      <button
        v-if="location"
        type="button"
        class="btn btn-secondary btn-sm"
        :disabled="busy"
        @click="stopSharing"
      >
        {{ t('location.stopBtn') }}
      </button>
    </div>
    <LocationPickerModal
      v-model="pickerOpen"
      :initial-lat="location?.lat ?? 17.4860"
      :initial-lng="location?.lng ?? 101.7223"
      :saving="busy"
      @save="savePinnedLocation"
    />
  </div>
</template>
