import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { logout } from '@/api/auth'
import { useAuthStore } from '@/stores/auth'
import { openAt } from './farmFixtures'

vi.mock('@/api/auth', () => ({ logout: vi.fn() }))

async function openAs(role: 'producer' | 'admin') {
  setActivePinia(createPinia())
  useAuthStore().user = {
    id: 1,
    name: 'Ana Gómez',
    email: 'ana@example.com',
    role,
    email_verified: true,
  }
  return openAt('/account')
}

describe('Cuenta', () => {
  it('muestra el nombre, el correo y las iniciales', async () => {
    const { wrapper } = await openAs('producer')

    expect(wrapper.get('.person').text()).toContain('Ana Gómez')
    expect(wrapper.get('.person').text()).toContain('ana@example.com')
    expect(wrapper.get('.initials').text()).toBe('AG')
    expect(wrapper.find('a[href="/admin"]').exists()).toBe(false)
  })

  it('a un administrador le ofrece Administración', async () => {
    const { wrapper } = await openAs('admin')

    expect(wrapper.get('a[href="/admin"]').text()).toBe('Administración')
  })

  it('cierra la sesión y vuelve al inicio de sesión', async () => {
    vi.mocked(logout).mockResolvedValue()
    const { wrapper, router } = await openAs('producer')

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Cerrar sesión')!
      .trigger('click')
    await flushPromises()

    expect(logout).toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/login')
  })
})
