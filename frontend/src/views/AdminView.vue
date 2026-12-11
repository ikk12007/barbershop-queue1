<script setup>
import { reactive, ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { adminApi } from '../api';
import { errorText } from '../api/http';
import { toast } from '../composables/useToast';
import {
  validateGmail,
  validatePassword,
  validatePersonName,
  validateBirthDate,
  validateNationalId,
  localDateString,
} from '../utils/validators';
import { t } from '../i18n';
import PasswordField from '../components/PasswordField.vue';
import AdminAnalytics from '../components/admin/AdminAnalytics.vue';
import AdminCatalog from '../components/admin/AdminCatalog.vue';
import AdminBarberShopModal from '../components/admin/AdminBarberShopModal.vue';
import AdminReports from '../components/admin/AdminReports.vue';
import { activeShellTab } from '../composables/useShellNav';
import Icon from '../components/Icon.vue';

const today = localDateString();
const activeTab = ref('analytics'); // 'analytics' | 'barbers' | 'catalog' | 'reports'
const openReportsCount = ref(0);
watch(activeTab, (v) => { activeShellTab.value = v; }, { immediate: true });
const barbers = ref([]);
const loading = ref(true);
const editingShopBarber = ref(null);
const shopModalOpen = ref(false);
function openShopModal(barber) { editingShopBarber.value = barber; shopModalOpen.value = true; }

const form = reactive({
  gmail: '',
  password: '',
  first_name: '',
  last_name: '',
  birth_date: '',
  national_id: '',
});
const touched = reactive({
  gmail: false,
  password: false,
  first_name: false,
  last_name: false,
  birth_date: false,
  national_id: false,
});
const serverGmailError = ref('');
const formError = ref('');
const submitting = ref(false);

const errors = computed(() => ({
  gmail: serverGmailError.value || (touched.gmail ? validateGmail(form.gmail) : ''),
  password: touched.password ? validatePassword(form.password) : '',
  first_name: touched.first_name ? validatePersonName(form.first_name) : '',
  last_name: touched.last_name ? validatePersonName(form.last_name) : '',
  birth_date: touched.birth_date ? validateBirthDate(form.birth_date, today) : '',
  national_id: touched.national_id ? validateNationalId(form.national_id) : '',
}));

async function loadBarbers() {
  loading.value = true;
  try {
    barbers.value = (await adminApi.barbers()) ?? [];
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  form.gmail = '';
  form.password = '';
  form.first_name = '';
  form.last_name = '';
  form.birth_date = '';
  form.national_id = '';
  for (const k of Object.keys(touched)) touched[k] = false;
  serverGmailError.value = '';
  formError.value = '';
}

async function onSubmit() {
  for (const k of Object.keys(touched)) touched[k] = true;
  serverGmailError.value = '';
  formError.value = '';

  const checks = [
    ['adm-gmail', validateGmail(form.gmail)],
    ['adm-password', validatePassword(form.password)],
    ['adm-first', validatePersonName(form.first_name)],
    ['adm-last', validatePersonName(form.last_name)],
    ['adm-birth', validateBirthDate(form.birth_date, today)],
    ['adm-nid', validateNationalId(form.national_id)],
  ];
  const firstBad = checks.find(([, err]) => err);
  if (firstBad) {
    document.getElementById(firstBad[0])?.focus();
    return;
  }

  submitting.value = true;
  try {
    const created = await adminApi.createBarber(
      {
        gmail: form.gmail.trim().toLowerCase(),
        password: form.password,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        birth_date: form.birth_date,
        national_id: form.national_id.trim(),
      },
      { silent: true },
    );
    const fullName = created?.name || `${form.first_name.trim()} ${form.last_name.trim()}`;
    toast.success(t('admin.createdToast', { name: fullName }));
    resetForm();
    await loadBarbers();
  } catch (err) {
    if (err?.code === 'GMAIL_TAKEN') {
      serverGmailError.value = 'err.GMAIL_TAKEN';
      document.getElementById('adm-gmail')?.focus();
    } else {
      formError.value = errorText(err);
    }
  } finally {
    submitting.value = false;
  }
}

function onShellNav(e) {
  const next = e.detail?.tab;
  if (['analytics', 'barbers', 'catalog', 'reports'].includes(next)) activeTab.value = next;
}
onMounted(() => {
  loadBarbers();
  adminApi.reports({ silent: true }).then((r) => { openReportsCount.value = r?.open_count ?? 0; }).catch(() => {});
  window.addEventListener('barbershop:nav', onShellNav);
});
onBeforeUnmount(() => window.removeEventListener('barbershop:nav', onShellNav));
</script>

<template>
  <div class="page space-y-6 py-6 sm:py-8">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-3xl">{{ t('admin.title') }}</h1>
        <p class="mt-1 text-ink-600">{{ t('admin.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'analytics'"
          :aria-pressed="activeTab === 'analytics'"
          @click="activeTab = 'analytics'"
        >
          <Icon name="chart" :size="16" />
          {{ t('admin.tabAnalytics') }}
        </button>
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'barbers'"
          :aria-pressed="activeTab === 'barbers'"
          @click="activeTab = 'barbers'"
        >
          <Icon name="user" :size="16" />
          {{ t('admin.tabBarbers') }}
        </button>
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'catalog'"
          :aria-pressed="activeTab === 'catalog'"
          @click="activeTab = 'catalog'"
        >
          <Icon name="scissors" :size="16" />
          {{ t('admin.tabCatalog') }}
        </button>
        <button
          type="button"
          role="tab"
          class="chip"
          :aria-selected="activeTab === 'reports'"
          :aria-pressed="activeTab === 'reports'"
          @click="activeTab = 'reports'"
        >
          <Icon name="flag" :size="16" />
          {{ t('admin.tabReports') }}
          <span
            v-if="openReportsCount > 0"
            class="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-bold leading-none text-white"
          >
            {{ openReportsCount }}
          </span>
        </button>
      </div>
    </div>

    <AdminAnalytics v-if="activeTab === 'analytics'" />

    <AdminCatalog v-else-if="activeTab === 'catalog'" />

    <AdminReports v-else-if="activeTab === 'reports'" @open-count="openReportsCount = $event" />

    <div v-else class="grid gap-6 lg:grid-cols-12">
      <!-- Barber list -->
      <section class="lg:col-span-7">
        <div class="tile overflow-hidden">
          <div class="border-b border-ink-100 px-5 py-4">
            <h2 class="text-xl">{{ t('admin.barbersHeading', { n: barbers.length }) }}</h2>
          </div>

          <div v-if="loading" class="space-y-3 p-5">
            <div v-for="i in 3" :key="i" class="skeleton h-14 w-full" />
          </div>

          <p v-else-if="!barbers.length" class="p-6 text-center text-sm text-ink-500">
            {{ t('admin.emptyBarbers') }}
          </p>

          <ul v-else class="divide-y divide-ink-100">
            <li v-for="b in barbers" :key="b.id" class="flex items-center justify-between gap-3 px-5 py-4">
              <div class="min-w-0">
                <p class="font-semibold text-ink-900">
                  {{ b.name || `${b.first_name || ''} ${b.last_name || ''}`.trim() }}
                </p>
                <p class="truncate text-sm text-ink-500">{{ b.gmail }}</p>
                <p v-if="b.national_id" class="text-xs text-ink-400">
                  {{ t('admin.nationalIdShort', { id: `${b.national_id.slice(0, 1)}-xxxx-xxxxx-${b.national_id.slice(10, 12)}-${b.national_id.slice(12)}` }) }}
                </p>
                <p class="mt-0.5 text-xs text-ink-500">
                  <span v-if="b.shop_name" class="font-semibold text-ink-700">{{ b.shop_name }} · </span>
                  {{ t('shop.hours', { open: b.open_time || '09:00', close: b.close_time || '20:00' }) }}
                </p>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-2">
                <span
                  class="rounded-full px-3 py-1 text-xs font-semibold"
                  :class="b.lat != null ? 'bg-emerald-100 text-emerald-800' : 'bg-ink-100 text-ink-600'"
                >
                  {{ b.lat != null ? t('admin.sharingYes') : t('admin.sharingNo') }}
                </span>
                <button type="button" class="btn btn-secondary btn-sm" @click="openShopModal(b)">
                  <Icon name="map-pin" :size="15" />
                  {{ t('admin.setShopBtn') }}
                </button>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <!-- Add barber form -->
      <section class="lg:col-span-5">
        <div class="tile p-5 sm:p-6">
          <h2 class="text-xl">{{ t('admin.addHeading') }}</h2>

          <div
            v-if="formError"
            role="alert"
            class="mt-4 flex items-start gap-2 rounded-md bg-pole-100 px-4 py-3 text-sm font-medium text-pole-600"
          >
            <Icon name="alert" :size="18" class="mt-0.5" />
            <span>{{ formError }}</span>
          </div>

          <form class="mt-5 space-y-4" novalidate @submit.prevent="onSubmit">
            <div>
              <label for="adm-gmail" class="label">{{ t('auth.gmail') }}</label>
              <input
                id="adm-gmail"
                v-model="form.gmail"
                type="email"
                inputmode="email"
                autocomplete="off"
                :placeholder="t('auth.gmailPlaceholder')"
                class="input"
                :aria-invalid="!!errors.gmail"
                @input="serverGmailError = ''"
                @blur="touched.gmail = true"
              />
              <p v-if="errors.gmail" class="field-error">
                <Icon name="alert" :size="16" class="mt-0.5" />
                {{ t(errors.gmail) }}
              </p>
            </div>

            <PasswordField
              id="adm-password"
              v-model="form.password"
              :label="t('auth.password')"
              autocomplete="new-password"
              meter
              :error="errors.password ? t(errors.password) : ''"
              @blur="touched.password = true"
            />

            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label for="adm-first" class="label">{{ t('auth.firstName') }}</label>
                <input
                  id="adm-first"
                  v-model="form.first_name"
                  type="text"
                  class="input"
                  :aria-invalid="!!errors.first_name"
                  @blur="touched.first_name = true"
                />
                <p v-if="errors.first_name" class="field-error">
                  <Icon name="alert" :size="16" class="mt-0.5" />
                  {{ t(errors.first_name) }}
                </p>
              </div>
              <div>
                <label for="adm-last" class="label">{{ t('auth.lastName') }}</label>
                <input
                  id="adm-last"
                  v-model="form.last_name"
                  type="text"
                  class="input"
                  :aria-invalid="!!errors.last_name"
                  @blur="touched.last_name = true"
                />
                <p v-if="errors.last_name" class="field-error">
                  <Icon name="alert" :size="16" class="mt-0.5" />
                  {{ t(errors.last_name) }}
                </p>
              </div>
            </div>

            <div>
              <label for="adm-birth" class="label">{{ t('auth.birthDate') }}</label>
              <input
                id="adm-birth"
                v-model="form.birth_date"
                type="date"
                :max="today"
                class="input"
                :aria-invalid="!!errors.birth_date"
                @blur="touched.birth_date = true"
              />
              <p v-if="errors.birth_date" class="field-error">
                <Icon name="alert" :size="16" class="mt-0.5" />
                {{ t(errors.birth_date) }}
              </p>
            </div>

            <div>
              <label for="adm-nid" class="label">{{ t('admin.nationalId') }}</label>
              <input
                id="adm-nid"
                v-model="form.national_id"
                type="text"
                inputmode="numeric"
                maxlength="13"
                placeholder="1234567890123"
                class="input"
                :aria-invalid="!!errors.national_id"
                @blur="touched.national_id = true"
              />
              <p v-if="errors.national_id" class="field-error">
                <Icon name="alert" :size="16" class="mt-0.5" />
                {{ t(errors.national_id) }}
              </p>
            </div>

            <button type="submit" class="btn btn-primary w-full" :disabled="submitting">
              {{ submitting ? t('common.working') : t('admin.addBtn') }}
            </button>
          </form>
        </div>
      </section>
    </div>
    <AdminBarberShopModal v-model="shopModalOpen" :barber="editingShopBarber" @saved="loadBarbers" />
  </div>
</template>
