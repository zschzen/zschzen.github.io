<script setup lang='ts'>
import { originalPath, useLocalPath, useSiteLang, useVersions } from '~/logics/i18n'
import { formatDate, readTime } from '~/logics/utils'
import { useMessages } from '~/messages'
import { isDark } from '~/stores/theme'
import GiscusComments from './GiscusComments.vue'

const { frontmatter } = defineProps({
  frontmatter: {
    type: Object,
    required: true,
  },
})

const t = useMessages()
const lang = useSiteLang()
const local = useLocalPath()
const route = useRoute()
const versions = useVersions()
const original = originalPath(route.path)
const content = ref<HTMLDivElement>()

// Render ```mermaid blocks client-side (vite-ssg has no DOM).
// The fence rule in vite.config.ts emits <pre class="mermaid"> with the raw
// source, so SSG HTML still carries the diagram text until hydration.
async function renderMermaid() {
  if (!content.value?.querySelector('.mermaid'))
    return
  const { default: mermaid } = await import('mermaid')
  mermaid.initialize({ startOnLoad: false, theme: isDark.value ? 'dark' : 'default' })
  await mermaid.run({ querySelector: '.mermaid', suppressErrors: true })
}

// Each paragraph rises a little the first time it enters the screen. Nothing is hidden before that, so the text is there
// without scripts, for search and for print.
function revealParagraphs() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    return
  let first = true // What is already on the screen has the entrance of the page, .slide-enter-content
  const observer = new IntersectionObserver((entries) => {
    let i = 0
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting)
        continue
      observer.unobserve(target)
      if (!first)
        target.animate({ opacity: [0, 1], translate: ['0 0.625rem', '0 0'] }, { duration: 500, delay: 60 * i++, easing: 'ease-out', fill: 'backwards' })
    }
    first = false
  })
  content.value?.querySelectorAll('.prose > :is(p, blockquote), .prose > :is(ul, ol) > li').forEach(paragraph => observer.observe(paragraph))
  onBeforeUnmount(() => observer.disconnect())
}

onMounted(() => {
  renderMermaid()
  if (frontmatter.date)
    revealParagraphs()
})

watch(() => route.path, () => nextTick(() => renderMermaid()))

const segments = computed(() => original.split('/').filter(Boolean))
const title = computed(() => frontmatter.display ?? frontmatter.title)
const kind = computed(() => (t.value.kinds as Record<string, string>)[String(frontmatter.type ?? '').split('+')[0]])

const showComments = computed(() => {
  return frontmatter.disableComments !== true
    && Boolean(frontmatter.date)
    && segments.value.length >= 2
})
</script>

<template>
  <header v-if="title" class="col flex flex-col items-start gap-3 pb-10 lg:gap-4 lg:pb-14" :lang="frontmatter.lang">
    <RouterLink v-if="segments.length >= 2" :to="local(`/${segments[0]}`)" class="link-arrow mt-3 py-3 lg:mt-10 lg:py-0" :lang="lang">
      <span class="i-ph-arrow-left h-4! w-4!" aria-hidden="true" /> {{ t.allWriting }}
    </RouterLink>
    <h1 class="h-display-lg pt-3 lg:pt-8" :class="segments.length < 2 && 'lg:pt-24'">
      {{ title }}
    </h1>
    <p v-if="frontmatter.subtitle" class="text-[17px] leading-[1.5] text-muted-foreground lg:text-xl">
      {{ frontmatter.subtitle }}
    </p>
    <p v-if="frontmatter.date" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm leading-[1.4] text-muted-foreground lg:gap-x-4 lg:text-[15px]" :lang="lang">
      <span v-if="kind" class="font-medium text-foreground">{{ kind }}</span>
      <span>{{ formatDate(frontmatter.date, lang, 'D MMM YYYY') }}</span>
      <span v-if="readTime(frontmatter.duration, t.minutes)">{{ readTime(frontmatter.duration, t.minutes) }}</span>
      <span v-if="frontmatter.place">
        <a v-if="frontmatter.placeLink" :href="frontmatter.placeLink" target="_blank" rel="noopener" class="link">{{ frontmatter.place }}</a>
        <template v-else>{{ frontmatter.place }}</template>
      </span>
      <PostLangs :langs="versions.map(version => version.lang)" />
    </p>
    <p v-if="frontmatter.tags?.length" class="flex flex-wrap gap-1.5" :lang="lang">
      <PostTag v-for="tag in frontmatter.tags" :key="tag" :name="tag" class="tag no-underline! transition-colors duration-150 hover:bg-secondary-hover" />
    </p>
    <p v-if="frontmatter.draft" class="mt-2 w-full rounded-lg bg-secondary px-4 py-3 text-[15px] text-secondary-foreground" :lang="lang">
      {{ t.draft }}
    </p>
  </header>

  <article
    ref="content" :lang="frontmatter.lang" :data-sections="frontmatter.date ? '' : undefined"
    :class="[frontmatter.tocAlwaysOn ? 'toc-always-on' : '', frontmatter.class]"
  >
    <slot />
  </article>

  <div v-if="showComments" class="col mt-16 print:hidden">
    <GiscusComments v-bind="original === route.path ? {} : { thread: original.slice(1), lang: frontmatter.lang }" />
  </div>
</template>
