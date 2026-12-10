<script setup>
import { computed } from 'vue';
import { withinRadius } from '../../utils/geo';
import { formatDistance, formatMinutes } from '../../utils/format';
import { t, tp } from '../../i18n';
import Icon from '../Icon.vue';

const props = defineProps({
  barbers: { type: Array, default: () => [] },
  selectedId: { type: [Number, String], default: null },
  loading: Boolean,
});
const emit = defineEmits(['select']);

const visibleBarbers = computed(() => withinRadius(props.barbers));

function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

function travelMinutes(distanceM) {
  const m = Number(distanceM) || 0;
  if (m <= 1000) return Math.max(1, Math.round(m / 80)); // walking ~4.8 km/h
  return Math.max(2, Math.round(m / 550)); // city driving ~33 km/h
}
</script>

<template>
  <div class="space-y-3">
    <div v-if="loading && !visibleBarbers.length" class="space-y-3">
      <div v-for="i in 3" :key="i" class="tile p-4">
        <div class="skeleton h-6 w-40" />
        <div class="skeleton mt-3 h-4 w-56" />
      </div>
    </div>

    <div v-else-if="!visibleBarbers.length" class="tile p-6 text-center">
      <div class="mx-auto grid size-12 place-items-center rounded-full bg-ink-100 text-ink-500">
        <Icon name="scissors" :size="24" />
      </div>
      <h2 class="mt-3 text-xl">{{ t('radar.emptyTitle') }}</h2>
      <p class="mt-1.5 text-sm text-ink-600">{{ t('radar.emptyBody') }}</p>
    </div>

    <ul v-else class="space-y-3">
      <li v-for="b in visibleBarbers" :key="b.id">
        <button
          type="button"
          class="tile flex min-h-24 w-full items-center justify-between gap-3.5 p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm"
          :class="b.id === selectedId ? 'ring-2 ring-pole-500' : ''"
          @click="emit('select', b)"
        >
          <!-- Avatar + live status dot -->
          <div class="relative shrink-0">
            <img
              v-if="b.avatar_url"
              :src="b.avatar_url"
              :alt="b.name"
              class="size-14 rounded-full object-cover ring-2 ring-ink-200 dark:ring-ink-700"
            />
            <div
              v-else
              class="grid size-14 place-items-center rounded-full bg-gradient-to-br from-ink-800 to-tide-600 font-display text-lg font-bold text-white ring-2 ring-ink-200 dark:ring-ink-700"
            >
              {{ initials(b.name) }}
            </div>
            <span
              class="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full ring-2 ring-white dark:ring-ink-900"
              :class="{
                'bg-emerald-500': b.availability === 'available',
                'bg-amber-400': b.availability === 'on_break',
                'bg-ink-400': b.availability === 'day_off',
              }"
            >
              <span
                v-if="b.availability === 'available'"
                class="size-4 animate-ping rounded-full bg-emerald-400 opacity-75"
              />
            </span>
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-display text-xl font-bold text-ink-900">{{ b.name }}</span>
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="{
                  'bg-ink-100 text-ink-600': b.availability === 'day_off',
                  'bg-amber-100 text-amber-900': b.availability === 'on_break',
                  'bg-emerald-100 text-emerald-800': b.availability === 'available',
                }"
              >
                {{ b.availability === 'day_off' ? t('radar.dayOff') : b.availability === 'on_break' ? t('radar.onBreak') : t('radar.available') }}
              </span>
              <span v-if="b.review_count > 0" class="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                <Icon name="star" :size="14" />
                {{ b.rating_avg }} ({{ b.review_count }})
              </span>
            </div>

            <div class="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-ink-600">
              <span class="font-semibold text-tide-600">
                {{ formatDistance(b.distance_m) }} · ~{{ travelMinutes(b.distance_m) }} {{ t('radar.minUnit') }}
              </span>
              <span>
                {{ b.queue_count > 0 ? tp('radar.queuesAhead', b.queue_count) : t('radar.noQueue') }}
              </span>
              <span v-if="b.availability !== 'day_off'" class="inline-flex items-center gap-1">
                <Icon name="clock" :size="15" />
                {{ t('radar.estWait', { time: formatMinutes(b.estimated_wait_minutes) }) }}
              </span>
            </div>

            <!-- Top skill tags -->
            <div v-if="b.skills?.length" class="mt-2 flex flex-wrap gap-1.5">
              <span
                v-for="sk in b.skills.slice(0, 3)"
                :key="sk.haircut_id"
                class="rounded bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-700"
              >
                {{ sk.name.split(' (')[0] }}
              </span>
              <span
                v-if="b.skills.length > 3"
                class="rounded bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-500"
              >
                +{{ b.skills.length - 3 }}
              </span>
            </div>
          </div>

          <Icon name="chevron-right" :size="22" class="shrink-0 text-ink-400" />
        </button>
      </li>
    </ul>
  </div>
</template>
