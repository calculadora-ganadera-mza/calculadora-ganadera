<script setup lang="ts">
import { RouterLink } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
</script>

<template>
  <div class="page">
    <PageHeader title="Página no encontrada" />
    <section class="panel not-found">
      <svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
        <path
          d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <p>La dirección no existe o el elemento se borró.</p>
      <RouterLink to="/" class="btn btn-primary">Volver al inicio</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.not-found {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 32px 20px;
  color: var(--color-text-muted);
  text-align: center;
}

.not-found p {
  color: var(--color-text);
  font-size: 1.1rem;
}

@media (min-width: 768px) {
  .not-found {
    max-width: 560px;
  }
}
</style>
