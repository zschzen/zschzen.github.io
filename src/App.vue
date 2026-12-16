<script setup lang="ts">
import { useHead } from '@unhead/vue'
import ImageViewer from './components/ImageViewer.vue'
import { useReaderLang, useSiteLang, useVersions } from './logics/i18n'
import { site } from './site'

useReaderLang()
const lang = useSiteLang()
const versions = useVersions()

useHead(computed(() => ({
  htmlAttrs: { lang: lang.value },
  link: versions.value.length > 1
    ? [...versions.value, { path: versions.value[0]!.path, lang: 'x-default' }].map(({ path, lang }) => ({ rel: 'alternate', hreflang: lang, href: `${site.url}${path}` }))
    : [],
})))
</script>

<template>
  <ClientOnly>
    <Background />
  </ClientOnly>

  <SiteHeader />

  <main id="top">
    <RouterView />
  </main>

  <SiteFooter />

  <ImageViewer />
</template>
