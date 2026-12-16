<script setup lang="ts">
// The language of the whole site. A page with a translation goes to it; on any other, only what surrounds the content changes.
import type { Lang } from '~/logics/i18n'
import { chooseLang, LANGS, useSiteLang, useVersions } from '~/logics/i18n'
import { useMessages } from '~/messages'

const t = useMessages()
const lang = useSiteLang()
const versions = useVersions()
const options = computed(() => (Object.keys(LANGS) as Lang[]).map(code => ({ code, name: LANGS[code], path: versions.value.find(version => version.lang === code && versions.value.length > 1)?.path })))
</script>

<template>
  <div role="group" :aria-label="t.language" class="inline-flex shrink-0 rounded-pill bg-secondary p-[3px]">
    <component
      :is="path ? 'RouterLink' : 'button'" v-for="{ code, name, path } in options" :key="code"
      v-bind="path ? { to: path, hreflang: code } : { type: 'button' }"
      :lang="code" :title="name" :aria-label="name" :aria-current="code === lang ? 'true' : undefined"
      class="min-w-9 inline-flex items-center justify-center rounded-pill px-2 py-1.5 text-[13px] font-medium uppercase leading-[1.4] transition-colors duration-150 media-coarse:min-h-10 media-coarse:min-w-11"
      :class="code === lang ? 'bg-background text-foreground' : 'text-secondary-muted-foreground hover:text-secondary-foreground'"
      @click="chooseLang(code)"
    >
      {{ code }}
    </component>
  </div>
</template>
