<script setup lang="ts">
// An <img> that offers its lighter formats by itself. Every image of a markdown page becomes one (vite.config.ts).
import { versionsOf } from '~/logics/images'

defineOptions({ inheritAttrs: false })

const { src, animated } = defineProps<{
  src?: string
  /** An animation shown instead of `src` to who accepts motion: a GIF of the site or a video, /masters/<name>.mp4 */
  animated?: string
}>()

const image = computed(() => versionsOf(src))
const motion = computed(() => {
  const { sources } = versionsOf(animated)
  return animated?.endsWith('.gif') ? [...sources, { type: 'image/gif', srcset: animated }] : sources
})
</script>

<template>
  <!-- Laid out as the img alone would be: in a grid or a flex row even a source takes a place -->
  <picture v-if="motion.length || image.sources.length" class="contents">
    <source v-for="source in motion" :key="source.type" class="hidden" v-bind="source" media="(prefers-reduced-motion: no-preference)">
    <source v-for="source in image.sources" :key="source.type" class="hidden" v-bind="source">
    <img :src="image.src" v-bind="$attrs">
  </picture>
  <img v-else :src="src" v-bind="$attrs">
</template>
