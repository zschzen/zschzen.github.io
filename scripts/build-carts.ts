// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// Makes what the embeds start with from src/joguin/carts/<post>/<name>.c, once for each language: the .wasm, so
// readers only download clang when they change the code, and the two thumbnails. Run it after editing a cartridge:
//   pnpm build:carts                    all of them
//   pnpm build:carts boids/neighbours   only these
// The thumbnails show the pointer crossing the scene and, half way, the first routine the cartridge exports. One played
// in another way has a <name>.demo.js beside it, `export default (pad, t, before) => {}`: see Pad in record-carts.ts.
import { basename, dirname } from 'node:path'
import fg from 'fast-glob'
import fs from 'fs-extra'
import { compileCart } from '../src/joguin/compile'
import { LANGS } from '../src/logics/i18n'
import { makeVariants } from './img-compress'
import { recordCarts } from './record-carts'

const CARTS = 'src/joguin/carts'

function readHeaders(folder: string) {
  return Object.fromEntries(fg.sync(`${folder}/*.h`).map(path => [basename(path), fs.readFileSync(path, 'utf-8')]))
}

const sdk = readHeaders('src/joguin/vendor/include')
const names = process.argv.slice(2)
const carts = names.length ? names.map(name => `${CARTS}/${name}`) : fg.sync(`${CARTS}/**/*.c`).map(path => path.slice(0, -2))
const built: string[] = []

for (const [source, lang] of carts.flatMap(cart => Object.keys(LANGS).map(lang => [cart, lang] as const))) {
  const cart = `${source}.${lang}`
  const { wasm, messages } = await compileCart(fs.readFileSync(`${source}.c`, 'utf-8'), sdk, readHeaders(dirname(source)), { lang, strict: true })
  if (messages)
    console.error(`${source}.c (${lang})\n${messages}`)
  if (!wasm) {
    process.exitCode = 1
    continue
  }
  fs.writeFileSync(`${cart}.wasm`, wasm)
  built.push(cart)
  console.log(`${cart}: ${wasm.length} bytes`)
}
if (built.length) {
  await recordCarts(built)
  await makeVariants()
}
