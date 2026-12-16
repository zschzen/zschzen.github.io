// Languages of the site. A translation sits beside its original with the language in the name,
// x.en.md beside x.md, and Vue Router serves it at /x/en. That file alone makes the language switch, the hreflang,
// the links that lead to it and the shared comments. Components keep their words in a Record<Lang, ...>, so a new
// language here makes the type check point at every text it misses.
import type { RouteRecordNormalized } from 'vue-router'
import { computed, onMounted, ref, watch } from 'vue'

export const LANGS = { en: 'English', pt: 'Português' } as const

export type Lang = keyof typeof LANGS

const SUFFIX = new RegExp(`/(?:${Object.keys(LANGS).join('|')})$`)

/** What the reader speaks: their last choice, or else the browser. Only known after the page mounts */
const preferred = ref<Lang>()

/** /posts/x for /posts/x/en, and any other path as it is */
export function originalPath(path: string): string {
  return path.replace(SUFFIX, '') || '/'
}

function langOf(meta: unknown): Lang {
  const { lang = '' } = (meta as { frontmatter?: { lang?: string } }).frontmatter ?? {}
  return lang in LANGS ? lang as Lang : 'en' // The site speaks English unless the page says otherwise
}

/** Language of the current page */
export function useLang(): Lang {
  return langOf(useRoute().meta)
}

/** Every version of a page, the original first; only itself when there is no translation */
export function versionsIn(routes: RouteRecordNormalized[], page: string) {
  const original = originalPath(page)
  return routes.filter(({ path, meta }) => meta.frontmatter && originalPath(path) === original).map(({ path, meta }) => ({ path, lang: langOf(meta) })).sort((a, b) => a.path.length - b.path.length)
}

/** The versions of the current page */
export function useVersions() {
  const route = useRoute()
  const routes = useRouter().getRoutes()
  return computed(() => versionsIn(routes, route.path))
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
  return routes.find(route => route.path === `${path === '/' ? '' : path}/${lang}`) ?? routes.find(route => route.path === path)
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
