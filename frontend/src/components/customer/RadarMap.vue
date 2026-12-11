<script setup>
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue';
import L from 'leaflet';
import { PROXIMITY_RADIUS_M, withinRadius } from '../../utils/geo';
import { formatDistance, formatMinutes } from '../../utils/format';
import { t, tp } from '../../i18n';
import Icon from '../Icon.vue';
import { openDirections } from '../../utils/navigation';

const props = defineProps({
  position: { type: Object, required: true }, // { lat, lng, accuracy }
  barbers: { type: Array, default: () => [] },
  selectedId: { type: [Number, String], default: null },
});
const emit = defineEmits(['select', 'move-pin']);

const mapEl = ref(null);
const previewBarber = ref(null);
const visibleBarbers = computed(() => withinRadius(props.barbers));

let map = null;
let userMarker = null;
let radiusCircle = null;
let barberLayer = null;
let routeLine = null;
let resizeObserver = null;
let fittedOnce = false;

const DEFAULT_TILE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const envTile = import.meta.env?.VITE_TILE_URL || '';
// Automatically bypass blocked/API-key-walled tile hosts so existing .env files work immediately.
const TILE_URL = (!envTile || envTile.includes('cartocdn.com') || envTile.includes('openstreetmap.org'))
  ? DEFAULT_TILE_URL
  : envTile;

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function makeUserIcon() {
  return L.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:#2a5ea8;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(42,94,168,0.28);"></div>`,
  });
}

