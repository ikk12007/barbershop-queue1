<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue';
import L from 'leaflet';
import BaseModal from '../BaseModal.vue';
import { t } from '../../i18n';

const props = defineProps({
  modelValue: Boolean,
  initialLat: { type: Number, default: 17.4860 },
  initialLng: { type: Number, default: 101.7223 },
  saving: Boolean,
});
const emit = defineEmits(['update:modelValue', 'save']);

const mapEl = ref(null);
const picked = ref({ lat: props.initialLat, lng: props.initialLng });

let map = null;
let marker = null;

const DEFAULT_TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const envTile = import.meta.env?.VITE_TILE_URL || '';
const TILE_URL = (!envTile || envTile.includes('cartocdn.com') || envTile.includes('openstreetmap.org'))
  ? DEFAULT_TILE_URL
  : envTile;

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
  const start = [picked.value.lat, picked.value.lng];
  map = L.map(mapEl.value, { zoomControl: true, attributionControl: true }).setView(start, 15);
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    maxNativeZoom: 18,
    attribution: 'Tiles &copy; Esri &mdash; World Street Map',
  }).addTo(map);

  marker = L.marker(start, { icon: makePinIcon(), draggable: true }).addTo(map);
  marker.on('dragend', () => {
    const ll = marker.getLatLng();
    picked.value = { lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
  });

  map.on('click', (e) => {
    const ll = e.latlng;
    picked.value = { lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
    marker.setLatLng(ll);
  });

  setTimeout(() => map?.invalidateSize(), 150);
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      picked.value = {
        lat: Number.isFinite(props.initialLat) ? props.initialLat : 17.4860,
        lng: Number.isFinite(props.initialLng) ? props.initialLng : 101.7223,
      };
      await nextTick();
      initMap();
    } else {
      destroyMap();
    }
  },
);

onBeforeUnmount(destroyMap);
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="t('location.pinModalTitle')"
    size="lg"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-3 p-4 sm:p-5">
      <p class="text-sm text-ink-600">{{ t('location.pinModalHint') }}</p>
      <div class="tile relative isolate z-0 overflow-hidden">
        <div ref="mapEl" class="h-[340px] w-full sm:h-[400px]" :aria-label="t('location.pinModalTitle')" />
      </div>
      <p class="text-xs font-medium text-ink-500">
        {{ t('location.pinCoords', { lat: picked.lat.toFixed(5), lng: picked.lng.toFixed(5) }) }}
      </p>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="saving"
          @click="emit('update:modelValue', false)"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="saving"
          @click="emit('save', picked)"
        >
          {{ saving ? t('common.saving') : t('location.savePinBtn') }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>
