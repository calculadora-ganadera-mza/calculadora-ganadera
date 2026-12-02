<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

// Encabezado de cada pantalla: en el celular es la banda roja de arriba, con la
// flecha para volver; en la computadora, el título con sus acciones al costado.
// subtitle: uno o varios datos; cada uno va en su propio span, separados por
// espacio y no con comas
const props = defineProps<{
  title: string
  subtitle?: string | string[]
  back?: RouteLocationRaw
  backLabel?: string
}>()
const subtitleParts = computed(() => [props.subtitle ?? []].flat().filter((part) => part !== ''))
</script>

<template>
  <header class="page-header" :class="{ 'with-back': back }">
    <RouterLink v-if="back" :to="back" class="back" :aria-label="backLabel ?? 'Volver'">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path
          d="M15 18l-6-6 6-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </RouterLink>
    <div class="titles">
      <div class="title-row">
        <h1>{{ title }}</h1>
        <slot name="title-extra" />
      </div>
      <p v-if="subtitleParts.length || $slots.subtitle" class="subtitle">
        <slot name="subtitle">
          <span v-for="part in subtitleParts" :key="part">{{ part }}</span>
        </slot>
      </p>
    </div>
    <div v-if="$slots.actions" class="actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
/* Celular: banda roja pegada arriba, de borde a borde */
.page-header {
  order: -1;
  position: sticky;
  top: 0;
  z-index: 900;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: var(--header-height);
  margin: 0 -16px;
  padding: 8px 16px;
  background: var(--color-brand);
  color: var(--color-on-brand);
}

.page-header.with-back {
  padding-left: 4px;
}

.back {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  color: var(--color-on-brand);
}

.titles {
  flex: 1;
  min-width: 0;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

h1 {
  font-size: 1.25rem;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.subtitle {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.6em;
  color: var(--color-on-brand-muted);
  font-size: 0.95rem;
}

.actions {
  flex: none;
  display: flex;
  gap: 8px;
}

/* Los botones de la banda roja van con borde blanco */
.actions :deep(.btn) {
  min-height: 44px;
  padding: 0 14px;
  border-color: var(--color-on-brand);
  background: transparent;
  color: var(--color-on-brand);
  font-size: 0.95rem;
}

.actions :deep(.btn-primary) {
  background: var(--color-on-brand);
  color: var(--color-brand);
}

.subtitle :deep(a) {
  color: var(--color-on-brand);
}

/* Computadora: título rojo grande y acciones a la derecha */
@media (min-width: 768px) {
  .page-header {
    position: static;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    min-height: 0;
    margin: 0;
    padding: 0;
    background: none;
    color: var(--color-text);
  }

  .page-header.with-back {
    padding-left: 0;
  }

  /* Con base de 20rem: si el título y los botones no entran juntos, los
     botones bajan a la línea siguiente en vez de aplastar el título */
  .titles {
    flex: 1 1 20rem;
  }

  .back {
    display: none;
  }

  h1 {
    color: var(--color-brand-text);
    font-size: 1.9rem;
  }

  .subtitle {
    margin-top: 4px;
    color: var(--color-text-muted);
    font-size: 1.05rem;
  }

  .subtitle :deep(a) {
    color: var(--color-primary);
    font-weight: 600;
  }

  .actions {
    flex-wrap: wrap;
    gap: 12px;
  }

  .actions :deep(.btn) {
    min-height: 48px;
    padding: 0 20px;
    border-color: var(--color-field-border);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: 1rem;
  }

  .actions :deep(.btn-primary) {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-on-primary);
  }
}
</style>
