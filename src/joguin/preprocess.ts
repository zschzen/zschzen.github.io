// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// One cartridge, every language: what changes with the language sits between directives on the flag LANG_<LANG>.
//   #ifdef LANG_EN
//   // Every test has a cost
//   #else
//   // Cada teste tem um custo
//   #endif
// It runs twice: before the code is shown, so a reader only sees their language, and before clang, so directives
// the reader types work too. Every other directive goes to clang as it is.

const DIRECTIVE = /^[ \t]*#[ \t]*(define|ifdef|ifndef|if|elif|else|endif)\b[ \t]*(\w*)/
const FLAG = /^LANG_[A-Z]+$/

export function flagOf(lang: string): string {
  return `LANG_${lang.toUpperCase()}`
}

/**
 * Keeps the code of `lang` and takes out the other blocks and the directives on languages: #ifdef, #ifndef, #else, #endif, #define.
 * Without a `lang`, a `#define LANG_PT` in the same file chooses; without that either, no flag is on and #else stays.
 * A language with no block of its own also gets the #else, or nothing where there is none.
 * `keepLines` leaves an empty line for each one taken out, so the messages of clang point at the right place.
 * Unbalanced code, or an #elif on a language, comes back untouched, for clang to judge.
 */
export function preprocess(text: string, lang?: string, keepLines = false): string {
  // shortcut: reads line by line, so a directive inside a block comment counts; tokenize if a cartridge ever needs one there
  const flags = new Set(lang ? [flagOf(lang)] : [])
  const blocks: { ours: boolean, on: boolean, closing?: boolean }[] = []
  const kept: string[] = []

  for (const line of text.split('\n')) {
    const [, word, name = ''] = DIRECTIVE.exec(line) ?? []
    const active = blocks.every(({ on }) => on)
    let ours = word !== 'if' && FLAG.test(name)
    if (word === 'define') {
      if (ours && active && !lang)
        flags.add(name)
    }
    else if (word?.startsWith('if')) {
      blocks.push({ ours, on: !ours || flags.has(name) === (word === 'ifdef') })
    }
    else if (word) {
      const block = blocks.at(-1)
      if (!block || (block.ours && (word === 'elif' || (word === 'else' && block.closing))))
        return text
      ours = block.ours
      if (word === 'endif') {
        blocks.pop()
      }
      else if (ours) {
        block.on = !block.on
        block.closing = true
      }
    }
    if (active && !ours)
      kept.push(line)
    else if (keepLines)
      kept.push('')
  }
  return blocks.length ? text : kept.join('\n')
}
