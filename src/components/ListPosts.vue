<script setup lang="ts">
import type { Post, PostKind } from '~/types'
import { usePosts } from '~/logics/content'
import { useLocalPath, useSiteLang } from '~/logics/i18n'
import { fold, TAGS, tagWords } from '~/logics/tags'
import { formatDate, readTime, useQueryState } from '~/logics/utils'
import { useMessages } from '~/messages'

// `type` preselects a tab (/notes, /poems). `under` renders one folder
// (/notes/2024) as a plain archive without controls.
const props = defineProps<{ type?: PostKind, under?: string }>()

const all = usePosts(props.under)
const kinds: PostKind[] = ['post', 'note', 'poem']
const t = useMessages()
const lang = useSiteLang()
const local = useLocalPath()

const kind = useQueryState('type', props.type ?? 'all')
const tag = useQueryState('tag', '')
const query = ref('')
const search = refDebounced(query, 150)

const tabs = computed(() => [
  { value: 'all', label: t.value.all, count: all.value.length },
  ...kinds.map(k => ({ value: k, label: t.value.kindsMany[k], count: all.value.filter(p => p.kind === k).length })),
].filter(({ count }) => count))

const tags = computed(() => Object.keys(TAGS)
  .map(key => ({ key, name: TAGS[key]![lang.value], count: all.value.filter(p => p.tags.includes(key) && (kind.value === 'all' || p.kind === kind.value)).length }))
  .filter(({ key, count }) => count || key === tag.value)
  .sort((a, b) => a.name.localeCompare(b.name)))

// Every word has to be in the title or, as #word, start one of the tags
const filtered = computed(() => {
  const words = fold(search.value).split(/\s+/).filter(Boolean)
  return all.value.filter((p) => {
    const text = `${fold(p.title)} ${tagWords(p.tags)}`
    return (kind.value === 'all' || p.kind === kind.value) && (!tag.value || p.tags.includes(tag.value)) && words.every(word => text.includes(word))
  })
})

const featured = computed(() => props.under || search.value || tag.value || !['all', 'post'].includes(kind.value)
  ? undefined
  : filtered.value.find(p => p.kind === 'post'))

const groups = computed(() => {
  const byYear = new Map<number, Post[]>()
  for (const p of filtered.value) {
    if (p === featured.value)
      continue
    const year = new Date(p.date).getFullYear()
    byYear.set(year, [...byYear.get(year) ?? [], p])
  }
  return [...byYear]
})

const section = props.under ? `/${props.under.split('/')[1]}` : ''
</script>

<template>
  <div>
    <header v-if="under" class="page-intro">
      <RouterLink :to="local(section)" class="link-arrow py-2.5 lg:py-0">
        <span class="i-ph-arrow-left h-4! w-4!" aria-hidden="true" /> {{ t.allWriting }}
      </RouterLink>
      <h1 class="h-display capitalize">
        {{ under.split('/').pop() }}
      </h1>
    </header>

    <template v-else>
      <header class="page-intro">
        <h1 class="h-display">
          {{ t.nav.writing }}
        </h1>
        <p class="page-sub">
          {{ t.writingNote }}
        </p>
        <a href="/feed.xml" class="link-arrow py-2.5 lg:py-0">
          {{ t.rss }} <span class="i-ph-rss-simple h-4! w-4!" aria-hidden="true" />
        </a>
      </header>

      <div class="flex flex-col gap-3 pt-4 lg:col lg:flex-row-reverse lg:items-center lg:justify-between lg:gap-4 lg:pt-10">
        <div class="px-col">
          <label class="flex items-center gap-2 rounded-pill bg-secondary px-4 py-3 focus-within:(outline outline-2 outline-offset-2 outline-foreground) lg:w-60 lg:py-2.5">
            <span class="i-ph-magnifying-glass h-4! w-4! shrink-0 text-secondary-muted-foreground" aria-hidden="true" />
            <span class="sr-only">{{ t.searchPosts }}</span>
            <input
              v-model="query"
              type="search"
              :placeholder="t.searchPosts"
              class="w-full bg-transparent text-[15px] leading-[1.4] outline-none placeholder:text-secondary-muted-foreground"
            >
          </label>
        </div>
        <FilterTabs v-model="kind" :options="tabs" :label="t.filterPosts" />
      </div>

      <div v-drag-scroll role="group" :aria-label="t.filterTags" class="no-scrollbar flex gap-1.5 overflow-x-auto px-col pt-3 lg:col lg:flex-wrap lg:pt-4">
        <button
          v-for="{ key, name, count } in tags" :key="key" type="button" :aria-pressed="tag === key"
          class="tag inline-flex shrink-0 items-center gap-1 transition-colors duration-150 media-coarse:min-h-9"
          :class="tag === key ? 'bg-primary! text-primary-foreground!' : 'hover:bg-secondary-hover'"
          @click="tag = tag === key ? '' : key"
        >
          #{{ name }} <span class="op70">{{ count }}</span>
        </button>
      </div>

      <article v-if="featured" class="col flex flex-col gap-3 pt-8 lg:gap-4 lg:pt-12">
        <RouterLink :to="featured.path" class="media block aspect-[2/1]" tabindex="-1" aria-hidden="true">
          <AppImage :src="featured.cover" alt="" class="h-full w-full object-cover" />
        </RouterLink>
        <p class="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-sm leading-[1.4] lg:gap-x-4 lg:text-[15px]">
          <span class="font-medium">{{ t.kinds.post }}</span>
          <span class="text-muted-foreground">{{ formatDate(featured.date, lang, 'D MMM YYYY') }}</span>
          <span v-if="readTime(featured.duration, t.minutes)" class="text-muted-foreground">{{ readTime(featured.duration, t.minutes) }}</span>
          <PostLangs :langs="featured.langs" class="text-muted-foreground" />
        </p>
        <h2 :lang="featured.lang" class="text-[22px] font-medium leading-[1.25] tracking-[-0.02em] lg:text-[28px]">
          <RouterLink :to="featured.path" class="link">
            {{ featured.title }}
          </RouterLink>
        </h2>
        <p v-if="featured.excerpt" :lang="featured.lang" class="page-sub">
          {{ featured.excerpt }}
        </p>
        <RouterLink :to="featured.path" class="link-arrow self-start py-2.5 lg:py-0">
          {{ t.readPost }} <span class="i-ph-arrow-right h-4! w-4!" aria-hidden="true" />
        </RouterLink>
      </article>
    </template>

    <div class="col flex flex-col gap-8 lg:gap-10" :class="featured ? 'pt-12 lg:pt-20' : 'pt-6 lg:pt-10'">
      <section v-for="[year, posts] in groups" :key="year">
        <h2 class="text-[15px] font-medium leading-[1.4] text-muted-foreground">
          {{ year }}
        </h2>
        <ul>
          <PostRow v-for="p in posts" :key="p.path" :post="p" />
        </ul>
      </section>
      <p v-if="!filtered.length" class="text-muted-foreground">
        {{ t.nothing }}
      </p>
    </div>
  </div>
</template>
