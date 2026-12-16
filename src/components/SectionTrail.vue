<script setup lang="ts">
// Where the reader is in a post or the home page, kept under the site header as an editor keeps the line of the open
// function: the h2 and h3 that went by. Reads the headings with an id inside [data-sections], so other pages show nothing.
import { useMessages } from '~/messages'

interface Section { id: string, text: string }

const t = useMessages()
const row = ref<HTMLElement>()
const trail = ref<Section[]>([])
const lang = ref<string>()
const route = useRoute()

function read() {
  const article = document.querySelector<HTMLElement>('[data-sections]')
  const top = row.value?.getBoundingClientRect()
  let found: HTMLElement[] = []
  if (article && top && article.getBoundingClientRect().bottom > top.bottom) {
    for (const heading of article.querySelectorAll<HTMLElement>(':is(h2, h3)[id]:not(dialog *)')) {
      if (heading.getBoundingClientRect().top >= top.bottom)
        break
      found = heading.tagName === 'H2' ? [heading] : [...found.filter(({ tagName }) => tagName === 'H2'), heading]
    }
  }
  if (found.map(({ id }) => id).join() === trail.value.map(({ id }) => id).join())
    return
  lang.value = article?.closest<HTMLElement>('[lang]')?.lang
  trail.value = found.map(heading => ({
    id: heading.id,
    text: [...heading.childNodes].filter(node => !(node instanceof Element && node.matches('.header-anchor'))).map(node => node.textContent).join('').trim(),
  }))
}

function go(id: string) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })
}

onMounted(read)
useEventListener('scroll', read, { passive: true })
useEventListener('resize', read, { passive: true })
watch(() => route.path, () => nextTick(read))
</script>

<template>
  <!-- Over the page without taking room, so nothing jumps when it shows up -->
  <nav
    ref="row" :aria-label="t.currentSection" class="absolute inset-x-0 top-full h-8 border-b border-secondary bg-background transition-opacity duration-150 print:hidden"
    :class="trail.length ? 'op100' : 'invisible op0'"
  >
    <div class="col h-full flex items-center gap-2 text-sm leading-[1.4]" :lang="lang">
      <template v-for="({ id, text }, i) in trail" :key="id">
        <span v-if="i" class="i-ph-caret-right h-3.5! w-3.5! shrink-0 text-muted-foreground" aria-hidden="true" />
        <a :href="`#${id}`" class="link min-w-0 truncate" :class="i === trail.length - 1 ? 'text-foreground' : 'text-muted-foreground'" @click.prevent="go(id)">{{ text }}</a>
      </template>
    </div>
  </nav>
</template>
