// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// The cartridges of the posts: src/joguin/carts/<post>/<name>.c, the headers beside it, and what
// `pnpm build:carts` makes from them for each language: <name>.<lang>.wasm, and the thumbnails
// <name>.<lang>.png and <name>.<lang>.loop.gif.
import type { Headers } from './compile'
import { preprocess } from './preprocess'

export interface Cart {
  /** Name of the source file, as the reader sees it */
  file: string
  wasm: string
  /** The scene at rest, for readers who prefer less motion */
  still?: string
  /** The scene in use */
  loop?: string
  /** In one language only, as `headers` */
  source: () => Promise<string>
  /** The headers of its folder, by file name */
  headers: () => Promise<Headers>
}

const texts = import.meta.glob<string>('./carts/**/*.{c,h}', { query: '?raw', import: 'default' })
// Never inlined: every post with an embed carries this list, so each cartridge should cost it an address and no more
const urls = import.meta.glob<string>('./carts/**/*.{wasm,png,gif}', { query: '?url&no-inline', import: 'default', eager: true })

/** Throws on an unknown name, which stops the build of the site instead of a reader's click. */
export function findCart(name: string, lang: string): Cart {
  const path = `./carts/${name}`
  const folder = path.slice(0, path.lastIndexOf('/') + 1)
  const source = texts[`${path}.c`]
  const wasm = urls[`${path}.${lang}.wasm`]
  if (!source || !wasm)
    throw new Error(`JOGUIN cartridge "${name}" needs src/joguin/carts/${name}.c and its .${lang}.wasm (pnpm build:carts ${name})`)
  return {
    file: `${path.slice(folder.length)}.c`,
    wasm,
    still: urls[`${path}.${lang}.png`],
    loop: urls[`${path}.${lang}.loop.gif`],
    source: async () => preprocess(await source(), lang),
    headers: async () => {
      const own = Object.entries(texts).filter(([file]) => file.startsWith(folder) && /^[^/]+\.h$/.test(file.slice(folder.length)))
      return Object.fromEntries(await Promise.all(own.map(async ([file, load]) => [file.slice(folder.length), preprocess(await load(), lang)] as const)))
    },
  }
}

/** The functions a cartridge exports, for the buttons that call them: the reader may have taken one away. */
export async function listRoutines(program: Uint8Array<ArrayBuffer>): Promise<string[]> {
  return WebAssembly.Module.exports(await WebAssembly.compile(program)).filter(({ kind }) => kind === 'function').map(({ name }) => name)
}
