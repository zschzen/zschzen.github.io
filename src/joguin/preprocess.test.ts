// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { preprocess } from './preprocess'

const both = 'a\n#ifdef LANG_EN\nen\n#else\npt\n#endif\nb'
assert.equal(preprocess(both, 'en'), 'a\nen\nb')
assert.equal(preprocess(both, 'pt'), 'a\npt\nb')
assert.equal(preprocess(both, 'en', true), 'a\n\nen\n\n\n\nb')
assert.equal(preprocess(preprocess(both, 'en'), 'en'), 'a\nen\nb')

// No flag, or a language the cartridge does not have: #else, or nothing
assert.equal(preprocess(both), 'a\npt\nb')
assert.equal(preprocess(both, 'fr'), 'a\npt\nb')
assert.equal(preprocess('a\n#ifdef LANG_EN\nen\n#endif'), 'a')

// #define chooses only when nobody else did
assert.equal(preprocess(`#define LANG_EN\n${both}`), 'a\nen\nb')
assert.equal(preprocess(`#define LANG_EN\n${both}`, 'pt'), 'a\npt\nb')

// Other directives pass, with blocks inside one another
assert.equal(preprocess('#if X\n  # ifndef LANG_EN\n#ifdef Y\npt\n#else\nz\n#endif\n#endif\n#elif Z\n#endif', 'pt'), '#if X\n#ifdef Y\npt\n#else\nz\n#endif\n#elif Z\n#endif')
assert.equal(preprocess('#ifdef LANG_EN\n#ifdef LANG_PT\na\n#else\nb\n#endif\n#else\nc\n#endif', 'pt'), 'c')

for (const broken of ['#ifdef LANG_EN\na', 'a\n#endif', '#ifdef LANG_EN\n#else\n#else\n#endif', '#ifdef LANG_EN\na\n#elif defined(LANG_PT)\nb\n#endif'])
  assert.equal(preprocess(broken, 'en'), broken)
