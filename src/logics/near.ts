import type { MaybeRefOrGetter } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { ref } from 'vue'

/**
 * True from the moment the element is within a screen of the reader, and it stays so. For what has no loading="lazy", such as a video.
 * useElementVisibility has `once`, but for an element already in view it turns back to false (VueUse 14.4).
 */
export function useNear(element: MaybeRefOrGetter<HTMLElement | null | undefined>) {
  const near = ref(false)
  const { stop } = useIntersectionObserver(element, (entries) => {
    if (!entries.some(entry => entry.isIntersecting))
      return
    near.value = true
    stop()
  }, { rootMargin: '100% 0px' })
  return near
}
