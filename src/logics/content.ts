import type { ComputedRef } from 'vue'
import type { RouteRecordNormalized } from 'vue-router'
import type { Lang } from './i18n'
import type { MediaItem, Post, PostKind, Project } from '~/types'
import { demoItems } from '../../lab/data'
import { originalPath, routeIn, useSiteLang, versionsIn } from './i18n'

// Page frontmatter is injected into route meta by `extendRoute` in
// vite.config.ts, so every list reads straight from the router.

const startYear = (p: Project) => Number.parseInt(String(p.year ?? 0)) || 0

export function useProjects(): Project[] {
  const lang = useSiteLang().value
  const routes = useRouter().getRoutes()
  return routes.filter(r => r.path.startsWith('/projects/') && r.meta.frontmatter && originalPath(r.path) === r.path).map((original) => {
    const r = routeIn(routes, original.path, lang)!
    const fm = r.meta.frontmatter as Record<string, any>
    return { ...fm, path: r.path, title: fm.display || fm.title } as Project
  }).sort((a, b) => startYear(b) - startYear(a) || (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title))
}

const kinds: PostKind[] = ['post', 'note', 'poem']

// Posts, notes and poems, a translated one only once and in the language of the site. `under` limits the list to one folder (/notes/2024).
export function usePosts(under?: string): ComputedRef<Post[]> {
  const siteLang = useSiteLang()
  const routes = useRouter().getRoutes()
  return computed(() => listPosts(routes, siteLang.value, under))
}

function listPosts(routes: RouteRecordNormalized[], lang: Lang, under?: string): Post[] {
  return routes.filter((r) => {
    const fm = r.meta.frontmatter as Record<string, any> | undefined
    return fm?.date && !fm.draft && !r.path.endsWith('.html') && originalPath(r.path) === r.path
      && (!under || r.path.startsWith(`${under}/`))
  }).map((original) => {
    const r = routeIn(routes, original.path, lang)!
    const fm = r.meta.frontmatter as Record<string, any>
    const kind = String(fm.type || 'post').split('+').find(k => kinds.includes(k as PostKind)) as PostKind | undefined
    return {
      path: fm.redirect || r.path,
      title: fm.title,
      date: fm.date,
      kind,
      tags: fm.tags ?? [],
      lang: (fm.lang ?? 'en') as Lang,
      langs: versionsIn(routes, original.path).map(version => version.lang),
      duration: fm.duration,
      place: fm.place,
      excerpt: fm.description,
      cover: fm.cover || `/og/${original.path.split('/').pop()}${r === original ? '' : `.${lang}`}.png`,
      external: Boolean(fm.redirect),
    } as Post
  }).filter(p => p.kind).sort((a, b) => +new Date(b.date) - +new Date(a.date))
}

// Resolves `lab` references to the lab clip or image they point at, and marks
// YouTube slides as video (poster defaults to the YouTube thumbnail).
export function resolveMedia(items: MediaItem[] = []): MediaItem[] {
  return items.flatMap((item) => {
    if (item.youtube)
      return [{ ...item, video: true, poster: item.poster ?? `https://i.ytimg.com/vi/${item.youtube}/hqdefault.jpg` }]
    if (!item.lab)
      return [item]
    const lab = demoItems.find(i => i.date === item.lab)
    if (!lab?.media)
      return []
    return [{ ...item, src: lab.media.content, video: lab.media.type === 'video', alt: item.alt ?? item.caption ?? lab.title }]
  })
}

// Carousel content for a project: its media, else its cover.
export function projectMedia(p: Project): MediaItem[] {
  const media = resolveMedia(p.media)
  if (media.length)
    return media
  return p.cover ? [{ src: p.cover, alt: p.title }] : []
}
