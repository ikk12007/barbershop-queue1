<script setup>
import { computed } from 'vue';
import { useAuth, homeFor } from '../composables/useAuth';
import { t } from '../i18n';

const { isAuthenticated, role } = useAuth();
const target = computed(() => (isAuthenticated.value ? homeFor(role.value) : '/login'));
</script>

<template>
  <section class="page flex min-h-[60vh] flex-col items-center justify-center py-12 text-center">
    <p class="font-display text-6xl font-bold text-ink-300">404</p>
    <h1 class="mt-2 text-3xl">{{ t('notFound.title') }}</h1>
    <p class="mt-2 max-w-md text-ink-600">{{ t('notFound.body') }}</p>
    <RouterLink :to="target" class="btn btn-primary mt-6">{{ t('notFound.cta') }}</RouterLink>
  </section>
</template>
