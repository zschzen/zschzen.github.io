// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// Keeps the compiler's ~100 MB on the reader's disk, so it is downloaded once and not once per visit.
// The HTTP cache alone does not promise that for files this big, nor can a page ask it what it holds.
// The package exports only its entry point, and the page must know these two addresses to look them up
/* eslint-disable antfu/no-import-node-modules-by-path */
import resources from '../../node_modules/@yowasp/clang/gen/llvm-resources.tar?url'
import core from '../../node_modules/@yowasp/clang/gen/llvm.core.wasm?url'
/* eslint-enable antfu/no-import-node-modules-by-path */

const NAME = 'joguin-toolchain'
const paths = [core, resources].map(url => url.split('?')[0]!) // Their names carry a hash of the content

/** Whether this version of the toolchain is already here. */
export async function isStored(): Promise<boolean> {
  try {
    const cache = await caches.open(NAME)
    const found = await Promise.all(paths.map(path => cache.match(path, { ignoreSearch: true })))
    return found.every(Boolean)
  }
  catch {
    return false // No storage here (private window, plain http): ask and download as usual
  }
}

/** A fetch for the compiler that reads and fills the cache; a download cut short is never stored. */
export function storedFetch(network: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, globalThis.location.href)
    if (!paths.includes(url.pathname))
      return network(input, init)
    let cache: Cache
    try {
      cache = await caches.open(NAME)
      const stored = await cache.match(url.pathname, { ignoreSearch: true })
      if (stored)
        return stored
    }
    catch {
      return network(input, init)
    }
    const response = await network(input, { ...init, cache: 'no-store' }) // One copy on disk is enough
    if (response.ok)
      void cache.put(url.pathname, response.clone()).then(() => dropOld(cache)).catch(() => {}) // A full disk only costs the next download
    return response
  }
}

/** Files of a compiler version the site no longer uses. */
async function dropOld(cache: Cache): Promise<void> {
  for (const request of await cache.keys()) {
    if (!paths.includes(new URL(request.url).pathname))
      await cache.delete(request)
  }
}
