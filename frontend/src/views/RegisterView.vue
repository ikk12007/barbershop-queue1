<script setup>
import { reactive, ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAuth } from '../composables/useAuth';
import {
  validateGmail,
  validatePassword,
  validatePersonName,
  validateBirthDate,
  localDateString,
} from '../utils/validators';
import { errorText } from '../api/http';
import { t } from '../i18n';
import PasswordField from '../components/PasswordField.vue';
import Icon from '../components/Icon.vue';

const router = useRouter();
const { register } = useAuth();
const today = localDateString();

const form = reactive({
  gmail: '',
  password: '',
  first_name: '',
  last_name: '',
  birth_date: '',
});
const touched = reactive({
  gmail: false,
  password: false,
  first_name: false,
  last_name: false,
  birth_date: false,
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
}));

function onGmailInput() {
  if (serverGmailError.value) serverGmailError.value = '';
}

async function onSubmit() {
  for (const key of Object.keys(touched)) touched[key] = true;
  serverGmailError.value = '';
  formError.value = '';

  const checks = [
    ['reg-gmail', validateGmail(form.gmail)],
    ['reg-password', validatePassword(form.password)],
    ['reg-first', validatePersonName(form.first_name)],
    ['reg-last', validatePersonName(form.last_name)],
    ['reg-birth', validateBirthDate(form.birth_date, today)],
  ];
  const firstBad = checks.find(([, err]) => err);
  if (firstBad) {
    document.getElementById(firstBad[0])?.focus();
    return;
  }

  submitting.value = true;
  try {
    await register(form);
    await router.replace('/radar');
  } catch (err) {
    if (err?.code === 'GMAIL_TAKEN') {
      serverGmailError.value = 'err.GMAIL_TAKEN';
      document.getElementById('reg-gmail')?.focus();
    } else {
      formError.value = errorText(err);
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="page py-8 sm:py-12">
    <div class="mx-auto max-w-md">
      <div class="tile p-6 sm:p-8">
        <h1 class="text-3xl">{{ t('auth.registerTitle') }}</h1>
        <p class="mt-2 text-ink-600">{{ t('auth.registerSubtitle') }}</p>

        <div
          v-if="formError"
          role="alert"
          class="mt-5 flex items-start gap-2.5 rounded-md bg-pole-100 px-4 py-3 text-sm font-medium text-pole-600"
        >
          <Icon name="alert" :size="18" class="mt-0.5" />
          <span>{{ formError }}</span>
        </div>

        <form class="mt-6 space-y-5" novalidate @submit.prevent="onSubmit">
          <div>
            <label for="reg-gmail" class="label">{{ t('auth.gmail') }}</label>
            <input
              id="reg-gmail"
              v-model="form.gmail"
              type="email"
              inputmode="email"
              autocomplete="email"
              :placeholder="t('auth.gmailPlaceholder')"
              class="input"
              :aria-invalid="!!errors.gmail"
              aria-describedby="reg-gmail-err"
              @input="onGmailInput"
              @blur="touched.gmail = true"
            />
            <div id="reg-gmail-err">
              <p v-if="errors.gmail" class="field-error">
                <Icon name="alert" :size="16" class="mt-0.5" />
                {{ t(errors.gmail) }}
              </p>
            </div>
          </div>

          <PasswordField
            id="reg-password"
            v-model="form.password"
            :label="t('auth.password')"
            autocomplete="new-password"
            meter
            :error="errors.password ? t(errors.password) : ''"
            @blur="touched.password = true"
          />

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="reg-first" class="label">{{ t('auth.firstName') }}</label>
              <input
                id="reg-first"
                v-model="form.first_name"
                type="text"
                autocomplete="given-name"
                class="input"
                :aria-invalid="!!errors.first_name"
                aria-describedby="reg-first-err"
                @blur="touched.first_name = true"
              />
              <div id="reg-first-err">
                <p v-if="errors.first_name" class="field-error">
                  <Icon name="alert" :size="16" class="mt-0.5" />
                  {{ t(errors.first_name) }}
                </p>
              </div>
            </div>

            <div>
              <label for="reg-last" class="label">{{ t('auth.lastName') }}</label>
              <input
                id="reg-last"
                v-model="form.last_name"
                type="text"
                autocomplete="family-name"
                class="input"
                :aria-invalid="!!errors.last_name"
                aria-describedby="reg-last-err"
                @blur="touched.last_name = true"
              />
              <div id="reg-last-err">
                <p v-if="errors.last_name" class="field-error">
                  <Icon name="alert" :size="16" class="mt-0.5" />
                  {{ t(errors.last_name) }}
                </p>
              </div>
            </div>
          </div>

          <div>
            <label for="reg-birth" class="label">{{ t('auth.birthDate') }}</label>
            <input
              id="reg-birth"
              v-model="form.birth_date"
              type="date"
              :max="today"
              autocomplete="bday"
              class="input"
              :aria-invalid="!!errors.birth_date"
              aria-describedby="reg-birth-err"
              @blur="touched.birth_date = true"
            />
            <div id="reg-birth-err">
              <p v-if="errors.birth_date" class="field-error">
                <Icon name="alert" :size="16" class="mt-0.5" />
                {{ t(errors.birth_date) }}
              </p>
            </div>
          </div>

          <button type="submit" class="btn btn-primary w-full" :disabled="submitting">
            {{ submitting ? t('common.working') : t('auth.registerBtn') }}
          </button>
        </form>

        <p class="mt-6 text-center text-[15px] text-ink-600">
          {{ t('auth.hasAccount') }}
          <RouterLink to="/login" class="font-semibold text-tide-600 underline hover:text-tide-700">
            {{ t('auth.goLogin') }}
          </RouterLink>
        </p>
      </div>
    </div>
  </section>
</template>
