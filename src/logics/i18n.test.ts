import type { RouteRecordNormalized } from 'vue-router'
import assert from 'node:assert/strict'
import { originalPath, routeIn, versionsIn } from './i18n'

const routes = [
  { path: '/posts/a', meta: { frontmatter: { lang: 'en' }, original: '/posts/cacando' } },
  { path: '/posts/cacando', meta: { frontmatter: { lang: 'pt' } } },
  { path: '/pt', meta: { frontmatter: { lang: 'pt' }, original: '/' } },
  { path: '/', meta: { frontmatter: {} } },
] as unknown as RouteRecordNormalized[]

// A translation with its own slug stays tied to the original, which comes first
assert.equal(originalPath(routes[0]!), '/posts/cacando')
assert.deepEqual(versionsIn(routes, '/posts/cacando').map(v => v.path), ['/posts/cacando', '/posts/a'])

// RouteIn finds the translation, or falls back to the original
assert.equal(routeIn(routes, '/posts/cacando', 'en')?.path, '/posts/a')
assert.equal(routeIn(routes, '/posts/cacando', 'pt')?.path, '/posts/cacando')
assert.equal(routeIn(routes, '/', 'pt')?.path, '/pt')
assert.equal(routeIn(routes, '/', 'en')?.path, '/')
