<script setup>
import { ref, computed, onMounted } from 'vue';
import { barberApi, customerApi } from '../../api';
import { compressImageFile } from '../../utils/imageUpload';
import { toast } from '../../composables/useToast';
import { errorText } from '../../api/http';
import { formatMoney, formatMinutes } from '../../utils/format';
import { t } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import Icon from '../Icon.vue';

const loading = ref(true);
const haircuts = ref([]);
const skills = ref([]);
const avatarUrl = ref(null);
const savingId = ref(null);
const savingAvatar = ref(false);
const avatarInput = ref(null);

const skillMap = computed(() => new Map(skills.value.map((s) => [s.haircut_id, s])));

async function load() {
  loading.value = true;
  try {
    const [hList, sList, loc] = await Promise.all([
      customerApi.haircuts({ silent: true }),
      barberApi.skills({ silent: true }),
      barberApi.getLocation({ silent: true }),
    ]);
    haircuts.value = hList ?? [];
    skills.value = sList ?? [];
    avatarUrl.value = loc?.avatar_url ?? null;
  } finally {
    loading.value = false;
  }
}

async function onAvatarPick(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  savingAvatar.value = true;
  try {
    const dataUrl = await compressImageFile(file, { maxDim: 400, quality: 0.8 });
    const res = await barberApi.setAvatar(dataUrl, { silent: true });
    avatarUrl.value = res?.avatar_url ?? dataUrl;
    toast.success(t('portfolio.avatarSaved'));
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    savingAvatar.value = false;
  }
}

async function clearAvatar() {
  savingAvatar.value = true;
  try {
    await barberApi.setAvatar(null, { silent: true });
    avatarUrl.value = null;
    toast.info(t('portfolio.avatarRemoved'));
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    savingAvatar.value = false;
  }
}

async function enableSkill(haircut) {
  savingId.value = haircut.id;
  try {
    await barberApi.saveSkill(haircut.id, haircut.image_url || null, { silent: true });
    toast.success(t('portfolio.skillAdded', { name: haircut.name }));
    await load();
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    savingId.value = null;
  }
}

async function removeSkill(haircut) {
  savingId.value = haircut.id;
  try {
    await barberApi.deleteSkill(haircut.id, { silent: true });
    toast.info(t('portfolio.skillRemoved', { name: haircut.name }));
    await load();
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    savingId.value = null;
  }
}

async function onSkillPhotoPick(haircut, e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  savingId.value = haircut.id;
  try {
    const dataUrl = await compressImageFile(file, { maxDim: 800, quality: 0.78 });
    await barberApi.saveSkill(haircut.id, dataUrl, { silent: true });
    toast.success(t('portfolio.photoSaved'));
    await load();
  } catch (err) {
    toast.warning(errorText(err));
  } finally {
    savingId.value = null;
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-5">
    <!-- Barber Avatar Card -->
    <div class="tile p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <img
            v-if="avatarUrl"
            :src="avatarUrl"
            :alt="t('portfolio.avatarTitle')"
            class="size-16 rounded-full object-cover ring-2 ring-ink-200"
          />
          <div v-else class="grid size-16 place-items-center rounded-full bg-ink-100 text-ink-500">
            <Icon name="user" :size="28" />
          </div>
          <div>
            <h2 class="text-xl">{{ t('portfolio.avatarTitle') }}</h2>
            <p class="mt-0.5 text-sm text-ink-600">{{ t('portfolio.avatarHint') }}</p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <input ref="avatarInput" type="file" accept="image/*" class="hidden" @change="onAvatarPick" />
          <button type="button" class="btn btn-dark btn-sm" :disabled="savingAvatar" @click="avatarInput?.click()">
            <Icon name="upload" :size="16" />
            {{ savingAvatar ? t('common.saving') : t('portfolio.uploadAvatar') }}
          </button>
          <button v-if="avatarUrl" type="button" class="btn btn-secondary btn-sm" :disabled="savingAvatar" @click="clearAvatar">
            {{ t('common.remove') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Skills & Portfolio Photos Grid -->
    <div class="tile p-5">
      <div class="mb-4">
        <h2 class="text-xl">{{ t('portfolio.heading') }}</h2>
        <p class="mt-0.5 text-sm text-ink-600">{{ t('portfolio.subtitle') }}</p>
      </div>

      <div v-if="loading" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div v-for="i in 6" :key="i" class="skeleton h-56 w-full" />
      </div>

      <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="h in haircuts"
          :key="h.id"
          class="flex flex-col overflow-hidden rounded-lg ring-1 transition-colors"
          :class="skillMap.has(h.id) ? 'bg-white ring-tide-500 dark:bg-ink-900' : 'bg-ink-50 opacity-80 ring-ink-200 dark:bg-ink-800/50'"
        >
          <div class="relative aspect-[4/3] w-full overflow-hidden bg-ink-100">
            <SafeImage
              :src="skillMap.get(h.id)?.portfolio_image_url || h.image_url"
              :alt="h.name"
            />
            <span
              class="absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
              :class="skillMap.has(h.id) ? 'bg-emerald-600 text-white' : 'bg-ink-900/70 text-white'"
            >
              {{ skillMap.has(h.id) ? t('portfolio.enabledBadge') : t('portfolio.disabledBadge') }}
            </span>
          </div>

          <div class="flex flex-1 flex-col p-3.5">
            <h3 class="text-base font-bold text-ink-900">{{ h.name }}</h3>
            <p class="mt-0.5 text-sm text-ink-600">
              {{ formatMoney(h.price) }} · {{ formatMinutes(h.duration_minutes) }}
            </p>

            <div class="mt-auto flex flex-wrap items-center gap-2 pt-3">
              <template v-if="skillMap.has(h.id)">
                <label class="btn btn-dark btn-sm flex-1 cursor-pointer">
                  <Icon name="camera" :size="15" />
                  {{ savingId === h.id ? t('common.saving') : t('portfolio.uploadPhoto') }}
                  <input
                    type="file"
                    accept="image/*"
                    class="hidden"
                    :disabled="savingId === h.id"
                    @change="onSkillPhotoPick(h, $event)"
                  />
                </label>
                <button
                  type="button"
                  class="btn btn-secondary btn-sm"
                  :disabled="savingId === h.id"
                  @click="removeSkill(h)"
                >
                  <Icon name="trash" :size="15" />
                </button>
              </template>
              <button
                v-else
                type="button"
                class="btn btn-primary btn-sm w-full"
                :disabled="savingId === h.id"
                @click="enableSkill(h)"
              >
                <Icon name="plus" :size="15" />
                {{ t('portfolio.addSkill') }}
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>
