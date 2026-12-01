<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { AuthError, login, register } from '../api/auth'
import AuthLayout from '../components/AuthLayout.vue'

const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const name = ref('')
const creating = ref(false)
const busy = ref(false)
const error = ref('')
const resetNotice = ref(route.query.reset === '1')
// Muestra la contraseña escrita, para revisarla
const showPassword = ref(false)

watch(
  () => route.query.reset,
  (value) => {
    resetNotice.value = value === '1'
  },
)

// Campos del registro, para decir cuál revisar
const FIELDS: Record<string, string> = {
  name: 'el nombre y apellido',
  email: 'el correo electrónico',
  password: 'la contraseña',
}

function registerError(err: unknown): string {
  if (err instanceof AuthError && err.status === 409) return 'Ya existe una cuenta con ese correo.'
  if (err instanceof AuthError && err.status === 422) {
    const field = err.field && FIELDS[err.field]
    return field ? `Revisar ${field}.` : 'Revisar los datos de la cuenta.'
  }
  return 'No se pudo crear la cuenta. Volver a intentar.'
}

// La pestaña del navegador dice en qué formulario se está
watch(
  () => creating.value,
  (value) => {
    document.title = value ? 'Crear cuenta' : 'Iniciar sesión'
  },
)

function toggleMode() {
  creating.value = !creating.value
  error.value = ''
  resetNotice.value = false
}

async function submit() {
  busy.value = true
  error.value = ''
  resetNotice.value = false
  try {
    if (creating.value) {
      await register({
        name: name.value,
        email: email.value,
        password: password.value,
      })
    } else {
      await login(email.value, password.value)
    }
    await router.replace('/')
  } catch (err) {
    error.value = creating.value
      ? registerError(err)
      : 'No se pudo iniciar sesión. Revisar el correo y la contraseña.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthLayout>
    <h1>{{ creating ? 'Crear cuenta' : 'Iniciar sesión' }}</h1>
    <form class="auth-form" @submit.prevent="submit">
      <p v-if="!creating && resetNotice" class="success" role="status">
        La contraseña se actualizó. Ya se puede ingresar con la nueva.
      </p>
      <div v-if="creating" class="field">
        <label for="login-name">Nombre y apellido</label>
        <input
          id="login-name"
          v-model="name"
          autocomplete="name"
          required
          minlength="2"
          maxlength="50"
        />
      </div>
      <div class="field">
        <label for="login-email">Correo electrónico</label>
        <div class="input-icon">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M4 6h16v12H4zM4 7l8 6 8-6" />
          </svg>
          <input id="login-email" v-model="email" type="email" autocomplete="username" required />
        </div>
      </div>
      <div class="field">
        <div class="label-row">
          <label for="login-password">Contraseña</label>
          <RouterLink v-if="!creating" to="/forgot-password" class="forgot-link">
            Olvidé mi contraseña
          </RouterLink>
        </div>
        <div class="input-icon">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <input
            id="login-password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            :autocomplete="creating ? 'new-password' : 'current-password'"
            required
            minlength="8"
            maxlength="100"
            :aria-describedby="creating ? 'password-hint' : undefined"
          />
          <button
            type="button"
            class="show-password"
            :aria-pressed="showPassword"
            @click="showPassword = !showPassword"
          >
            {{ showPassword ? 'Ocultar' : 'Mostrar' }}
          </button>
        </div>
        <p v-if="creating" id="password-hint" class="hint">Mínimo 8 caracteres.</p>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn btn-primary" :disabled="busy" type="submit">
        {{ busy ? 'Un momento…' : creating ? 'Crear cuenta' : 'Ingresar' }}
      </button>
    </form>
    <template #after>
      <div class="switch-mode">
        <p class="hint">{{ creating ? '¿Ya tiene una cuenta?' : '¿Es la primera vez?' }}</p>
        <button class="btn" :disabled="busy" type="button" @click="toggleMode">
          {{ creating ? 'Ya tengo cuenta' : 'Crear una cuenta' }}
        </button>
      </div>
    </template>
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

.label-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 4px 12px;
}

.forgot-link {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  font-size: 0.95rem;
  font-weight: 600;
}

/* Campo con ícono adelante: el borde es del contenedor */
.input-icon {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 0 14px;
  border: 1.5px solid var(--color-field-border);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-text-muted);
}

.input-icon:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.input-icon svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.field .input-icon input {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  font-size: 1.05rem;
}

.show-password {
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--color-primary);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

.btn-primary {
  width: 100%;
  min-height: 52px;
  margin-top: 4px;
}

.success {
  color: var(--color-success);
}

.switch-mode {
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: center;
}

@media (min-width: 768px) {
  .switch-mode {
    flex-direction: row;
    justify-content: center;
    align-items: center;
    gap: 14px;
  }
}
</style>
