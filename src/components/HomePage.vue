<script setup lang="ts">
// The home page in every language: pages/index.md and its translations bring the texts and, in the slot, the "About"
import { usePosts, useProjects } from '~/logics/content'
import { useLocalPath } from '~/logics/i18n'
import { useMessages } from '~/messages'
import { site } from '~/site'

defineProps<{ frontmatter: Record<string, any> }>()

const t = useMessages()
const local = useLocalPath()

const all = usePosts()
const posts = computed(() => all.value.filter(p => p.kind !== 'poem').slice(0, 5))
const projects = useProjects()
const sideProjects = projects.filter(p => !p.featured).slice(0, 6)
// Lab clips already shown under Selected work stay out of the lab rail.
const featuredLabs = projects.filter(p => p.featured).flatMap(p => p.media ?? []).flatMap(m => m.lab ?? [])
</script>

<template>
  <div data-sections>
    <section class="col flex flex-col gap-6 pt-10 lg:gap-8 lg:pt-24">
      <div class="flex items-center gap-4 lg:gap-5">
        <img
          src="/avatar.webp" :alt="t.portrait" width="320" height="320"
          class="h-20 w-20 shrink-0 rounded-2xl bg-secondary object-cover lg:h-28 lg:w-28"
        >
        <p class="flex flex-col leading-[1.4]">
          <span class="text-[17px] font-medium lg:text-xl">{{ site.name }}</span>
          <span class="text-[15px] text-muted-foreground lg:text-base">{{ t.role }}</span>
        </p>
      </div>
      <div class="flex flex-col gap-3 lg:gap-4">
        <h1 class="h-display">
          {{ frontmatter.hero.headline }}
        </h1>
        <p class="text-base leading-[1.55] text-muted-foreground lg:text-[17px] lg:leading-[1.6]">
          {{ frontmatter.hero.text }}
        </p>
      </div>
      <div class="flex flex-col gap-4 pt-2 lg:flex-row lg:items-center lg:gap-6 lg:pt-0">
        <div class="flex gap-2.5">
          <a :href="`mailto:${site.email}`" class="btn-primary flex-1 lg:flex-none">{{ t.emailMe }}</a>
          <a :href="site.resume" target="_blank" rel="noopener" class="btn-secondary flex-1 lg:flex-none">{{ t.resume }}
            <span class="i-ph-download-simple h-4! w-4!" aria-hidden="true" /></a>
        </div>
        <ProfileLinks />
      </div>
    </section>

    <section class="section flex flex-col gap-6 lg:gap-10">
      <h2 id="work" class="col h-section">
        {{ t.selectedWork }}
      </h2>
      <SelectedWork />
    </section>

    <section class="section flex flex-col gap-5 lg:gap-8">
      <div class="section-head">
        <h2 id="side-projects" class="h-section">
          {{ t.sideProjects }}
        </h2>
        <RouterLink :to="local('/projects')" class="link-arrow py-2.5 lg:py-0">{{ t.allProjects }} <span
          class="i-ph-arrow-right h-4! w-4!" aria-hidden="true"
        /></RouterLink>
      </div>
      <ul v-drag-scroll class="rail">
        <ProjectCard v-for="p in sideProjects" :key="p.path" :project="p" />
      </ul>
    </section>

    <!-- <section class="section flex flex-col gap-6 lg:gap-8"> -->
    <!--   <div class="section-head"> -->
    <!--     <h2 id="experience" class="h-section">Experience</h2> -->
    <!--     <a :href="site.resume" target="_blank" rel="noopener" class="link-arrow py-2.5 lg:py-0">Resume <span class="i-ph-download-simple h-4! w-4!" aria-hidden="true" /></a> -->
    <!--   </div> -->
    <!--   <ol class="col flex flex-col gap-6 lg:gap-8"> -->
    <!--     <ExperienceItem v-for="item in frontmatter.experience" :key="item.org" v-bind="item" /> -->
    <!--   </ol> -->
    <!--   <div class="col flex flex-col gap-3"> -->
    <!--     <h3 class="text-[15px] font-medium leading-[1.4] text-muted-foreground">Education</h3> -->
    <!--     <ol> -->
    <!--       <ExperienceItem v-for="item in frontmatter.education" :key="item.org" v-bind="item" /> -->
    <!--     </ol> -->
    <!--   </div> -->
    <!-- </section> -->

    <section class="section flex flex-col gap-4 lg:gap-5">
      <h2 id="about" class="col h-section">
        {{ t.about }}
      </h2>
      <div class="prose col">
        <slot />
      </div>
      <dl class="col flex flex-col gap-2 pt-2">
        <div
          v-for="s in frontmatter.skills" :key="s.label"
          class="flex flex-col gap-0.5 text-[15px] leading-[1.5] sm:flex-row sm:gap-4"
        >
          <dt class="shrink-0 font-medium sm:w-30">
            {{ s.label }}
          </dt>
          <dd class="text-muted-foreground">
            {{ s.value }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="section flex flex-col gap-4 lg:gap-5">
      <div class="section-head">
        <h2 id="writing" class="h-section">
          {{ t.nav.writing }}
        </h2>
        <RouterLink :to="local('/posts')" class="link-arrow py-2.5 lg:py-0">{{ t.allWriting }} <span
          class="i-ph-arrow-right h-4! w-4!" aria-hidden="true"
        /></RouterLink>
      </div>
      <ul class="col">
        <PostRow v-for="p in posts" :key="p.path" :post="p" show-year />
      </ul>
    </section>

    <section class="section flex flex-col gap-5 lg:gap-8">
      <div class="section-head">
        <h2 id="lab" class="h-section">
          {{ t.nav.lab }}
        </h2>
        <RouterLink :to="local('/lab')" class="link-arrow py-2.5 lg:py-0">{{ t.allExperiments }} <span
          class="i-ph-arrow-right h-4! w-4!" aria-hidden="true"
        /></RouterLink>
      </div>
      <ListLabs :limit="4" :exclude="featuredLabs" />
    </section>
  </div>
</template>
