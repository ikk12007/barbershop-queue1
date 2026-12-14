<script setup>
import { reactive, ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuth, homeFor, safeRedirect } from '../composables/useAuth';
import { validateGmail, validateLoginPassword } from '../utils/validators';
import { errorText } from '../api/http';
import { t } from '../i18n';
import PasswordField from '../components/PasswordField.vue';
import HowItWorks from '../components/HowItWorks.vue';
import Icon from '../components/Icon.vue';

const route = useRoute();
const router = useRouter();
const { login } = useAuth();

const form = reactive({ gmail: '', password: '', keep: false });
const touched = reactive({ gmail: false, password: false });
const submitting = ref(false);
const formError = ref('');

const gmailError = computed(() => (touched.gmail ? validateGmail(form.gmail) : ''));
const passwordError = computed(() => (touched.password ? validateLoginPassword(form.password) : ''));

async function onSubmit() {
  touched.gmail = true;
  touched.password = true;
  formError.value = '';

  const gErr = validateGmail(form.gmail);
  const pErr = validateLoginPassword(form.password);
  if (gErr || pErr) {
    document.getElementById(gErr ? 'login-gmail' : 'login-password')?.focus();
    return;
  }

  submitting.value = true;
  try {
    const user = await login({ gmail: form.gmail, password: form.password, keep: form.keep });
    const next = safeRedirect(route.query.redirect) || homeFor(user?.role);
    await router.replace(next);
  } catch (err) {
    formError.value = errorText(err);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="page space-y-8 py-8 sm:py-12">
    <div class="mx-auto max-w-md">
      <div class="tile p-6 sm:p-8">
        <h1 class="text-3xl">{{ t('auth.loginTitle') }}</h1>
        <p class="mt-2 text-ink-600">{{ t('auth.loginSubtitle') }}</p>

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
            <label for="login-gmail" class="label">{{ t('auth.gmail') }}</label>
            <input
              id="login-gmail"
              v-model="form.gmail"
              type="email"
              inputmode="email"
              autocomplete="email"
              :placeholder="t('auth.gmailPlaceholder')"
              class="input"
              :aria-invalid="!!gmailError"
              aria-describedby="login-gmail-err"
              @blur="touched.gmail = true"
            />
            <div id="login-gmail-err">
              <p v-if="gmailError" class="field-error">
                <Icon name="alert" :size="16" class="mt-0.5" />
                {{ t(gmailError) }}
              </p>
            </div>
          </div>

          <PasswordField
            id="login-password"
            v-model="form.password"
            :label="t('auth.password')"
            autocomplete="current-password"
            :error="passwordError ? t(passwordError) : ''"
            @blur="touched.password = true"
          />

          <div class="rounded-md bg-ink-50 p-3.5 ring-1 ring-ink-200">
            <label class="flex min-h-6 cursor-pointer items-start gap-3">
              <input
                v-model="form.keep"
                type="checkbox"
                class="mt-1 size-5 rounded border-ink-300 accent-ink-900"
              />
              <span>
                <span class="block text-[15px] font-semibold text-ink-900">{{ t('auth.keepSignedIn') }}</span>
                <span class="block text-sm text-ink-500">{{ t('auth.keepHint') }}</span>
              </span>
            </label>
          </div>

          <button type="submit" class="btn btn-primary w-full" :disabled="submitting">
            {{ submitting ? t('common.working') : t('auth.loginBtn') }}
          </button>
        </form>

        <p class="mt-6 text-center text-[15px] text-ink-600">
          {{ t('auth.noAccount') }}
          <RouterLink to="/register" class="font-semibold text-tide-600 underline hover:text-tide-700">
            {{ t('auth.goRegister') }}
          </RouterLink>
        </p>

        <div class="mt-5 border-t border-ink-100 pt-4 text-center">
          <RouterLink
            to="/display"
            class="btn btn-secondary btn-sm w-full"
          >
            <Icon name="tv" :size="16" />
            {{ t('display.loginBanner') }}
          </RouterLink>
        </div>
      </div>
    </div>

    <HowItWorks />
  </section>
</template>
