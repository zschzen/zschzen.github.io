// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// `virtual:joguin-player`: src/joguin/player.ts and all it needs, the console's .wasm too, as the text of one script.
// The exported pages carry it, so they run from a file on disk, where a page cannot load the files beside it.
import type { Plugin, Rolldown } from 'vite'
import { isAbsolute, resolve } from 'node:path'
import { build } from 'vite'

const ID = 'virtual:joguin-player'
const ENTRY = resolve(import.meta.dirname, '../src/joguin/player.ts')

export function joguinPlayer(): Plugin {
  return {
    name: 'joguin-player',
    resolveId: id => id === ID ? `\0${ID}` : undefined,
    async load(id) {
      if (id !== `\0${ID}`)
        return
      const { output } = await build({
        configFile: false,
        publicDir: false,
        logLevel: 'warn',
        plugins: [{
          name: 'one-wasm',
          // The console's own fallback address, unused because console.ts gives one; kept, it would bring the .wasm in twice
          transform: (code, file) => file.endsWith('/joguin.mjs') ? code.replace('new URL("joguin.wasm",import.meta.url).href', '""') : undefined,
        }],
        build: {
          write: false,
          target: 'es2022',
          assetsInlineLimit: () => true,
          modulePreload: false,
          rolldownOptions: { input: ENTRY, output: { codeSplitting: false } },
        },
      }) as Rolldown.RolldownOutput
      const [script, ...rest] = output
      if (rest.length)
        this.error(`The player must be one file, but it also made ${rest.map(file => file.fileName).join(', ')}`)
      for (const file of Object.keys(script.modules).filter(isAbsolute)) // The rest are modules of the bundler
        this.addWatchFile(file.split('?')[0]!)
      return `export default ${JSON.stringify(script.code)}`
    },
  }
}
