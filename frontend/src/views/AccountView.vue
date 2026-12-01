<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { logout } from '../api/auth'
import { useAuthStore } from '../stores/auth'
import PageHeader from '../components/PageHeader.vue'

// Cuenta: en el celular reúne lo que en la computadora está en el menú lateral
const router = useRouter()
const { user, isAdmin } = storeToRefs(useAuthStore())
const loggingOut = ref(false)
const logoutError = ref('')

// Iniciales del nombre, para el círculo de la cuenta
const initials = computed(() =>
  (user.value?.name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join(''),
)

async function signOut() {
  loggingOut.value = true
  logoutError.value = ''
  try {
    await logout()
    await router.replace('/login')
  } catch {
    logoutError.value = 'No se pudo cerrar sesión. Volver a intentar.'
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <div class="page">
    <PageHeader title="Cuenta" />
    <section v-if="user" class="panel person">
      <span class="initials" aria-hidden="true">{{ initials }}</span>
      <div>
        <strong>{{ user.name }}</strong>
        <p class="hint">{{ user.email }}</p>
      </div>
    </section>
    <nav v-if="isAdmin" class="panel options" aria-label="Opciones">
      <RouterLink to="/admin" class="list-row">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.5-1.5M5.5 18.5L7 17M17 17l1.5 1.5M5.5 5.5L7 7"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <span class="grow">Administración</span>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M9 6l6 6-6 6"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </RouterLink>
    </nav>
    <button type="button" class="btn" :disabled="loggingOut" @click="signOut">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      {{ loggingOut ? 'Cerrando sesión…' : 'Cerrar sesión' }}
    </button>
    <p v-if="logoutError" class="error" role="alert">{{ logoutError }}</p>
  </div>
</template>

<style scoped>
.person {
  display: flex;
  align-items: center;
  gap: 16px;
  overflow-wrap: anywhere;
}

.person strong {
  font-size: 1.1rem;
}

.initials {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--color-brand-soft);
  color: var(--color-brand-text);
  font-size: 1.25rem;
  font-weight: 700;
}

.options {
  padding: 0;
  overflow: hidden;
}

.grow {
  flex: 1;
  font-weight: 500;
}

@media (min-width: 768px) {
  .page > .btn,
  .person,
  .options {
    max-width: 480px;
  }

  .page > .btn {
    align-self: flex-start;
  }
}
</style>
