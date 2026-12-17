// Languages of the site. A translation sits beside its original with the language in the name,
// x.en.md beside x.md, and Vue Router serves it at /x/en, or at /y when its frontmatter says `slug: y`. That file alone
// makes the language switch, the hreflang,
// the links that lead to it and the shared comments. Components keep their words in a Record<Lang, ...>, so a new
// language here makes the type check point at every text it misses.
import type { RouteRecordNormalized } from 'vue-router'
import { computed, onMounted, ref, watch } from 'vue'

export const LANGS = { en: 'English', pt: 'Português' } as const

export type Lang = keyof typeof LANGS

/** What the reader speaks: their last choice, or else the browser. Only known after the page mounts */
const preferred = ref<Lang>()

/** The path of the page this one translates, set by `extendRoute` in vite.config.ts, or its own */
export function originalPath({ path, meta }: { path: string, meta: unknown }): string {
  return (meta as { original?: string }).original ?? path
}

function langOf(meta: unknown): Lang {
  const { lang = '' } = (meta as { frontmatter?: { lang?: string } }).frontmatter ?? {}
  return lang in LANGS ? lang as Lang : 'en' // The site speaks English unless the page says otherwise
}

/** Language of the current page */
export function useLang(): Lang {
  return langOf(useRoute().meta)
}

/** Every version of the page at `original`, itself first; only itself when there is no translation */
export function versionsIn(routes: RouteRecordNormalized[], original: string) {
  return routes.filter(route => route.meta.frontmatter && originalPath(route) === original).map(({ path, meta }) => ({ path, lang: langOf(meta) })).sort((a, b) => Number(b.path === original) - Number(a.path === original))
}

/** The versions of the current page */
export function useVersions() {
  const route = useRoute()
  const routes = useRouter().getRoutes()
  return computed(() => versionsIn(routes, originalPath(route)))
}

/** Language of everything around the content: that of the page or, where the page has no translation, that of the reader */
export function useSiteLang() {
  const route = useRoute()
  const versions = useVersions()
  return computed(() => versions.value.length > 1 ? langOf(route.meta) : preferred.value ?? langOf(route.meta))
}

/** Once, at the root: learns what the reader speaks, and follows them from page to page */
export function useReaderLang(): void {
  const versions = useVersions()
  const lang = useSiteLang()
  onMounted(() => {
    const known = localStorage.getItem('lang') ?? navigator.language.slice(0, 2)
    watch(() => versions.value.length > 1 ? lang.value : undefined, page => preferred.value = page ?? preferred.value ?? (known in LANGS ? known as Lang : 'en'), { immediate: true })
  })
}

export function chooseLang(lang: Lang): void {
  localStorage.setItem('lang', lang) // index.html reads it too, for who opens the home page
  preferred.value = lang
}

/** The route of `path` in a language, or its original */
export function routeIn(routes: RouteRecordNormalized[], path: string, lang: Lang): RouteRecordNormalized | undefined {
  return routes.find(route => route.meta.original === path && langOf(route.meta) === lang) ?? routes.find(route => route.path === path)
}

/** Gives the address of a page in the language of the site */
export function useLocalPath() {
  const routes = useRouter().getRoutes()
  const lang = useSiteLang()
  return (to: string) => {
    const [path, hash] = to.split('#')
    return (routeIn(routes, path!, lang.value)?.path ?? path) + (hash ? `#${hash}` : '')
  }
}
