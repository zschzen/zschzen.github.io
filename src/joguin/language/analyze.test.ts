// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { preprocess } from '../preprocess'
import { analyze, findProblems, symbolAt, usesOf } from './analyze'

const read = (folder: string, kind: string) => readdirSync(folder).filter(name => name.endsWith(kind)).map(name => [name, readFileSync(`${folder}/${name}`, 'utf-8')] as [string, string])
const sdk = read('src/joguin/vendor/include', '.h')
const inLang = (files: [string, string][], lang: string) => files.map(([name, text]) => [name, preprocess(text, lang)] as [string, string])
const carts = inLang(read('src/joguin/carts/boids', '.c'), 'pt')
const own = inLang(read('src/joguin/carts/boids', '.h'), 'pt')
const check = (text: string) => findProblems(analyze([...sdk, ['cart.c', text]])).map(({ kind, name, expected, got }) => [kind, name, ...expected === undefined ? [] : [expected, got]].join(' '))

// The carts of the site compile without a warning, so anything said about them is false
assert.ok(carts.length)
for (const [name, text] of [...carts, ...own])
  assert.deepEqual(findProblems(analyze([...sdk, ...own.filter(([header]) => header !== name), [name, text]])).filter(({ kind }) => name.endsWith('.c') || !kind.startsWith('unused')), [], name)

assert.deepEqual(check('void cart_draw( void ) { jg_cls( 0 ); '), ['unclosed {'])
assert.deepEqual(check('void cart_draw( void ) { jg_cls( 0 ) ); }'), ['unexpected )'])
assert.deepEqual(check('void cart_draw( void ) { jg_pix( 1, JG_CLAMP( 1, 2, 3 ) ); jg_cls( JG_RGB( 1, 2 ) ); }'), ['args jg_pix 3 2', 'args JG_RGB 3 2'])
assert.deepEqual(check('void cart_draw( void ) { draw( 1 ); }'), ['undeclared draw'])
assert.deepEqual(check('static int a, used;\nstatic int f( int x ) { return x; }\nvoid cart_draw( void ) { int i = used, j; for( int k = 0; k < i; ++k ) {} }'), ['unusedVariable a', 'unusedFunction f', 'unusedVariable j'])
assert.deepEqual(check('// f( ) {\nvoid cart_draw( void ) { jg_print( "a ( b, c", 1, 2, 3, 4 ); }\n#ifdef X\n{\n#endif'), [])

const analysis = analyze([...sdk, ...own, carts.find(([name]) => name === 'neighbours.c')!])
assert.equal(usesOf(analysis, 'test').length, 2)
assert.equal(usesOf(analysis, 'swap_search').length, 1)
assert.equal(symbolAt(analysis, 'test', 0)!.doc, 'Cada teste tem um custo, seja o boid vizinho ou não')
assert.equal(symbolAt(analysis, 'jg_pix', 0)!.signature, 'void jg_pix( int x, int y, uint32_t color )')
assert.equal(symbolAt(analysis, 'jg_pix', 0)!.doc, 'Draw a pixel')
assert.equal(symbolAt(analysis, 'draw_cell', 0)!.file, 'scene.h')
