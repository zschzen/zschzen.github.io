// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// Runs clang off the main thread
import type { Compiled, Headers } from './compile'
import { storedFetch } from './toolchain'

export interface CompileRequest {
  id: number
  source: string
  /** The headers beside the cartridge */
  headers: Headers
  lang: string
  checkOnly?: boolean
}

export type CompileReply = { id: number } & (Compiled | { progress: number } | { error: string })

const files = import.meta.glob<string>('./vendor/include/*.h', { query: '?raw', import: 'default', eager: true })
const sdk = Object.fromEntries(Object.entries(files).map(([path, text]) => [path.split('/').pop()!, text]))

// Before ./compile loads: the compiler keeps the fetch it finds at that moment
globalThis.fetch = storedFetch(globalThis.fetch.bind(globalThis))
const loading = import('./compile')

// One at a time: two clangs at once would take twice the memory
let last = Promise.resolve()
globalThis.onmessage = (event: MessageEvent<CompileRequest>) => {
  last = last.then(() => handle(event))
}

async function handle({ data: { id, source, headers, lang, checkOnly } }: MessageEvent<CompileRequest>): Promise<void> {
  const reply = (message: Compiled | { progress: number } | { error: string }) => globalThis.postMessage({ id, ...message } satisfies CompileReply)
  try {
    const { compileCart } = await loading
    reply(await compileCart(source, sdk, headers, {
      lang,
      checkOnly,
      fetchProgress: ({ totalLength, doneLength }) => reply({ progress: totalLength ? doneLength / totalLength : 0 }),
    }))
  }
  catch (error) {
    reply({ error: error instanceof Error ? error.message : String(error) })
  }
}
