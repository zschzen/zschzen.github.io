// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// Records the thumbnails of the cartridges: each one runs in a headless Chromium, driven frame by frame,
// and what it draws becomes a still picture and a loop. img-compress.ts makes their lighter formats.
import type { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { buffer } from 'node:stream/consumers'
import fs from 'fs-extra'
import sharp from 'sharp'

const FRAMES = 36 // Played forward and backward at 12 a second: a loop of 6 seconds
const FRAME_TIME = 83
const TIMEOUT = 60_000
const VENDOR = 'src/joguin/vendor'

/** Paths without extension, <name>.<lang>: .wasm goes in, with an optional <name>.demo.js for every language; .png and .loop.gif come out. */
export async function recordCarts(carts: string[]): Promise<void> {
  const chrome = findChrome()
  const profile = await fs.mkdtemp(join(tmpdir(), 'joguin-'))
  const frames: Buffer[][] = carts.map(() => [])
  const finished = Promise.withResolvers<void>()
  finished.promise.catch(() => {}) // It may fail before anyone waits for it

  const server = http.createServer((request, response) => void (async () => {
    const [, route, index = '', file] = request.url!.split('/')
    const send = (type: string, body: string | Buffer) => response.setHeader('content-type', type).end(body)
    if (request.method === 'POST') {
      const body = await buffer(request)
      response.end()
      if (route === 'frame')
        frames[Number(index)]!.push(body)
      else if (route === 'done')
        finished.resolve()
      else
        finished.reject(new Error(body.toString()))
    }
    else if (!route) {
      send('text/html', `<!doctype html><script type="module">const __name = f => f; (${record})(${JSON.stringify({ count: carts.length, frames: FRAMES })})
        .then(() => fetch('/done', { method: 'POST' }), error => fetch('/error', { method: 'POST', body: String(error) }))</script>`)
    }
    else if (route === 'cart' && file === 'wasm') {
      send('application/wasm', await fs.readFile(`${carts[Number(index)]}.wasm`))
    }
    else if (route === 'cart' && file === 'demo.js') {
      const demo = `${carts[Number(index)]!.replace(/\.\w+$/, '')}.demo.js`
      send('text/javascript', await fs.pathExists(demo) ? await fs.readFile(demo) : `const __name = f => f; export default ${defaultDemo}`)
    }
    else if (route === 'joguin.mjs' || route === 'joguin.wasm') {
      send(route.endsWith('mjs') ? 'text/javascript' : 'application/wasm', await fs.readFile(join(VENDOR, route)))
    }
    else {
      response.writeHead(404).end()
    }
  })().catch(finished.reject))

  const timeout = setTimeout(() => finished.reject(new Error('Chromium took too long')), TIMEOUT * carts.length)
  let browser: ReturnType<typeof spawn> | undefined
  try {
    await once(server.listen(0, '127.0.0.1'), 'listening')
    const { port } = server.address() as { port: number }
    browser = spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', `http://127.0.0.1:${port}/`], { stdio: 'ignore' })
    browser.on('error', finished.reject)
    browser.on('exit', () => finished.reject(new Error('Chromium closed')))
    await finished.promise
  }
  finally {
    clearTimeout(timeout)
    if (browser?.pid && browser.exitCode === null) {
      browser.kill()
      await once(browser, 'exit')
    }
    server.close()
    server.closeAllConnections()
    await fs.rm(profile, { recursive: true, maxRetries: 10, retryDelay: 100 }) // Helpers of the browser outlive it by a moment
  }

  for (const [i, cart] of carts.entries()) {
    const pictures = [...frames[i]!, ...frames[i]!.slice(1, -1).reverse()]
    await sharp(pictures[0]).png({ effort: 10 }).toFile(`${cart}.png`)
    await sharp(pictures, { join: { animated: true } }).gif({ effort: 10, delay: pictures.map(() => FRAME_TIME) }).toFile(`${cart}.loop.gif`)
  }
}

function findChrome(): string {
  const found = process.env.CHROME ?? process.env.PATH!.split(delimiter)
    .flatMap(folder => ['chromium', 'google-chrome', 'chromium-browser'].map(name => join(folder, name)))
    .find(path => fs.existsSync(path))
  if (!found)
    throw new Error('The thumbnails need Chromium or Chrome: set CHROME to its path')
  return found
}

interface Pad {
  mouse: (x: number, y: number, buttons?: number) => void
  /** A JG_BTN_* id */
  button: (id: number, down: boolean) => void
  /** Run a function the cartridge exports */
  call: (routine: string) => void
  /** What it exports besides the callbacks of the console */
  routines: string[]
}

// These two run in the page, sent there as text: nothing from this module is in their reach

/** The pointer goes across the scene, and half way the first routine runs. `t` goes from 0 to 1, `before` is the last one. */
function defaultDemo(pad: Pad, t: number, before: number) {
  pad.mouse(240 - 130 * Math.cos(t * Math.PI), 112 + 38 * Math.sin(t * 2 * Math.PI))
  if (before < 0.5 && t >= 0.5 && pad.routines[0])
    pad.call(pad.routines[0])
}

async function record({ count, frames }: { count: number, frames: number }) {
  const { default: createJoguin } = await import('/joguin.mjs' as string)
  for (let cart = 0; cart < count; ++cart) {
    const canvas = Object.assign(document.createElement('canvas'), { id: `c${cart}`, width: 480, height: 272 })
    document.body.append(canvas)
    const joguin = await createJoguin()
    if (joguin.cwrap('jg_web_start', 'number', ['string'])(`#${canvas.id}`))
      throw new Error('The console did not start: no WebGL2 in this browser?')
    const bytes = new Uint8Array(await (await fetch(`/cart/${cart}/wasm`)).arrayBuffer())
    joguin.HEAPU8.set(bytes, joguin._jg_web_cart_buffer())
    joguin.cwrap('jg_web_load', null, ['string', 'number'])('cart.wasm', bytes.length)

    const { default: demo } = await import(`/cart/${cart}/demo.js`)
    const pad: Pad = {
      mouse: (x, y, held = 0) => joguin._jg_web_mouse(Math.round(x), Math.round(y), held, 0),
      button: (id, down) => joguin._jg_web_button(id, down ? 1 : 0),
      call: joguin.cwrap('jg_web_call', null, ['string']),
      routines: WebAssembly.Module.exports(await WebAssembly.compile(bytes))
        .filter(({ name, kind }) => kind === 'function' && !name.startsWith('cart_'))
        .map(({ name }) => name),
    }
    pad.button(6, true) // Skips the boot screen
    for (let i = 0; i <= 30; ++i)
      joguin._jg_web_frame()
    pad.button(6, false)
    demo(pad, 0, 0)
    let before = 0
    for (let i = 0; i < 400; ++i) // Time for the scene to spread
      joguin._jg_web_frame()

    for (let frame = 0; frame < frames; ++frame) {
      for (let step = 0; step < 5; ++step) {
        const t = (frame + step / 5) / (frames - 1)
        demo(pad, t, before)
        before = t
        joguin._jg_web_frame()
      }
      await fetch(`/frame/${cart}`, { method: 'POST', body: await (await fetch(canvas.toDataURL())).blob() })
    }
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
