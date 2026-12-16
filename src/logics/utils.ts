import type { Lang } from './i18n'
import dayjs from 'dayjs'
import 'dayjs/locale/pt-br'

const LOCALES: Record<Lang, string> = { en: 'en', pt: 'pt-br' }

// "21 Aug" or "21 ago"
export function formatDate(d: string | Date, lang: Lang, format = 'D MMM') {
  const text = dayjs(d).locale(LOCALES[lang]).format(format)
  return lang === 'pt' ? text.toLowerCase() : text
}

// A filter value mirrored in the URL query (?key=value). The query is read
// after mount so the prerendered markup (default value) hydrates cleanly.
export function useQueryState(key: string, fallback: string) {
  const route = useRoute()
  const router = useRouter()
  const state = ref(fallback)

  onMounted(() => {
    const value = route.query[key]
    if (typeof value === 'string')
      state.value = value
  })

  watch(state, (value) => {
    router.replace({ query: { ...route.query, [key]: value === fallback ? undefined : value } })
  })

  return state
}

// Frontmatter durations look like "15min"; anything else passes through.
export function readTime(duration: string | undefined, text: (minutes: number) => string) {
  if (!duration)
    return undefined
  const minutes = Number.parseInt(duration)
  return Number.isNaN(minutes) ? duration : text(minutes)
}
