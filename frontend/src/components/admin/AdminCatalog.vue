<script setup>
import { ref, reactive, onMounted } from 'vue';
import { adminApi } from '../../api';
import { compressImageFile } from '../../utils/imageUpload';
import { toast } from '../../composables/useToast';
import { errorText } from '../../api/http';
import { formatMoney, formatMinutes } from '../../utils/format';
import { t } from '../../i18n';
import SafeImage from '../SafeImage.vue';
import ConfirmDialog from '../ConfirmDialog.vue';
import Icon from '../Icon.vue';

const haircuts = ref([]);
const loading = ref(true);
const submitting = ref(false);
const editingId = ref(null);
const deleteTarget = ref(null);
const deleting = ref(false);
const formError = ref('');

const form = reactive({
  name: '',
  description: '',
  price: 200,
  duration_minutes: 30,
  image_url: '',
});

async function load() {
  loading.value = true;
  try {
    haircuts.value = (await adminApi.haircuts({ silent: true })) ?? [];
  } finally {
    loading.value = false;
  }
}

function resetForm() {
  editingId.value = null;
  form.name = '';
  form.description = '';
  form.price = 200;
  form.duration_minutes = 30;
  form.image_url = '';
  formError.value = '';
}

function startEdit(h) {
  editingId.value = h.id;
  form.name = h.name;
  form.description = h.description || '';
  form.price = Number(h.price);
  form.duration_minutes = Number(h.duration_minutes);
  form.image_url = h.image_url || '';
  formError.value = '';
}

async function onPickPhoto(e) {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    form.image_url = await compressImageFile(file, { maxDim: 800, quality: 0.78 });
  } catch {
    toast.warning(t('chat.imageError'));
  }
}

async function onSubmit() {
  formError.value = '';
  if (!form.name.trim()) {
    formError.value = t('catalog.nameRequired');
    return;
  }
  submitting.value = true;
  try {
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      duration_minutes: Math.round(Number(form.duration_minutes)),
      image_url: form.image_url.trim() || null,
    };
    if (editingId.value) {
      await adminApi.updateHaircut(editingId.value, payload, { silent: true });
      toast.success(t('catalog.updatedToast'));
    } else {
      await adminApi.createHaircut(payload, { silent: true });
      toast.success(t('catalog.createdToast'));
    }
    resetForm();
    await load();
  } catch (err) {
    formError.value = errorText(err);
  } finally {
    submitting.value = false;
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  deleting.value = true;
  try {
    await adminApi.deleteHaircut(deleteTarget.value.id, { silent: true });
    toast.info(t('catalog.deletedToast'));
    if (editingId.value === deleteTarget.value.id) resetForm();
    deleteTarget.value = null;
    await load();
  } catch (err) {
    toast.warning(errorText(err));
    deleteTarget.value = null;
  } finally {
    deleting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-12">
    <!-- Haircut list -->
    <section class="lg:col-span-7">
      <div class="tile overflow-hidden">
        <div class="border-b border-ink-100 px-5 py-4">
          <h2 class="text-xl">{{ t('catalog.listHeading', { n: haircuts.length }) }}</h2>
        </div>

        <div v-if="loading" class="space-y-3 p-5">
          <div v-for="i in 4" :key="i" class="skeleton h-16 w-full" />
        </div>

        <ul v-else class="divide-y divide-ink-100">
          <li v-for="h in haircuts" :key="h.id" class="flex items-center justify-between gap-3 px-5 py-3.5">
            <div class="flex min-w-0 items-center gap-3">
              <div class="size-14 shrink-0 overflow-hidden rounded-md bg-ink-100">
                <SafeImage :src="h.image_url" :alt="h.name" />
              </div>
              <div class="min-w-0">
                <p class="truncate font-semibold text-ink-900">{{ h.name }}</p>
                <p class="text-sm text-ink-600">
                  {{ formatMoney(h.price) }} · {{ formatMinutes(h.duration_minutes) }}
                </p>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <button type="button" class="btn btn-secondary btn-sm" @click="startEdit(h)">
                <Icon name="pencil" :size="15" />
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm text-pole-600 hover:bg-pole-100"
                @click="deleteTarget = h"
              >
                <Icon name="trash" :size="15" />
              </button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <!-- Add / Edit form -->
    <section class="lg:col-span-5">
      <div class="tile p-5 sm:p-6">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-xl">{{ editingId ? t('catalog.editHeading') : t('catalog.addHeading') }}</h2>
          <button v-if="editingId" type="button" class="btn btn-ghost btn-sm" @click="resetForm">
            {{ t('common.cancel') }}
          </button>
        </div>

        <div
          v-if="formError"
          role="alert"
          class="mt-4 flex items-start gap-2 rounded-md bg-pole-100 px-4 py-3 text-sm font-medium text-pole-600"
        >
          <Icon name="alert" :size="18" class="mt-0.5" />
          <span>{{ formError }}</span>
        </div>

        <form class="mt-4 space-y-4" @submit.prevent="onSubmit">
          <div>
            <label for="hc-name" class="label">{{ t('catalog.nameLabel') }}</label>
            <input id="hc-name" v-model="form.name" type="text" maxlength="100" class="input" required />
          </div>

          <div>
            <label for="hc-desc" class="label">{{ t('catalog.descLabel') }}</label>
            <textarea id="hc-desc" v-model="form.description" rows="2" maxlength="2000" class="input min-h-20 py-2.5" />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="hc-price" class="label">{{ t('catalog.priceLabel') }}</label>
              <input id="hc-price" v-model.number="form.price" type="number" min="0" max="100000" step="10" class="input" required />
            </div>
            <div>
              <label for="hc-dur" class="label">{{ t('catalog.durationLabel') }}</label>
              <input id="hc-dur" v-model.number="form.duration_minutes" type="number" min="5" max="480" step="5" class="input" required />
            </div>
          </div>

          <div>
            <label class="label">{{ t('catalog.photoLabel') }}</label>
            <div class="flex items-center gap-3">
              <div class="size-16 shrink-0 overflow-hidden rounded-md bg-ink-100 ring-1 ring-ink-200">
                <SafeImage :src="form.image_url" :alt="form.name || ''" />
              </div>
              <label class="btn btn-secondary btn-sm cursor-pointer">
                <Icon name="upload" :size="15" />
                {{ t('catalog.uploadPhoto') }}
                <input type="file" accept="image/*" class="hidden" @change="onPickPhoto" />
              </label>
            </div>
          </div>

          <button type="submit" class="btn btn-primary w-full" :disabled="submitting">
            {{ submitting ? t('common.saving') : editingId ? t('catalog.saveBtn') : t('catalog.addBtn') }}
          </button>
        </form>
      </div>
    </section>

    <ConfirmDialog
      :model-value="!!deleteTarget"
      :title="t('catalog.deleteTitle')"
      :message="t('catalog.deleteMessage', { name: deleteTarget?.name || '' })"
      :confirm-label="t('common.remove')"
      :cancel-label="t('common.cancel')"
      :loading="deleting"
      @update:model-value="!$event && (deleteTarget = null)"
      @confirm="confirmDelete"
    />
  </div>
</template>
