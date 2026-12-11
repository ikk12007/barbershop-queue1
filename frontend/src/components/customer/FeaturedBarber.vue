<script setup>
import { computed } from 'vue';
import { formatDistance, formatMoney } from '../../utils/format';
import { t } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import Icon from '../Icon.vue';
import { openDirections } from '../../utils/navigation';

const props = defineProps({
  barbers: { type: Array, default: () => [] },
});
const emit = defineEmits(['select']);

const featured = computed(() => {
  if (!props.barbers.length) return null;
  const sorted = [...props.barbers].sort((a, b) => {
    const scoreA = (a.rating_avg ?? 4.5) * 20 + (a.completed_cuts ?? 0) * 3 + (a.skills?.length ?? 0) * 2 + (a.availability === 'available' ? 10 : 0);
    const scoreB = (b.rating_avg ?? 4.5) * 20 + (b.completed_cuts ?? 0) * 3 + (b.skills?.length ?? 0) * 2 + (b.availability === 'available' ? 10 : 0);
    return scoreB - scoreA;
  });
  return sorted[0];
});

function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}
</script>

<template>
  <section v-if="featured" class="tile overflow-hidden">
    <div class="pole-stripe h-1.5" aria-hidden="true" />
    <div class="p-5 sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="flex items-center gap-4">
          <div class="relative shrink-0">
            <img
              v-if="featured.avatar_url"
              :src="featured.avatar_url"
              :alt="featured.name"
              class="size-16 rounded-full object-cover ring-2 ring-pole-500"
            />
            <div
              v-else
              class="grid size-16 place-items-center rounded-full bg-gradient-to-br from-pole-500 to-tide-600 font-display text-xl font-bold text-white ring-2 ring-pole-500"
            >
              {{ initials(featured.name) }}
            </div>
            <span
              v-if="featured.availability === 'available'"
              class="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-white dark:ring-ink-900"
            >
              <span class="size-4 animate-ping rounded-full bg-emerald-400 opacity-75" />
            </span>
          </div>

          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                <Icon name="sparkles" :size="13" />
                {{ t('featured.popularBadge') }}
              </span>
              <span class="inline-flex items-center gap-1 rounded-full bg-tide-100 px-2.5 py-0.5 text-xs font-bold text-tide-700">
                <Icon name="award" :size="13" />
                {{ t(`level.${featured.level || 'rookie'}`) }}
              </span>
            </div>
            <h2 class="mt-1.5 text-2xl">{{ t('featured.heading') }}: {{ featured.shop_name || featured.name }}</h2>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-600">
              <span v-if="featured.shop_name">{{ featured.name }}</span>
              <span class="font-semibold text-tide-600">{{ formatDistance(featured.distance_m) }}</span>
              <span class="inline-flex items-center gap-1">
                <Icon name="clock" :size="14" />
                {{ featured.open_time }} - {{ featured.close_time }}
              </span>
              <span v-if="featured.review_count > 0" class="inline-flex items-center gap-1 font-semibold text-amber-600">
                <Icon name="star" :size="14" />
                {{ featured.rating_avg }} ({{ featured.review_count }})
              </span>
            </div>
          </div>
        </div>

        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <button
            v-if="featured.lat != null && featured.lng != null"
            type="button"
            class="btn btn-secondary btn-sm"
            @click="openDirections(featured.lat, featured.lng)"
          >
            <Icon name="navigation" :size="15" />
            {{ t('nav.directionsShort') }}
          </button>
          <button type="button" class="btn btn-primary btn-sm" @click="emit('select', featured)">
            {{ t('featured.viewProfile') }}
            <Icon name="chevron-right" :size="16" />
          </button>
        </div>
      </div>

      <!-- Portfolio strip -->
      <div v-if="featured.skills?.length" class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          v-for="sk in featured.skills.slice(0, 4)"
          :key="sk.haircut_id"
          type="button"
          class="group overflow-hidden rounded-lg bg-ink-50 text-left ring-1 ring-ink-200 transition-transform hover:-translate-y-0.5 dark:bg-ink-800 dark:ring-ink-700"
          @click="emit('select', featured)"
        >
          <div class="aspect-[4/3] w-full overflow-hidden bg-ink-100">
            <SafeImage :src="sk.portfolio_image_url || sk.image_url" :alt="sk.name" />
          </div>
          <div class="p-2.5">
            <p class="truncate text-xs font-bold text-ink-900">{{ sk.name.split(' (')[0] }}</p>
            <p class="text-xs font-semibold text-pole-600">{{ formatMoney(sk.price) }}</p>
          </div>
        </button>
      </div>
    </div>
  </section>
</template>
