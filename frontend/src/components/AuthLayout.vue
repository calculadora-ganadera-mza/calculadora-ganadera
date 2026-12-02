<script setup lang="ts">
import AppLogo from './AppLogo.vue'

// Marco de las pantallas sin sesión: la banda roja con la marca y, debajo, la
// tarjeta del formulario
</script>

<template>
  <div class="auth-layout">
    <section class="band" aria-label="Calculadora ganadera">
      <div class="logo-frame">
        <AppLogo :size="100" animated class="logo" />
      </div>
      <p class="app-name">Calculadora ganadera</p>
      <svg class="wave" viewBox="0 0 390 72" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 52 C 90 36 170 44 240 52 C 300 58 350 50 390 42 L 390 72 L 0 72 Z"
          fill="currentColor"
        />
      </svg>
    </section>
    <main class="auth-main">
      <div class="card">
        <slot />
      </div>
      <slot name="after" />
    </main>
  </div>
</template>

<style scoped>
.auth-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.band {
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  height: 300px;
  padding-top: 32px;
  background: var(--color-brand);
  color: var(--color-on-brand);
  text-align: center;
}

.logo-frame {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 124px;
  height: 124px;
  border-radius: 32px;
  background: rgb(255 255 255 / 12%);
}

.app-name {
  font-size: 1.6rem;
  font-weight: 700;
}

.wave {
  position: absolute;
  left: 0;
  bottom: -2px;
  width: 100%;
  height: 72px;
  color: var(--color-background);
}

.auth-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  max-width: 460px;
  margin: 0 auto;
  padding: 4px 20px 24px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px 20px;
  border: 1px solid var(--color-border);
  border-radius: 20px;
  background: var(--color-surface);
}

@media (min-width: 768px) {
  .band {
    height: 380px;
    padding-top: 44px;
    gap: 14px;
  }

  .logo-frame {
    width: 156px;
    height: 156px;
    border-radius: 40px;
  }

  .logo {
    width: 124px;
    height: 124px;
  }

  .app-name {
    font-size: 2.1rem;
  }

  .wave {
    bottom: -4px;
    height: 96px;
  }

  .auth-main {
    padding: 8px 24px 32px;
  }

  .card {
    padding: 28px;
  }
}
</style>
