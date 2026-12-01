import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../../App.vue'
import router from '../../router'
import { login, logout } from '../../api/auth'

afterEach(() => vi.unstubAllGlobals())

describe('aplicación con sesión iniciada', () => {
  it('sin sesión muestra solo el inicio de sesión y protege la navegación directa', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({ access_token: 'test-token', token_type: 'bearer' })),
          ),
        ),
    )

    await router.push('/farm')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [pinia, router] } })
    expect(router.currentRoute.value.path).toBe('/login')
    expect(wrapper.find('.auth-form').exists()).toBe(true)
    expect(wrapper.find('.app-nav').exists()).toBe(false)

    for (const path of ['/', '/calculators', '/tracking', '/unknown']) {
      await router.push(path)
      expect(router.currentRoute.value.path).toBe('/login')
    }

    const forgotLink = wrapper.find('a[href="/forgot-password"]')
    expect(forgotLink.text()).toBe('Olvidé mi contraseña')
    await forgotLink.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/forgot-password'))
    expect(wrapper.text()).toContain('Recuperar contraseña')
    expect(wrapper.find('.app-nav').exists()).toBe(false)

    await login('test@example.com', 'password123')
    await router.push('/')
    await router.push('/login')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    await router.push('/forgot-password')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(wrapper.find('.app-nav').exists()).toBe(true)
    expect(wrapper.find('.auth-form').exists()).toBe(false)

    await logout()
    await flushPromises()
    expect(wrapper.find('.app-nav').exists()).toBe(false)
    expect(wrapper.find('.auth-form').exists()).toBe(true)
    await router.push('/farm')
    expect(router.currentRoute.value.path).toBe('/login')

    await router.push('/login?reset=1')
    await flushPromises()
    expect(wrapper.find('[role="status"]').text()).toContain('La contraseña se actualizó')
    await wrapper
      .findAll('button[type="button"]')
      .find((button) => button.text() === 'Crear una cuenta')!
      .trigger('click')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)

    wrapper.unmount()
  })
})
