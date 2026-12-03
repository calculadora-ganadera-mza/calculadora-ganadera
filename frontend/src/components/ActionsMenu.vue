<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// Acciones de una pantalla: en la computadora quedan a la vista; en el celular,
// detrás de «Opciones». Son los mismos botones en los dos casos.
// collapsible: false las deja siempre a la vista, por ejemplo si hay una sola.
withDefaults(defineProps<{ collapsible?: boolean }>(), { collapsible: true })

const open = ref(false)
const root = ref<HTMLElement>()
const toggle = ref<HTMLButtonElement>()

function close() {
  open.value = false
}

// Con Escape se cierra y el foco vuelve a «Opciones»
function closeWithKeyboard() {
  if (!open.value) return
  close()
  toggle.value?.focus()
}

// Se cierra al elegir una acción o al llevar el foco fuera del menú
function onFocusOut(event: FocusEvent) {
  if (!root.value?.contains(event.relatedTarget as Node | null)) close()
}

// En el iPhone tocar un botón no le da el foco, así que focusout no alcanza:
// el menú también se cierra al tocar fuera de él
function closeOnOutsideTap(event: PointerEvent) {
  if (open.value && !root.value?.contains(event.target as Node)) close()
}

onMounted(() => document.addEventListener('pointerdown', closeOnOutsideTap))
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeOnOutsideTap))
</script>

<template>
  <div
    ref="root"
    class="actions-menu"
    :class="{ open, collapsible }"
    @focusout="onFocusOut"
    @keydown.esc="closeWithKeyboard"
  >
    <button
      v-if="collapsible"
      ref="toggle"
      type="button"
      class="btn toggle"
      :aria-expanded="open"
      aria-controls="screen-actions"
      @click="open = !open"
    >
      Opciones
    </button>
    <div id="screen-actions" class="menu" @click="close">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.actions-menu {
  position: relative;
}

.menu {
  display: flex;
  gap: 8px;
}

/* Celular: el menú se abre debajo de «Opciones», sobre el contenido */
@media (max-width: 767px) {
  .collapsible .menu {
    display: none;
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 950;
    flex-direction: column;
    min-width: 220px;
    padding: 8px;
    border: 1px solid var(--color-border);
    border-radius: 14px;
    background: var(--color-surface);
    box-shadow: 0 8px 24px rgb(0 0 0 / 18%);
  }

  .collapsible.open .menu {
    display: flex;
  }

  /* Dentro del menú, los botones van con los colores de siempre, no los de
     la banda roja */
  .actions-menu.collapsible .menu :deep(.btn) {
    justify-content: flex-start;
    border-color: var(--color-field-border);
    background: var(--color-surface);
    color: var(--color-text);
  }

  .actions-menu.collapsible .menu :deep(.btn-danger) {
    border-color: var(--color-danger);
    color: var(--color-danger);
  }
}

@media (min-width: 768px) {
  .toggle {
    display: none;
  }

  .menu {
    flex-wrap: wrap;
    gap: 12px;
  }
}
</style>
