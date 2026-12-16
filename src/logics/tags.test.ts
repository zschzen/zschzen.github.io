import assert from 'node:assert/strict'
import { findTag, fold, tagWords } from './tags'

assert.equal(findTag('física'), 'physics')
assert.equal(findTag('FISICA'), 'physics')
assert.equal(findTag('physics'), 'physics')
assert.equal(findTag('nada'), undefined)
assert.ok(tagWords(['physics']).includes(fold('#Físi')))
assert.equal(tagWords([]), '')
