<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import AppNav from './components/AppNav.vue'
import EmailVerificationBanner from './components/EmailVerificationBanner.vue'
import LoginView from './views/LoginView.vue'
import { storeToRefs } from 'pinia'
import { useAuthStore } from './stores/auth'

const route = useRoute()
const { isAuthenticated } = storeToRefs(useAuthStore())
</script>

<template>
  <AppNav v-if="isAuthenticated" />
  <main v-if="isAuthenticated" class="content">
    <!-- El encabezado de cada pantalla queda primero (order: -1) y el aviso
         del correo, debajo -->
    <EmailVerificationBanner />
    <RouterView />
  </main>
  <RouterView v-else-if="route.meta.public" />
  <LoginView v-else />
</template>

<style scoped>
/* Celular: deja lugar para la barra de abajo. Computadora: para el menú */
.content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100vh;
  padding: 0 16px calc(var(--nav-height) + 24px + env(safe-area-inset-bottom));
}

@media (min-width: 768px) {
  .content {
    gap: 24px;
    max-width: calc(var(--sidebar-width) + 1200px);
    margin-left: var(--sidebar-width);
    padding: 24px 24px 40px;
  }
}

@media (min-width: 1100px) {
  .content {
    padding: 28px 48px 40px;
  }
}
</style>