function makeBarberIcon(barber, selected) {
  const isOff = barber.availability === 'day_off';
  const isBreak = barber.availability === 'on_break';
  const bg = selected ? '#d0342c' : isOff ? '#5f6e84' : isBreak ? '#d97706' : '#0e1a2b';
  const ring = selected ? '0 0 0 4px rgba(208,52,44,0.3)' : '0 2px 6px rgba(10,18,32,0.35)';
  const label = escapeHtml(barber.shop_name || barber.name);
  const dist = escapeHtml(formatDistance(barber.distance_m));
  return L.divIcon({
    className: '',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);position:relative;left:18px;top:18px;">
      <div style="width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;border:2.5px solid #fff;box-shadow:${ring};display:grid;place-items:center;font-weight:700;font-size:12px;">
        ${barber.distance_m >= 1000 ? `${(barber.distance_m / 1000).toFixed(1)}k` : `${Math.round(barber.distance_m)}m`}
      </div>
      <span style="margin-top:2px;white-space:nowrap;background:rgba(14,26,43,0.9);color:#fff;font-size:11px;font-weight:600;padding:1px 6px;border-radius:9999px;" title="${dist}">${label}</span>
    </div>`,
  });
}

function syncMap() {
  if (!map || !props.position) return;
  const center = [props.position.lat, props.position.lng];

  if (!userMarker) {
    userMarker = L.marker(center, { icon: makeUserIcon(), zIndexOffset: 500, draggable: true })
      .bindTooltip(t('radar.youAreHere'), { direction: 'top', offset: [0, -10] })
      .addTo(map);
    userMarker.on('dragend', () => {
      const ll = userMarker.getLatLng();
      emit('move-pin', { lat: ll.lat, lng: ll.lng });
    });
  } else {
    userMarker.setLatLng(center);
    if (map.getCenter().distanceTo(center) > 500) {
      map.setView(center, 11);
      map.fitBounds(radiusCircle.getBounds().pad(0.15), { maxZoom: 15 });
    }
  }

  if (!radiusCircle) {
    radiusCircle = L.circle(center, {
      radius: PROXIMITY_RADIUS_M,
      color: '#2a5ea8',
      weight: 2,
      dashArray: '6 6',
      fillColor: '#2a5ea8',
      fillOpacity: 0.08,
    }).addTo(map);
  } else {
    radiusCircle.setLatLng(center);
  }

  if (!fittedOnce) {
    map.setView(center, 11);
    map.fitBounds(radiusCircle.getBounds().pad(0.15), { maxZoom: 15 });
    fittedOnce = true;
  }

  if (previewBarber.value) {
    const fresh = visibleBarbers.value.find((b) => b.id === previewBarber.value.id);
    previewBarber.value = fresh || null;
  }

  barberLayer.clearLayers();
  for (const barber of visibleBarbers.value) {
    if (!Number.isFinite(barber.lat) || !Number.isFinite(barber.lng)) continue;
    const isSel = barber.id === props.selectedId || barber.id === previewBarber.value?.id;
    const marker = L.marker([barber.lat, barber.lng], {
      icon: makeBarberIcon(barber, isSel),
      zIndexOffset: isSel ? 400 : 200,
    });
    marker.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      previewBarber.value = barber;
    });
    marker.addTo(barberLayer);
  }

  if (routeLine) {
    routeLine.remove();
    routeLine = null;
  }
  if (previewBarber.value && Number.isFinite(previewBarber.value.lat) && Number.isFinite(previewBarber.value.lng)) {
    routeLine = L.polyline(
      [
        [props.position.lat, props.position.lng],
        [previewBarber.value.lat, previewBarber.value.lng],
      ],
      { color: '#F5B727', weight: 3.5, dashArray: '7, 7', opacity: 0.95 },
    ).addTo(map);
  }
}

onMounted(() => {
  if (!mapEl.value) return;
  map = L.map(mapEl.value, { zoomControl: true, attributionControl: true });
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    maxNativeZoom: 18,
    attribution: 'Tiles &copy; Esri &mdash; World Street Map',
  }).addTo(map);
  barberLayer = L.layerGroup().addTo(map);
  map.on('click', (e) => {
    previewBarber.value = null;
    emit('move-pin', { lat: e.latlng.lat, lng: e.latlng.lng });
  });
  syncMap();

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize());
    resizeObserver.observe(mapEl.value);
  }
});

watch(() => [props.position, visibleBarbers.value, props.selectedId, previewBarber.value?.id], syncMap, { deep: true });

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  map?.remove();
  map = null;
});
</script>

<template>
  <div class="tile relative isolate z-0 overflow-hidden">
    <div ref="mapEl" class="h-[360px] w-full sm:h-[440px]" :aria-label="t('radar.title')" />
    <div class="pointer-events-none absolute right-3 top-3 z-[400] rounded-full bg-ink-900/85 px-3 py-1 text-xs font-semibold text-white">
      {{ t('radar.radiusLabel') }}
    </div>

    <!-- Interactive Map Floating Shop Card when clicking a barber pin -->
    <div
      v-if="previewBarber"
      class="absolute bottom-3 left-3 right-3 z-[450] rounded-xl bg-white/95 p-3.5 shadow-xl ring-1 ring-ink-200 backdrop-blur sm:left-3 sm:right-auto sm:w-80 dark:bg-ink-900/95 dark:ring-ink-700"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span
              class="size-2.5 shrink-0 rounded-full"
              :class="previewBarber.availability === 'available' ? 'bg-emerald-500 animate-pulse' : previewBarber.availability === 'on_break' ? 'bg-amber-400' : 'bg-ink-400'"
            />
            <p class="truncate font-display text-lg font-bold text-ink-900">
              {{ previewBarber.shop_name || previewBarber.name }}
            </p>
          </div>
          <p v-if="previewBarber.shop_name" class="truncate text-xs text-ink-500">{{ previewBarber.name }}</p>
        </div>
        <button
          type="button"
          class="grid size-7 shrink-0 place-items-center rounded-md text-ink-400 hover:bg-ink-100 hover:text-ink-900"
          @click="previewBarber = null"
        >
          <Icon name="x" :size="16" />
        </button>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-600">
        <span class="font-semibold text-tide-600">{{ formatDistance(previewBarber.distance_m) }}</span>
        <span class="inline-flex items-center gap-1">
          <Icon name="clock" :size="13" />
          {{ previewBarber.open_time }} - {{ previewBarber.close_time }}
        </span>
        <span v-if="previewBarber.review_count > 0" class="inline-flex items-center gap-0.5 font-semibold text-amber-600">
          <Icon name="star" :size="13" />{{ previewBarber.rating_avg }}
        </span>
      </div>

      <div class="mt-2.5 flex items-center justify-between gap-2">
        <span class="text-xs font-medium text-ink-600">
          {{ previewBarber.queue_count > 0 ? tp('radar.queuesAhead', previewBarber.queue_count) : t('radar.noQueue') }}
          · {{ formatMinutes(previewBarber.estimated_wait_minutes) }}
        </span>
        <div class="flex items-center gap-1.5">
          <button
            v-if="previewBarber.lat != null && previewBarber.lng != null"
            type="button"
            class="btn btn-secondary btn-sm min-h-9 px-2.5 text-xs"
            :title="t('nav.directions')"
            @click="openDirections(previewBarber.lat, previewBarber.lng, position?.lat, position?.lng)"
          >
            <Icon name="navigation" :size="14" />
            {{ t('nav.directionsShort') }}
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm min-h-9 px-3 text-xs"
            @click="emit('select', previewBarber)"
          >
            {{ t('featured.viewProfile') }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-else
      class="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-ink-700 shadow ring-1 ring-ink-200 dark:bg-ink-900/95 dark:text-ink-200 dark:ring-ink-700"
    >
      {{ t('radar.tapMapHint') }}
    </div>
  </div>
</template>
