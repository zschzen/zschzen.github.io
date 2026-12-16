<script setup lang="ts">
import { useLocalPath } from '~/logics/i18n'
import { useMessages } from '~/messages'
import { site } from '~/site'

const t = useMessages()
const local = useLocalPath()
const nav = computed(() => [
  { label: t.value.nav.work, to: local('/projects'), match: /^\/projects/ },
  { label: t.value.nav.writing, to: local('/posts'), match: /^\/(?:posts|notes|poems)/ },
  { label: t.value.nav.lab, to: local('/lab'), match: /^\/lab/ },
])

const route = useRoute()
const current = (item: typeof nav.value[number]) => item.match.test(route.path)

// Mobile menu: a native modal <dialog> gives Esc-to-close and an inert page
// behind it; main.css locks page scroll while it is open.
const menu = ref<HTMLDialogElement>()
const open = ref(false)

function openMenu() {
  menu.value?.showModal()
  open.value = true
}

function closeMenu() {
  menu.value?.close()
}

watch(() => route.fullPath, closeMenu)
watch(useMediaQuery('(min-width: 1024px)'), desktop => desktop && closeMenu())
</script>

<template>
  <header class="sticky top-0 z-10 bg-background print:static">
    <div class="col flex items-center justify-between pb-1 pt-2.5 lg:pt-3">
      <RouterLink :to="local('/')" class="group -ml-1 inline-flex items-center gap-2.5 rounded-lg p-1 text-lg font-medium leading-none tracking-[-0.02em]" :title="t.home">
        <img src="/favicon.svg" alt="" width="36" height="36" class="h-9 w-9 transition-transform duration-150 group-hover:scale-105 dark:invert motion-reduce:transition-none">
        {{ site.name }}
      </RouterLink>

      <div class="hidden items-center gap-3 lg:flex">
        <nav :aria-label="t.nav.label">
          <ul class="flex items-center gap-1">
            <li v-for="item in nav" :key="item.to">
              <RouterLink
                :to="item.to"
                class="block rounded-pill px-3.5 py-2 text-[15px] leading-[1.4] transition-colors duration-150 hover:bg-secondary"
                :class="current(item) && 'bg-secondary'"
                :aria-current="current(item) ? 'page' : undefined"
              >
                {{ item.label }}
              </RouterLink>
            </li>
          </ul>
        </nav>
        <div class="flex items-center gap-2">
          <LanguageSwitch />
          <ToggleTheme />
        </div>
      </div>

      <button
        type="button"
        class="btn-secondary px-4! lg:hidden"
        aria-controls="mobile-menu"
        :aria-expanded="open"
        @click="openMenu"
      >
        {{ t.menu }} <span class="i-ph-list h-4! w-4!" aria-hidden="true" />
      </button>
    </div>

    <SectionTrail />

    <dialog
      id="mobile-menu"
      ref="menu"
      :aria-label="t.menu"
      class="menu m-0 h-full max-h-none w-full max-w-none border-0 bg-background p-0 text-foreground"
      @close="open = false"
    >
      <div class="flex h-full flex-col">
        <div class="flex items-center justify-between px-5 py-2.5">
          <RouterLink :to="local('/')" class="inline-flex items-center gap-2.5 text-lg font-medium leading-none tracking-[-0.02em]" @click="closeMenu">
            <img src="/favicon.svg" alt="" width="36" height="36" class="h-9 w-9 dark:invert">
            {{ site.name }}
          </RouterLink>
          <button type="button" class="btn-secondary px-4!" :aria-label="t.closeMenu" @click="closeMenu">
            {{ t.close }} <span class="i-ph-x h-4! w-4!" aria-hidden="true" />
          </button>
        </div>

        <nav :aria-label="t.nav.label" class="px-5 pt-8">
          <ul>
            <li v-for="item in nav" :key="item.to">
              <RouterLink
                :to="item.to"
                class="flex items-center justify-between py-3.5 text-[32px] font-medium leading-[1.15]"
                :aria-current="current(item) ? 'page' : undefined"
                @click="closeMenu"
              >
                {{ item.label }}
                <span v-if="current(item)" class="text-sm font-normal text-muted-foreground">{{ t.currentPage }}</span>
              </RouterLink>
            </li>
          </ul>
        </nav>

        <div class="mt-auto flex flex-col gap-4 px-5 pb-8">
          <div class="flex gap-2.5">
            <a :href="`mailto:${site.email}`" class="btn-primary flex-1">{{ t.emailMe }}</a>
            <a :href="site.resume" target="_blank" rel="noopener" class="btn-secondary flex-1">
              {{ t.resume }} <span class="i-ph-download-simple h-4! w-4!" aria-hidden="true" />
            </a>
          </div>
          <div class="flex items-center justify-between gap-2">
            <LanguageSwitch />
            <ToggleTheme />
          </div>
          <ProfileLinks />
        </div>
      </div>
    </dialog>
  </header>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .menu[open] {
    animation: menu-in 200ms ease-out;
  }
}

@keyframes menu-in {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}
</style>
