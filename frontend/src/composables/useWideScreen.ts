import { onBeforeUnmount, ref } from 'vue'

// true en la computadora (768 px o más), el mismo corte que usa el CSS. Sirve
// cuando la pantalla tiene que decidir algo según el ancho, como qué pestaña se
// marca. Sin matchMedia (en las pruebas) vale false.
export function useWideScreen() {
  const query =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)')
      : null
  const wide = ref(query?.matches ?? false)
  const update = (event: MediaQueryListEvent) => (wide.value = event.matches)
  query?.addEventListener('change', update)
  onBeforeUnmount(() => query?.removeEventListener('change', update))
  return wide
}
