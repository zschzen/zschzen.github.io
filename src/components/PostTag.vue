<script setup lang="ts">
// Leads to every post with a tag. In a post, #physics in a paragraph becomes one of these: see vite.config.ts.
import { useLocalPath, useSiteLang } from '~/logics/i18n'
import { TAGS } from '~/logics/tags'

const { name } = defineProps<{ name: string }>()

const lang = useSiteLang()
const local = useLocalPath()
</script>

<template>
  <RouterLink :to="{ path: local('/posts'), query: { tag: name } }" class="link">#{{ TAGS[name]?.[lang] ?? name }}</RouterLink>
</template>
