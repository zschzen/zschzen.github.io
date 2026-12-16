// The tags of the posts, and how each language writes them. Pages list the keys, `tags: [physics, math]`, so a post
// and its translation share an address, /posts?tag=physics. Written in a paragraph, #physics becomes a link to it.
import type { Lang } from './i18n'

export const TAGS: Record<string, Record<Lang, string>> = {
  assembly: { en: 'assembly', pt: 'assembly' },
  c: { en: 'c', pt: 'c' },
  cpp: { en: 'cpp', pt: 'cpp' },
  emulators: { en: 'emulators', pt: 'emuladores' },
  gamedev: { en: 'gamedev', pt: 'gamedev' },
  math: { en: 'math', pt: 'matemática' },
  performance: { en: 'performance', pt: 'desempenho' },
  physics: { en: 'physics', pt: 'física' },
  rendering: { en: 'rendering', pt: 'renderização' },
  simulation: { en: 'simulation', pt: 'simulação' },
}

/** Without accents or case, for searches */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** The key of a tag written in any language, with or without accents */
export function findTag(text: string): string | undefined {
  return Object.keys(TAGS).find(key => [key, ...Object.values(TAGS[key]!)].some(name => fold(name) === fold(text)))
}

/** Everything a post answers to when its tags are searched */
export function tagWords(tags: string[]): string {
  return tags.flatMap(tag => [tag, ...Object.values(TAGS[tag] ?? {})]).map(name => `#${fold(name)}`).join(' ')
}
