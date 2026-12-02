import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'

import AppNav from '../AppNav.vue'
import { routes } from '../../router'
import { useAuthStore } from '../../stores/auth'

async function mountAt(path: string, role: 'producer' | 'admin' = 'producer') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = { id: 1, name: 'Ana', email: 'ana@example.com', role, email_verified: true }
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  return mount(AppNav, { global: { plugins: [router, pinia] } })
}

// En el celular «Calculadoras» se acorta a «Calcular»: se toma el nombre completo
const labels = (wrapper: Awaited<ReturnType<typeof mountAt>>) =>
  wrapper.findAll('.nav-link').map((link) => {
    const full = link.find('.desktop-only')
    return full.exists() ? full.text() : link.text()
  })

describe('AppNav', () => {
  it('muestra las secciones a un productor, con Cuenta para el celular', async () => {
    const wrapper = await mountAt('/')

    expect(labels(wrapper)).toEqual(['Inicio', 'Mi campo', 'Calculadoras', 'Seguimiento', 'Cuenta'])
    expect(wrapper.findAll('.nav-link')[4]!.classes()).toContain('mobile-only')
  })

  it('suma Administración para un administrador, solo en la computadora', async () => {
    const wrapper = await mountAt('/', 'admin')

    expect(labels(wrapper)).toEqual([
      'Inicio',
      'Mi campo',
      'Calculadoras',
      'Seguimiento',
      'Administración',
      'Cuenta',
    ])
    expect(wrapper.findAll('.nav-link')[4]!.classes()).toContain('desktop-only')
  })

  it('marca la sección actual, también en sus pantallas internas', async () => {
    const wrapper = await mountAt('/farm/7')
    const active = wrapper.get('[aria-current="page"]')

    expect(active.text()).toBe('Mi campo')
  })

  it('muestra la cuenta y cerrar sesión a la vista', async () => {
    const wrapper = await mountAt('/')

    expect(wrapper.get('.user').text()).toContain('ana@example.com')
    expect(wrapper.get('.logout').text()).toBe('Cerrar sesión')
  })

  it('deja cortar el correo solo en la @', async () => {
    const wrapper = await mountAt('/')

    expect(wrapper.get('.user span').html()).toMatch(/ana<wbr[^>]*>@example\.com/)
  })
})
