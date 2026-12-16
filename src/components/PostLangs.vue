<script setup lang="ts">
// The languages a post can be read in: by name or, in a list, only their codes
import type { Lang } from '~/logics/i18n'
import { LANGS } from '~/logics/i18n'
import { useMessages } from '~/messages'

const { langs, compact } = defineProps<{ langs: Lang[], compact?: boolean }>()

const t = useMessages()
const names = computed(() => langs.map(lang => LANGS[lang]).join(', '))
</script>

<template>
  <span v-if="compact" class="inline-flex gap-1 text-[11px] leading-[1.6] uppercase" :title="`${t.availableIn}: ${names}`">
    <span class="sr-only normal-case">{{ t.availableIn }} {{ names }}</span>
    <span v-for="lang in langs" :key="lang" class="rounded-pill bg-secondary px-1.5 text-secondary-foreground" aria-hidden="true">{{ lang }}</span>
  </span>
  <span v-else class="inline-flex items-center gap-1.5">
    <span class="i-ph-translate h-4! w-4!" aria-hidden="true" />
    <span class="sr-only">{{ t.availableIn }}</span>
    <template v-for="(lang, i) in langs" :key="lang">
      <span v-if="i" aria-hidden="true">·</span>
      <span :lang="lang">{{ LANGS[lang] }}</span>
    </template>
  </span>
</template>
