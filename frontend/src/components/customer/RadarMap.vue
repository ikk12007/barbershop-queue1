<script setup>
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue';
import L from 'leaflet';
import { PROXIMITY_RADIUS_M, withinRadius } from '../../utils/geo';
import { formatDistance } from '../../utils/format';
import { t } from '../../i18n';

const props = defineProps({
  position: { type: Object, required: true }, // { lat, lng, accuracy }
  barbers: { type: Array, default: () => [] },
  selectedId: { type: [Number, String], default: null },
});
const emit = defineEmits(['select', 'move-pin']);

const mapEl = ref(null);
const visibleBarbers = computed(() => withinRadius(props.barbers));

let map = null;
let userMarker = null;
let radiusCircle = null;
let barberLayer = null;
let resizeObserver = null;
let fittedOnce = false;

const TILE_URL = import.meta.env?.VITE_TILE_URL || 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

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
  const label = escapeHtml(barber.name);
  const dist = escapeHtml(formatDistance(barber.distance_m));
  return L.divIcon({
    className: '',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);position:relative;left:18px;top:18px;">
      <div style="width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;border:2.5px solid #fff;box-shadow:${ring};display:grid;place-items:center;font-weight:700;font-size:13px;">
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

  barberLayer.clearLayers();
  for (const barber of visibleBarbers.value) {
    if (!Number.isFinite(barber.lat) || !Number.isFinite(barber.lng)) continue;
    const marker = L.marker([barber.lat, barber.lng], {
      icon: makeBarberIcon(barber, barber.id === props.selectedId),
      zIndexOffset: barber.id === props.selectedId ? 400 : 200,
    });
    marker.on('click', () => emit('select', barber));
    marker.addTo(barberLayer);
  }
}

onMounted(() => {
  if (!mapEl.value) return;
  map = L.map(mapEl.value, { zoomControl: true, attributionControl: true });
  L.tileLayer(TILE_URL, {
    maxZoom: 19, maxNativeZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>',
  }).addTo(map);
  barberLayer = L.layerGroup().addTo(map);
  map.on('click', (e) => {
    emit('move-pin', { lat: e.latlng.lat, lng: e.latlng.lng });
  });
  syncMap();

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize());
    resizeObserver.observe(mapEl.value);
  }
});

watch(() => [props.position, visibleBarbers.value, props.selectedId], syncMap, { deep: true });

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
    <div class="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-ink-700 shadow ring-1 ring-ink-200">
      {{ t('radar.tapMapHint') }}
    </div>
  </div>
</template>
