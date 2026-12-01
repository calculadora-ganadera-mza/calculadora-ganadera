<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import { ApiError } from '@/api/errors'
import { loadCurrentUser, resendVerification, verifyEmail } from '@/api/users'
import { useAuthStore } from '@/stores/auth'

const { user } = storeToRefs(useAuthStore())
const code = ref('')
// Pedido en curso: mientras dura, los dos botones quedan deshabilitados
const pending = ref<'verify' | 'resend' | null>(null)
const error = ref('')
const sent = ref(false)
// En el celular, si el formulario del código está a la vista
const open = ref(false)

async function verify() {
  error.value = ''
  sent.value = false
  if (!/^\d{6}$/.test(code.value)) {
    error.value = 'El código tiene 6 dígitos.'
    return
  }
  pending.value = 'verify'
  try {
    await verifyEmail(code.value)
    // Con el usuario actualizado, el aviso desaparece
    await loadCurrentUser()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'No se pudo verificar el correo.'
  } finally {
    pending.value = null
  }
}

async function resend() {
  error.value = ''
  sent.value = false
  pending.value = 'resend'
  try {
    await resendVerification()
    code.value = ''
    sent.value = true
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'No se pudo enviar el código.'
  } finally {
    pending.value = null
  }
}
</script>

<template>
  <section
    v-if="user && !user.email_verified"
    class="verification notice"
    :class="{ open }"
    aria-label="Verificación del correo"
  >
    <div class="summary">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path
          d="M12 3l9 16H3zM12 10v4M12 17h.01"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <p>
        <strong>Falta verificar el correo.</strong>
        <span class="sent-to"> Código enviado a {{ user.email }}.</span>
      </p>
      <!-- En el celular el formulario queda a un toque -->
      <button
        type="button"
        class="btn toggle"
        :aria-expanded="open"
        aria-controls="verification-form"
        @click="open = !open"
      >
        {{ open ? 'Ocultar' : 'Verificar' }}
      </button>
    </div>
    <form id="verification-form" class="row" novalidate @submit.prevent="verify">
      <label for="verification-code">Código</label>
      <input
        id="verification-code"
        v-model.trim="code"
        type="text"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="6"
      />
      <button class="btn btn-primary" type="submit" :disabled="pending !== null">
        {{ pending === 'verify' ? 'Verificando…' : 'Verificar' }}
      </button>
      <button class="text-button" type="button" :disabled="pending !== null" @click="resend">
        {{ pending === 'resend' ? 'Enviando…' : 'Enviar un código nuevo' }}
      </button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="sent" class="sent" role="status">Se envió un código nuevo.</p>
  </section>
</template>

<style scoped>
.verification {
  display: grid;
  gap: 12px;
  color: var(--color-text);
}

.summary {
  display: flex;
  align-items: center;
  gap: 12px;
}

.summary svg {
  flex: none;
  color: var(--color-warning);
}

.summary p {
  flex: 1;
}

.sent-to {
  display: none;
}

/* Celular: el formulario aparece al tocar «Verificar» */
.row {
  display: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.open .row {
  display: flex;
}

label {
  font-weight: 600;
}

input {
  width: 140px;
  min-height: 48px;
  padding: 0 14px;
  border: 1.5px solid var(--color-field-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  letter-spacing: 0.15em;
}

.text-button {
  min-height: 48px;
}

.text-button:disabled {
  opacity: 0.6;
  cursor: default;
}

.sent {
  color: var(--color-success);
}

/* Computadora: todo a la vista, en una sola franja */
@media (min-width: 768px) {
  .sent-to {
    display: inline;
  }

  .toggle {
    display: none;
  }

  .row {
    display: flex;
  }
}
</style>
