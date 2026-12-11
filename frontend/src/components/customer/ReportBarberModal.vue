<script setup>
import { ref, watch } from 'vue';
import BaseModal from '../BaseModal.vue';
import Icon from '../Icon.vue';
import { customerApi } from '../../api';
import { toast } from '../../composables/useToast';
import { t } from '../../i18n';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  barberId: { type: Number, default: null },
  barberName: { type: String, default: '' },
  bookingId: { type: Number, default: null },
});
const emit = defineEmits(['update:modelValue', 'submitted']);

const REASONS = ['overcharge', 'rude_behavior', 'no_show', 'hygiene', 'other'];

const reason = ref('overcharge');
const extraAmount = ref('');
const details = ref('');
const submitting = ref(false);
const errorText = ref('');

watch(() => props.modelValue, (open) => {
  if (open) {
    reason.value = 'overcharge';
    extraAmount.value = '';
    details.value = '';
    errorText.value = '';
  }
});

async function submit() {
  if (!props.barberId) return;
  const trimmed = details.value.trim();
  if (trimmed.length < 5) {
    errorText.value = t('report.detailsMin');
    return;
  }
  const extraNum = reason.value === 'overcharge' && extraAmount.value !== ''
    ? Number(extraAmount.value)
    : null;
  if (extraNum !== null && (Number.isNaN(extraNum) || extraNum < 0)) {
    errorText.value = t('report.extraInvalid');
    return;
  }

  submitting.value = true;
  errorText.value = '';
  try {
    const created = await customerApi.createReport({
      barber_id: props.barberId,
      booking_id: props.bookingId ?? null,
      reason: reason.value,
      extra_amount: extraNum,
      details: trimmed,
    }, { silent: true });
    toast.success(t('report.submittedToast'));
    emit('submitted', created);
    emit('update:modelValue', false);
  } catch (err) {
    errorText.value = err?.message || t('err.generic');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="`${t('report.modalTitle')}${barberName ? ` · ${barberName}` : ''}`"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form class="space-y-4 p-5" @submit.prevent="submit">
      <p class="text-sm text-ink-600">{{ t('report.modalSubtitle') }}</p>

      <div>
        <label class="label">{{ t('report.reasonLabel') }}</label>
        <div class="grid gap-2 sm:grid-cols-2">
          <button
            v-for="r in REASONS"
            :key="r"
            type="button"
            class="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold ring-1 transition-all"
            :class="
              reason === r
                ? 'bg-rose-500/15 text-rose-600 ring-rose-500 dark:text-rose-400'
                : 'bg-ink-50 text-ink-700 ring-ink-200 hover:bg-ink-100 dark:bg-[#0F1422] dark:text-slate-300 dark:ring-[#26314A]'
            "
            @click="reason = r"
          >
            <Icon name="flag" :size="15" />
            <span>{{ t(`report.reason_${r}`) }}</span>
          </button>
        </div>
      </div>

      <div v-if="reason === 'overcharge'">
        <label for="report-extra" class="label">{{ t('report.extraAmountLabel') }}</label>
        <input
          id="report-extra"
          v-model="extraAmount"
          type="number"
          min="0"
          step="1"
          class="input"
          :placeholder="t('report.extraAmountPlaceholder')"
        />
      </div>

      <div>
        <label for="report-details" class="label">{{ t('report.detailsLabel') }}</label>
        <textarea
          id="report-details"
          v-model="details"
          rows="4"
          class="input min-h-24 py-3"
          :placeholder="t('report.detailsPlaceholder')"
          required
        />
      </div>

      <p v-if="errorText" class="field-error">
        <Icon name="alert" :size="16" />
        <span>{{ errorText }}</span>
      </p>

      <div class="flex justify-end gap-2 pt-2">
        <button type="button" class="btn btn-secondary btn-sm" @click="emit('update:modelValue', false)">
          {{ t('common.cancel') }}
        </button>
        <button type="submit" class="btn btn-danger btn-sm" :disabled="submitting">
          <Icon name="flag" :size="15" />
          {{ submitting ? t('common.working') : t('report.submitBtn') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>
