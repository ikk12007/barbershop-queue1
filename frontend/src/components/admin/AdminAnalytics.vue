<script setup>
import { ref, reactive, onMounted } from 'vue';
import { adminApi, shopApi } from '../../api';
import { toast } from '../../composables/useToast';
import { errorText } from '../../api/http';
import { formatMoney } from '../../utils/format';
import { t } from '../../i18n';
import BarChart from '../barber/BarChart.vue';
import Icon from '../Icon.vue';

const loading = ref(true);
const analytics = ref(null);
const savingSettings = ref(false);
const settingsForm = reactive({ promptpay_id: '', shop_name: '' });

async function load() {
  loading.value = true;
  try {
    const [a, s] = await Promise.all([
      adminApi.analytics({ silent: true }),
      shopApi.settings({ silent: true }),
    ]);
    analytics.value = a;
    if (s) {
      settingsForm.promptpay_id = s.promptpay_id ?? '';
      settingsForm.shop_name = s.shop_name ?? '';
    }
  } finally {
    loading.value = false;
  }
}

async function saveSettings() {
  savingSettings.value = true;
  try {
    const updated = await adminApi.updateSettings(
      {
        promptpay_id: settingsForm.promptpay_id.trim(),
        shop_name: settingsForm.shop_name.trim() || 'Barbershop Queue',
      },
      { silent: true },
    );
    if (updated) {
      settingsForm.promptpay_id = updated.promptpay_id;
      settingsForm.shop_name = updated.shop_name;
    }
    toast.success(t('admin.settingsSaved'));
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    savingSettings.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div v-if="loading && !analytics" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="i in 4" :key="i" class="skeleton h-28 w-full" />
    </div>

    <template v-else-if="analytics">
      <!-- Shop KPI Row -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="tile p-4">
          <p class="text-xs font-semibold text-ink-500">{{ t('analytics.todayRev') }}</p>
          <p class="mt-1 font-display text-3xl font-bold text-pole-600">
            {{ formatMoney(analytics.summary.today_revenue) }}
          </p>
          <p class="mt-1 text-xs text-ink-500">{{ t('analytics.cutsCount', { n: analytics.summary.today_cuts }) }}</p>
        </div>
        <div class="tile p-4">
          <p class="text-xs font-semibold text-ink-500">{{ t('analytics.weekRev') }}</p>
          <p class="mt-1 font-display text-3xl font-bold text-tide-600">
            {{ formatMoney(analytics.summary.week_revenue) }}
          </p>
          <p class="mt-1 text-xs text-ink-500">{{ t('analytics.cutsCount', { n: analytics.summary.week_cuts }) }}</p>
        </div>
        <div class="tile p-4">
          <p class="text-xs font-semibold text-ink-500">{{ t('analytics.monthRev') }}</p>
          <p class="mt-1 font-display text-3xl font-bold text-emerald-700">
            {{ formatMoney(analytics.summary.month_revenue) }}
          </p>
          <p class="mt-1 text-xs text-ink-500">{{ t('analytics.cutsCount', { n: analytics.summary.month_cuts }) }}</p>
        </div>
        <div class="tile p-4">
          <p class="text-xs font-semibold text-ink-500">{{ t('analytics.peopleSummary') }}</p>
          <p class="mt-1 font-display text-3xl font-bold text-ink-900">
            {{ analytics.summary.active_barbers }}/{{ analytics.summary.total_barbers }}
          </p>
          <p class="mt-1 text-xs text-ink-500">
            {{ t('analytics.customersCount', { n: analytics.summary.total_customers }) }}
          </p>
        </div>
      </div>

      <!-- 7-Day Shop Revenue Chart -->
      <div class="tile p-5">
        <div class="mb-3 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Icon name="chart" :size="20" class="text-tide-600" />
            <h2 class="text-xl">{{ t('analytics.dailyChartTitle') }}</h2>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" @click="load">
            <Icon name="refresh" :size="15" />
            {{ t('common.refresh') }}
          </button>
        </div>
        <BarChart :days="analytics.daily" :today-date="analytics.today" />
      </div>

      <!-- Top Barbers & Top Haircuts -->
      <div class="grid gap-6 lg:grid-cols-2">
        <div class="tile overflow-hidden">
          <div class="border-b border-ink-100 px-5 py-4">
            <h2 class="text-xl">{{ t('analytics.topBarbers') }}</h2>
          </div>
          <p v-if="!analytics.top_barbers.length" class="p-6 text-center text-sm text-ink-500">
            {{ t('analytics.noData') }}
          </p>
          <ul v-else class="divide-y divide-ink-100">
            <li v-for="(b, idx) in analytics.top_barbers" :key="b.id" class="flex items-center justify-between gap-3 px-5 py-3.5">
              <div class="flex items-center gap-3">
                <span class="grid size-7 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">
                  {{ idx + 1 }}
                </span>
                <div>
                  <p class="font-semibold text-ink-900">{{ b.name }}</p>
                  <p class="text-xs text-ink-500">
                    {{ t('analytics.cutsCount', { n: b.cuts }) }}
                    <span v-if="b.rating_avg"> · ★ {{ b.rating_avg }}</span>
                  </p>
                </div>
              </div>
              <span class="font-bold text-ink-900">{{ formatMoney(b.revenue) }}</span>
            </li>
          </ul>
        </div>

        <div class="tile overflow-hidden">
          <div class="border-b border-ink-100 px-5 py-4">
            <h2 class="text-xl">{{ t('analytics.topHaircuts') }}</h2>
          </div>
          <p v-if="!analytics.top_haircuts.length" class="p-6 text-center text-sm text-ink-500">
            {{ t('analytics.noData') }}
          </p>
          <ul v-else class="divide-y divide-ink-100">
            <li v-for="(h, idx) in analytics.top_haircuts" :key="h.id" class="flex items-center justify-between gap-3 px-5 py-3.5">
              <div class="flex items-center gap-3">
                <span class="grid size-7 shrink-0 place-items-center rounded-full bg-pole-100 text-xs font-bold text-pole-600">
                  {{ idx + 1 }}
                </span>
                <div>
                  <p class="font-semibold text-ink-900">{{ h.name }}</p>
                  <p class="text-xs text-ink-500">{{ t('analytics.cutsCount', { n: h.cuts }) }}</p>
                </div>
              </div>
              <span class="font-bold text-ink-900">{{ formatMoney(h.revenue) }}</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- Shop PromptPay Settings -->
      <div class="tile p-5 sm:p-6">
        <div class="flex items-center gap-2">
          <Icon name="qr" :size="20" class="text-tide-600" />
          <h2 class="text-xl">{{ t('admin.settingsTitle') }}</h2>
        </div>
        <p class="mt-1 text-sm text-ink-600">{{ t('admin.settingsSubtitle') }}</p>

        <form class="mt-4 grid gap-4 sm:grid-cols-3 sm:items-end" @submit.prevent="saveSettings">
          <div>
            <label for="shop-name" class="label">{{ t('admin.shopName') }}</label>
            <input id="shop-name" v-model="settingsForm.shop_name" type="text" maxlength="80" class="input" />
          </div>
          <div>
            <label for="promptpay-id" class="label">{{ t('admin.promptpayId') }}</label>
            <input
              id="promptpay-id"
              v-model="settingsForm.promptpay_id"
              type="text"
              inputmode="numeric"
              maxlength="17"
              placeholder="0812345678"
              class="input"
            />
          </div>
          <button type="submit" class="btn btn-dark" :disabled="savingSettings">
            {{ savingSettings ? t('common.saving') : t('admin.saveSettingsBtn') }}
          </button>
        </form>
      </div>
    </template>
  </div>
</template>
