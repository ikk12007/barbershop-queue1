<script setup>
import { ref, computed } from 'vue';
import Icon from './Icon.vue';
import { passwordChecks, passwordStrength } from '../utils/validators';
import { t } from '../i18n';

const props = defineProps({
  modelValue: { type: String, default: '' },
  id: { type: String, required: true },
  label: { type: String, required: true },
  autocomplete: { type: String, default: 'current-password' },
  error: { type: String, default: '' },
  meter: Boolean,
});
const emit = defineEmits(['update:modelValue', 'blur']);

const visible = ref(false);
const strength = computed(() => passwordStrength(props.modelValue));
const checks = computed(() => passwordChecks(props.modelValue));
const BAR = ['bg-pole-500', 'bg-amber-500', 'bg-tide-500', 'bg-emerald-600'];
const strengthLabel = computed(() => (strength.value.level >= 0 ? t(`v.strength.${strength.value.level}`) : ''));
</script>

<template>
  <div>
    <label :for="id" class="label">{{ label }}</label>
    <div class="relative">
      <input
        :id="id"
        :type="visible ? 'text' : 'password'"
        :value="modelValue"
        :autocomplete="autocomplete"
        class="input pr-12"
        :aria-invalid="!!error"
        :aria-describedby="`${id}-msg`"
        @input="emit('update:modelValue', $event.target.value)"
        @blur="emit('blur')"
      />
      <button
        type="button"
        class="absolute right-1 top-1 grid size-10 place-items-center rounded text-ink-500 hover:text-ink-900"
        :aria-label="visible ? t('v.hidePassword') : t('v.showPassword')"
        :aria-pressed="visible"
        @click="visible = !visible"
      >
        <Icon :name="visible ? 'eye-off' : 'eye'" :size="20" />
      </button>
    </div>

    <div :id="`${id}-msg`">
      <p v-if="error" class="field-error"><Icon name="alert" :size="16" class="mt-0.5" />{{ error }}</p>
    </div>

    <div v-if="meter && modelValue" class="mt-3">
      <div class="flex gap-1.5" aria-hidden="true">
        <span
          v-for="i in 4"
          :key="i"
          class="h-1.5 flex-1 rounded-full"
          :class="i - 1 <= strength.level ? BAR[strength.level] : 'bg-ink-200'"
        />
      </div>
      <p class="mt-1.5 text-sm font-semibold text-ink-700" aria-live="polite">
        {{ t('v.strengthLabel', { label: strengthLabel }) }}
      </p>
      <ul class="mt-2 space-y-1">
        <li v-for="c in checks" :key="c.key" class="flex items-center gap-2 text-sm" :class="c.ok ? 'text-emerald-700' : 'text-ink-500'">
          <Icon :name="c.ok ? 'check-circle' : 'info'" :size="16" />
          {{ t(`v.pw.${c.key}`) }}
        </li>
      </ul>
    </div>
  </div>
</template>
