<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { logout } from '../api/auth'
import { useAuthStore } from '../stores/auth'
import AppLogo from './AppLogo.vue'

const router = useRouter()
const auth = useAuthStore()
const loggingOut = ref(false)
const logoutError = ref('')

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

// El correo se corta en la @ si no entra en una línea
const emailParts = computed(() => {
  const email = auth.user?.email ?? ''
  const at = email.lastIndexOf('@')
  return at > 0 ? [email.slice(0, at), email.slice(at)] : [email, '']
})

// Secciones del menú. El ícono es el trazo de un SVG de 24x24. En el celular la
// barra de abajo admite 5 destinos: Administración queda dentro de Cuenta.
const items = [
  {
    to: '/',
    label: 'Inicio',
    icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  },
  {
    to: '/farm',
    label: 'Mi campo',
    icon: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  },
  {
    to: '/calculators',
    label: 'Calculadoras',
    shortLabel: 'Calcular',
    icon: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 7h8M8 12h2M14 12h2M8 16h2M14 16h2',
  },
  {
    to: '/tracking',
    label: 'Seguimiento',
    icon: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-6',
  },
  {
    to: '/admin',
    label: 'Administración',
    icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.5-1.5M5.5 18.5L7 17M17 17l1.5 1.5M5.5 5.5L7 7',
    adminOnly: true,
    desktopOnly: true,
  },
  {
    to: '/account',
    label: 'Cuenta',
    icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    mobileOnly: true,
  },
]

const visibleItems = computed(() => items.filter((item) => !item.adminOnly || auth.isAdmin))

// La sección queda marcada también en sus pantallas internas
function isActive(to: string): boolean {
  const path = router.currentRoute.value.path
  if (to === '/') return path === '/'
  if (to === '/account') return path === '/account' || path === '/admin'
  return path === to || path.startsWith(`${to}/`)
}
</script>

<template>
  <nav class="app-nav" aria-label="Secciones">
    <RouterLink to="/" class="brand">
      <AppLogo :size="40" />
      <span>Calculadora ganadera</span>
    </RouterLink>
    <div class="links">
      <RouterLink
        v-for="item in visibleItems"
        :key="item.to"
        :to="item.to"
        class="nav-link"
        :class="{
          active: isActive(item.to),
          'mobile-only': item.mobileOnly,
          'desktop-only': item.desktopOnly,
        }"
        :aria-current="isActive(item.to) ? 'page' : undefined"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path
            :d="item.icon"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <span v-if="item.shortLabel" class="label">
          <span class="mobile-only">{{ item.shortLabel }}</span>
          <span class="desktop-only">{{ item.label }}</span>
        </span>
        <span v-else class="label">{{ item.label }}</span>
      </RouterLink>
    </div>
    <div class="account">
      <div v-if="auth.user" class="user">
        <strong>{{ auth.user.name }}</strong>
        <span>{{ emailParts[0] }}<wbr />{{ emailParts[1] }}</span>
      </div>
      <button type="button" class="logout" :disabled="loggingOut" @click="signOut">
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
      <p v-if="logoutError" role="alert">{{ logoutError }}</p>
    </div>
  </nav>
</template>

<style scoped>
/* Celular: barra fija abajo con 5 destinos */
.app-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border-strong);
  padding-bottom: env(safe-area-inset-bottom);
}

.brand,
.account,
.desktop-only {
  display: none;
}

.links {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
}

.nav-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: var(--nav-height);
  color: var(--color-text-muted);
  font-size: 0.75rem;
  font-weight: 500;
  text-decoration: none;
}

/* El destino activo se marca con el fondo, la raya de arriba y el color; sin
   negrita, para que «Seguimiento» entre en su lugar */
.nav-link.active {
  background: var(--color-brand-soft);
  box-shadow: inset 0 3px 0 var(--color-brand);
  color: var(--color-brand-text);
}

/* Computadora: menú lateral rojo, con la cuenta abajo */
@media (min-width: 768px) {
  .app-nav {
    top: 0;
    right: auto;
    width: var(--sidebar-width);
    display: flex;
    flex-direction: column;
    gap: 24px;
    padding: 24px 16px;
    border-top: 0;
    background: var(--color-brand);
    color: var(--color-on-brand);
  }

  .mobile-only {
    display: none;
  }

  .desktop-only {
    display: inline;
  }

  .nav-link.desktop-only {
    display: flex;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 8px;
    color: var(--color-on-brand);
    font-size: 1.05rem;
    font-weight: 700;
    line-height: 1.2;
    text-decoration: none;
  }

  .links {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .nav-link {
    flex-direction: row;
    justify-content: flex-start;
    gap: 12px;
    min-height: 48px;
    padding: 0 12px;
    border-radius: 10px;
    color: var(--color-on-brand);
    font-size: 1rem;
  }

  .nav-link:hover {
    background: rgb(255 255 255 / 12%);
  }

  .nav-link.active {
    background: var(--color-surface);
    box-shadow: none;
    color: var(--color-brand-text);
    font-weight: 700;
  }

  .account {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: auto;
    padding: 16px 8px 0;
    border-top: 1px solid rgb(255 255 255 / 25%);
  }

  .user {
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-wrap: anywhere;
  }

  .user span {
    color: var(--color-on-brand-muted);
    font-size: 0.9rem;
  }

  .logout {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 0 14px;
    border: 1.5px solid var(--color-on-brand);
    border-radius: 10px;
    background: transparent;
    color: var(--color-on-brand);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .logout:disabled {
    opacity: 0.7;
    cursor: wait;
  }

  .account p {
    font-size: 0.9rem;
  }
}
</style>
