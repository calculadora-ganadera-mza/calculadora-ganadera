<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { requestPasswordReset, resetPassword } from '../api/auth'
import { ApiError } from '../api/errors'
import AuthLayout from '../components/AuthLayout.vue'

const router = useRouter()
const emailInput = ref<HTMLInputElement>()
const email = ref('')
const code = ref('')
const password = ref('')
const codeSent = ref(false)
// Acción en curso: mientras dura, todos los botones quedan deshabilitados
const pending = ref<'send' | 'reset' | null>(null)
const error = ref('')
const notice = ref('')

function showCodeStep() {
  codeSent.value = true
  error.value = ''
  notice.value = ''
}

async function sendCode() {
  error.value = ''
  notice.value = ''
  if (emailInput.value && !emailInput.value.reportValidity()) return
  if (email.value.length < 5 || email.value.length > 100) {
    error.value = 'El correo no es válido.'
    return
  }
  pending.value = 'send'
  try {
    await requestPasswordReset(email.value)
    codeSent.value = true
    code.value = ''
    notice.value = 'Si el correo tiene una cuenta registrada, enviamos un código de 6 dígitos.'
  } catch (err) {
    error.value =
      err instanceof ApiError
        ? err.message
        : 'No se pudo pedir el código. Revisar el correo y volver a intentar.'
  } finally {
    pending.value = null
  }
}

async function submitReset() {
  error.value = ''
  notice.value = ''
  if (!/^\d{6}$/.test(code.value)) {
    error.value = 'El código tiene 6 dígitos.'
    return
  }
  pending.value = 'reset'
  try {
    await resetPassword({
      email: email.value,
      code: code.value,
      password: password.value,
    })
    await router.replace({ name: 'login', query: { reset: '1' } })
  } catch (err) {
    error.value =
      err instanceof ApiError
        ? err.message
        : 'No se pudo cambiar la contraseña. Revisar los datos y volver a intentar.'
  } finally {
    pending.value = null
  }
}
</script>

<template>
  <AuthLayout>
    <h1>Recuperar contraseña</h1>
    <p v-if="!codeSent" class="hint">Llega un código de 6 dígitos al correo de la cuenta.</p>

    <form v-if="!codeSent" class="auth-form" @submit.prevent="sendCode">
      <label class="field"
        ><span>Correo electrónico</span
        ><input
          ref="emailInput"
          v-model.trim="email"
          type="email"
          autocomplete="email"
          required
          minlength="5"
          maxlength="100"
      /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn btn-primary" :disabled="pending !== null" type="submit">
        {{ pending === 'send' ? 'Enviando…' : 'Enviar código' }}
      </button>
      <button class="btn" :disabled="pending !== null" type="button" @click="showCodeStep">
        Ya tengo un código
      </button>
      <RouterLink to="/login" class="back-link">Volver a iniciar sesión</RouterLink>
    </form>

    <form v-else class="auth-form" @submit.prevent="submitReset">
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
      <label class="field"
        ><span>Correo electrónico</span
        ><input
          ref="emailInput"
          v-model.trim="email"
          type="email"
          autocomplete="username"
          required
          minlength="5"
          maxlength="100"
      /></label>
      <label class="field"
        ><span>Código de 6 dígitos</span
        ><input
          v-model.trim="code"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          required
      /></label>
      <label class="field"
        ><span>Contraseña nueva</span
        ><input
          v-model="password"
          type="password"
          autocomplete="new-password"
          required
          minlength="8"
          maxlength="100"
      /></label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn btn-primary" :disabled="pending !== null" type="submit">
        {{ pending === 'reset' ? 'Guardando…' : 'Cambiar contraseña' }}
      </button>
      <button class="btn" :disabled="pending !== null" type="button" @click="sendCode">
        {{ pending === 'send' ? 'Enviando…' : 'Enviar otro código' }}
      </button>
      <RouterLink to="/login" class="back-link">Volver a iniciar sesión</RouterLink>
    </form>
  </AuthLayout>
</template>

<style scoped>
h1 {
  font-size: 1.5rem;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field span {
  font-weight: 600;
}

.notice {
  color: var(--color-success);
}

.back-link {
  align-self: center;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}
</style>
