<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { activeShellTab } from '../composables/useShellNav';
import { t } from '../i18n';
import LocationCard from '../components/barber/LocationCard.vue';
import QueuePanel from '../components/barber/QueuePanel.vue';
import DayOffCalendar from '../components/barber/DayOffCalendar.vue';
import EarningsPanel from '../components/barber/EarningsPanel.vue';
import PortfolioManager from '../components/barber/PortfolioManager.vue';

const TAB_KEY = 'barbershop.barberTab';
const VALID_TABS = ['queue', 'portfolio', 'schedule', 'earnings'];

function readTab() {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    return VALID_TABS.includes(saved) ? saved : 'queue';
  } catch {
    return 'queue';
  }
}

const activeTab = ref(readTab());
watch(activeTab, (val) => {
  activeShellTab.value = val;
  try { sessionStorage.setItem(TAB_KEY, val); } catch { /* ignore */ }
}, { immediate: true });
function onShellNav(e) {
  const next = e.detail?.tab;
  if (VALID_TABS.includes(next)) activeTab.value = next;
}
onMounted(() => window.addEventListener('barbershop:nav', onShellNav));
onBeforeUnmount(() => window.removeEventListener('barbershop:nav', onShellNav));
</script>

<template>
  <div class="page space-y-5 py-6 sm:py-8">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-3xl">{{ t('barber.title') }}</h1>
      <div class="flex flex-wrap gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'queue'"
          :aria-pressed="activeTab === 'queue'"
          @click="activeTab = 'queue'"
        >
          {{ t('barber.tabQueue') }}
        </button>
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'portfolio'"
          :aria-pressed="activeTab === 'portfolio'"
          @click="activeTab = 'portfolio'"
        >
          {{ t('barber.tabPortfolio') }}
        </button>
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'schedule'"
          :aria-pressed="activeTab === 'schedule'"
          @click="activeTab = 'schedule'"
        >
          {{ t('barber.tabSchedule') }}
        </button>
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'earnings'"
          :aria-pressed="activeTab === 'earnings'"
          @click="activeTab = 'earnings'"
        >
          {{ t('barber.tabEarnings') }}
        </button>
      </div>
    </div>

    <template v-if="activeTab === 'queue'">
      <LocationCard />
      <QueuePanel />
    </template>

    <PortfolioManager v-else-if="activeTab === 'portfolio'" />
    <DayOffCalendar v-else-if="activeTab === 'schedule'" />
    <EarningsPanel v-else />
  </div>
</template>
