import type MarkdownIt from 'markdown-it'
import { findTag } from '../src/logics/tags.ts'

const HASHTAG = /(?<![\p{L}\p{N}_#&/])(#\p{L}[\p{L}\p{N}-]*)/u

/** #physics in a paragraph links to the posts with that tag; a word that is not a tag stays as it is. */
export function markdownTags(md: MarkdownIt): void {
  md.core.ruler.push('tags', (state) => {
    for (const [i, block] of state.tokens.entries()) {
      if (block.type !== 'inline' || state.tokens[i - 1]?.type !== 'paragraph_open')
        continue
      let links = 0
      block.children = block.children!.flatMap((token) => {
        links += token.type === 'link_open' ? 1 : token.type === 'link_close' ? -1 : 0
        if (token.type !== 'text' || links)
          return [token]
        return token.content.split(HASHTAG).filter(Boolean).map((content) => {
          const tag = content.startsWith('#') ? findTag(content.slice(1)) : undefined
          const part = new state.Token(tag ? 'html_inline' : 'text', '', 0)
          part.content = tag ? `<PostTag name="${tag}" />` : content
          return part
        })
      })
    }
  })
}
