<script setup>
import { ref, reactive, watch, nextTick, onBeforeUnmount } from 'vue';
import L from 'leaflet';
import BaseModal from '../BaseModal.vue';
import { adminApi } from '../../api';
import { toast } from '../../composables/useToast';
import { errorText } from '../../api/http';
import { t } from '../../i18n';

const props = defineProps({
  modelValue: Boolean,
  barber: { type: Object, default: null },
});
const emit = defineEmits(['update:modelValue', 'saved']);

const mapEl = ref(null);
const saving = ref(false);
const form = reactive({
  shop_name: '',
  open_time: '09:00',
  close_time: '20:00',
  lat: 17.4860,
  lng: 101.7223,
});

let map = null;
let marker = null;

const TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

function makePinIcon() {
  return L.divIcon({
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:#d0342c;border:3px solid #ffffff;box-shadow:0 2px 10px rgba(10,18,32,0.45);display:grid;place-items:center;color:#fff;font-weight:700;font-size:15px;">✂</div>`,
  });
}

function destroyMap() {
  map?.remove();
  map = null;
  marker = null;
}

function initMap() {
  if (!mapEl.value) return;
  destroyMap();
  const start = [form.lat, form.lng];
  map = L.map(mapEl.value, { zoomControl: true, attributionControl: true }).setView(start, 14);
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    maxNativeZoom: 18,
    attribution: 'Tiles &copy; Esri &mdash; World Street Map',
  }).addTo(map);

  marker = L.marker(start, { icon: makePinIcon(), draggable: true }).addTo(map);
  marker.on('dragend', () => {
    const ll = marker.getLatLng();
    form.lat = Number(ll.lat.toFixed(6));
    form.lng = Number(ll.lng.toFixed(6));
  });
  map.on('click', (e) => {
    form.lat = Number(e.latlng.lat.toFixed(6));
    form.lng = Number(e.latlng.lng.toFixed(6));
    marker.setLatLng(e.latlng);
  });
  setTimeout(() => map?.invalidateSize(), 150);
}

watch(
  () => [props.modelValue, props.barber?.id],
  async ([open]) => {
    if (open && props.barber) {
      form.shop_name = props.barber.shop_name || '';
      form.open_time = props.barber.open_time || '09:00';
      form.close_time = props.barber.close_time || '20:00';
      form.lat = Number.isFinite(Number(props.barber.lat)) ? Number(props.barber.lat) : 17.4860;
      form.lng = Number.isFinite(Number(props.barber.lng)) ? Number(props.barber.lng) : 101.7223;
      await nextTick();
      initMap();
    } else {
      destroyMap();
    }
  },
);

async function save() {
  if (!props.barber) return;
  saving.value = true;
  try {
    await adminApi.updateBarberShop(
      props.barber.id,
      {
        shop_name: form.shop_name.trim(),
        open_time: form.open_time,
        close_time: form.close_time,
        lat: form.lat,
        lng: form.lng,
      },
      { silent: true },
    );
    toast.success(t('admin.shopSaved'));
    emit('update:modelValue', false);
    emit('saved');
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    saving.value = false;
  }
}

onBeforeUnmount(destroyMap);
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="`${t('admin.shopModalTitle')} · ${barber?.first_name || ''} ${barber?.last_name || ''}`"
    size="lg"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4 p-4 sm:p-5">
      <div>
        <label for="adm-shop-name" class="label">{{ t('admin.barberShopName') }}</label>
        <input
          id="adm-shop-name"
          v-model="form.shop_name"
          type="text"
          maxlength="100"
          :placeholder="t('admin.barberShopPlaceholder')"
          class="input"
        />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="adm-open-time" class="label">{{ t('admin.openTime') }}</label>
          <input id="adm-open-time" v-model="form.open_time" type="time" class="input" required />
        </div>
        <div>
          <label for="adm-close-time" class="label">{{ t('admin.closeTime') }}</label>
          <input id="adm-close-time" v-model="form.close_time" type="time" class="input" required />
        </div>
      </div>

      <div>
        <p class="label">{{ t('admin.shopLocationLabel') }}</p>
        <p class="mb-2 text-xs text-ink-500">{{ t('location.pinModalHint') }}</p>
        <div class="tile relative isolate z-0 overflow-hidden">
          <div ref="mapEl" class="h-[280px] w-full sm:h-[320px]" />
        </div>
        <p class="mt-1.5 text-xs font-medium text-ink-500">
          {{ t('location.pinCoords', { lat: form.lat.toFixed(5), lng: form.lng.toFixed(5) }) }}
        </p>
      </div>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </button>
        <button type="button" class="btn btn-primary" :disabled="saving" @click="save">
          {{ saving ? t('common.saving') : t('admin.saveShopBtn') }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>
