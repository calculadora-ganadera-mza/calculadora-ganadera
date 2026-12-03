import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'

import ActionsMenu from '../ActionsMenu.vue'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

// Toque con el dedo o clic, sin que nada reciba el foco, como en Safari
async function tap(element: Element) {
  element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await nextTick()
}

describe('ActionsMenu', () => {
  it('se cierra al tocar fuera del menú, aunque no cambie el foco', async () => {
    wrapper = mount(ActionsMenu, {
      slots: { default: '<button type="button" class="btn">Editar</button>' },
      attachTo: document.body,
    })
    const toggle = wrapper.get('.toggle')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')

    await tap(wrapper.get('.menu').element)
    expect(toggle.attributes('aria-expanded')).toBe('true')

    await tap(document.body)
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })
})
