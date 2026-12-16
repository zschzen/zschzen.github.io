<script setup lang='ts'>
import { useMessages } from '~/messages'
import { toggleDark } from '~/stores/theme'

const t = useMessages()
</script>

<template>
  <button type="button" class="btn-icon" :aria-label="t.theme" :title="t.theme" @click="toggleDark">
    <span class="i-ph-sun dark:i-ph-moon h-4! w-4!" aria-hidden="true" />
  </button>
</template>
