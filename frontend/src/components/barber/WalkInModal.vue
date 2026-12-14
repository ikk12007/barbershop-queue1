<script setup>
import { ref, watch } from 'vue';
import BaseModal from '../BaseModal.vue';
import Icon from '../Icon.vue';
import { barberApi, customerApi } from '../../api';
import { errorText } from '../../api/http';
import { toast } from '../../composables/useToast';
import { formatMoney, formatMinutes } from '../../utils/format';
import { t } from '../../i18n';

const props = defineProps({
  modelValue: Boolean,
});
const emit = defineEmits(['update:modelValue', 'added']);

const haircuts = ref([]);
const loadingList = ref(false);
const selectedHaircutId = ref(null);
const customerName = ref('');
const note = ref('');
const submitting = ref(false);
const errorMsg = ref('');

async function loadHaircuts() {
  if (haircuts.value.length) return;
  loadingList.value = true;
  try {
    haircuts.value = (await customerApi.haircuts({ silent: true })) ?? [];
  } finally {
    loadingList.value = false;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      selectedHaircutId.value = null;
      customerName.value = '';
      note.value = '';
      errorMsg.value = '';
      loadHaircuts();
    }
  },
);

async function submit() {
  if (!selectedHaircutId.value || submitting.value) return;
  submitting.value = true;
  errorMsg.value = '';
  try {
    const payload = { haircut_id: selectedHaircutId.value };
    if (customerName.value.trim()) payload.customer_name = customerName.value.trim();
    if (note.value.trim()) payload.note = note.value.trim();
    const created = await barberApi.addWalkIn(payload, { silent: true });
    toast.success(t('walkin.addedToast', { n: created.queue_number }));
    emit('update:modelValue', false);
    emit('added', created);
  } catch (err) {
    errorMsg.value = errorText(err);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="t('walkin.title')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4 p-5">
      <p class="text-sm text-ink-600">{{ t('walkin.subtitle') }}</p>

      <div
        v-if="errorMsg"
        role="alert"
        class="flex items-start gap-2 rounded-md bg-pole-100 px-4 py-3 text-sm font-medium text-pole-600"
      >
        <Icon name="alert" :size="18" class="mt-0.5" />
        <span>{{ errorMsg }}</span>
      </div>

      <div>
        <label for="walkin-name" class="label">{{ t('walkin.nameLabel') }}</label>
        <input
          id="walkin-name"
          v-model="customerName"
          type="text"
          maxlength="60"
          :placeholder="t('walkin.namePlaceholder')"
          class="input"
        />
      </div>

      <div>
        <label for="walkin-note" class="label">{{ t('note.label') }}</label>
        <input
          id="walkin-note"
          v-model="note"
          type="text"
          maxlength="200"
          :placeholder="t('note.placeholder')"
          class="input"
        />
      </div>

      <div>
        <p class="label">{{ t('walkin.styleLabel') }}</p>
        <div v-if="loadingList" class="space-y-2">
          <div v-for="i in 3" :key="i" class="skeleton h-14 w-full" />
        </div>
        <div v-else class="space-y-2" role="radiogroup" :aria-label="t('walkin.styleLabel')">
          <button
            v-for="h in haircuts"
            :key="h.id"
            type="button"
            role="radio"
            :aria-checked="selectedHaircutId === h.id"
            class="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg bg-white px-4 py-3 text-left ring-1 transition-all"
            :class="selectedHaircutId === h.id ? 'ring-2 ring-pole-500 bg-pole-100/30' : 'ring-ink-200 hover:ring-ink-400'"
            @click="selectedHaircutId = h.id"
          >
            <div class="min-w-0">
              <p class="font-semibold text-ink-900">{{ h.name }}</p>
              <p class="text-xs text-ink-500">{{ formatMinutes(h.duration_minutes) }}</p>
            </div>
            <span class="shrink-0 font-bold text-ink-900">{{ formatMoney(h.price) }}</span>
          </button>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="submitting"
          @click="emit('update:modelValue', false)"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!selectedHaircutId || submitting"
          @click="submit"
        >
          {{ submitting ? t('common.working') : t('walkin.submitBtn') }}
        </button>
      </div>
    </template>
  </BaseModal>
</template>
