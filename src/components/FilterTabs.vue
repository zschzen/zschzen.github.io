<script setup lang="ts">
// Toggle buttons that filter a list. aria-pressed buttons instead of a
// tablist: a list filter has no tab panels to move focus into.
defineProps<{
  label: string
  options: { value: string, label: string, count: number }[]
}>()

const model = defineModel<string>({ required: true })

// What does not fit runs to the edges of the screen and scrolls, as the media rails do: keep the selected tab in view,
// e.g. when opened from /lab?category=simulation. Scrolls the row only, never the page.
const group = ref<HTMLElement>()

function reveal(behavior: ScrollBehavior) {
  const el = group.value
  const tab = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (!el || !tab || el.scrollWidth <= el.clientWidth)
    return
  const row = el.getBoundingClientRect()
  const box = tab.getBoundingClientRect()
  const { paddingLeft, paddingRight } = getComputedStyle(el)
  const left = row.left + Number.parseFloat(paddingLeft)
  const right = row.right - Number.parseFloat(paddingRight)
  if (box.left < left)
    el.scrollBy({ left: box.left - left, behavior })
  else if (box.right > right)
    el.scrollBy({ left: box.right - right, behavior })
}

onMounted(() => reveal('auto'))
watch(model, () => nextTick(() => reveal('smooth')))
</script>

<template>
  <div ref="group" v-drag-scroll role="group" :aria-label="label" class="rail -my-1 snap-none! gap-2! py-1">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      :aria-pressed="model === o.value"
      class="inline-flex shrink-0 items-center gap-1.5 rounded-pill px-3.5 py-2 text-[15px] font-medium leading-[1.4] transition-colors duration-150"
      :class="model === o.value ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground hover:bg-secondary-hover'"
      @click="model = o.value"
    >
      {{ o.label }}
      <span
        class="text-sm font-normal"
        :class="model === o.value ? 'text-primary-muted-foreground' : 'text-secondary-muted-foreground'"
      >{{ o.count }}</span>
    </button>
  </div>
</template>
