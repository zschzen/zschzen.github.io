// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// Compiles a JOGUIN cartridge with clang. Shared by the browser worker and scripts/build-carts.ts,
// so the prebuilt cartridges and the ones compiled by a reader come from the same flags.
import type { RunOptions } from '@yowasp/clang'
import { commands } from '@yowasp/clang'
import { flagOf, preprocess } from './preprocess'

/** Headers by file name */
export type Headers = Record<string, string>

export interface Compiled {
  wasm?: Uint8Array<ArrayBuffer>
  messages: string
}

export interface CompileOptions {
  /** The language its blocks are chosen for: see preprocess.ts */
  lang: string
  fetchProgress?: RunOptions['fetchProgress']
  /** Warnings stop the compilation: for the cartridges of the site */
  strict?: boolean
  /** Read the code for its problems and make nothing */
  checkOnly?: boolean
}

/** `sdk` holds the console's headers, included as "joguin/<name>"; `own` the ones beside the cartridge. */
export async function compileCart(source: string, sdk: Headers, own: Headers, { lang, fetchProgress, strict, checkOnly }: CompileOptions): Promise<Compiled> {
  // Cart data starts above the console RAM, which the host copies over address 0
  const ramSize = Number(/#define JG_RAM_SIZE\s+(0x[0-9a-f]+)/i.exec(sdk['jg_ram.h'] ?? '')?.[1])
  if (!ramSize)
    throw new Error('JG_RAM_SIZE not found in jg_ram.h')

  const stderr: Uint8Array[] = []
  const decoder = new TextDecoder()
  const text = () => stderr.map(chunk => decoder.decode(chunk, { stream: true })).join('')
  try {
    // clang's own first step fetches the toolchain without reporting progress, so fetch it before that
    if (fetchProgress)
      await commands.clang(undefined, undefined, { fetchProgress })
    const tree = await commands.clang([
      '--target=wasm32',
      '-std=c99',
      '-O2',
      '-ffreestanding',
      '-Wall',
      '-Wextra',
      ...strict ? ['-Werror'] : [],
      '-I.',
      `-D${flagOf(lang)}=`, // For what preprocess leaves to clang, such as #if defined(LANG_EN)
      ...checkOnly ? ['-fsyntax-only'] : ['-nostdlib', '-Wl,--no-entry', `-Wl,--global-base=${ramSize}`, '-Wl,--strip-all', '-o', 'cart.wasm'],
      'cart.c',
    ], { ...Object.fromEntries(Object.entries(own).map(([file, text]) => [file, preprocess(text, lang, true)])), 'joguin': sdk, 'cart.c': preprocess(source, lang, true) }, {
      stdout: null,
      decodeASCII: false,
      stderr: (chunk) => {
        if (chunk)
          stderr.push(chunk)
      },
    })
    const wasm = tree?.['cart.wasm']
    return { wasm: wasm instanceof Uint8Array ? new Uint8Array(wasm) : undefined, messages: text() }
  }
  catch (error) {
    // clang exits non-zero on a compile error, with its messages in stderr; anything else is not the code's fault
    if (!stderr.length)
      throw error
    return { messages: text() }
  }
}
