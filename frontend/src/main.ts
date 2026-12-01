import './assets/main.css'
// Inter viene con la app (solo latin, que cubre el español), también sin conexión
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { restoreSession } from './api/auth'

const app = createApp(App)

app.use(createPinia())

window.addEventListener('auth:required', () => {
  void router.replace('/login')
})

// Restaura el token de acceso en memoria antes de montar las vistas protegidas.
async function start() {
  await restoreSession()
  app.use(router)
  await router.isReady()
  app.mount('#app')
}

void start()
