// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// The script of an exported page: runs the cartridge the page carries. See export.ts, which writes the page,
// and scripts/joguin-player.ts, which turns this file into the text that goes in it.
import type { ExportedCart } from './export'
import { JoguinConsole } from './console'

const cart = JSON.parse(document.getElementById('cart')!.textContent!) as ExportedCart
const canvas = document.querySelector('canvas')!
const playButton = document.querySelector<HTMLButtonElement>('[data-play]')!
const actions = document.querySelectorAll<HTMLButtonElement>('[data-action]')
const alertBox = document.querySelector<HTMLElement>('.joguin-alert')!
const dark = matchMedia('(prefers-color-scheme: dark)')

dark.addEventListener('change', () => document.documentElement.classList.toggle('dark', dark.matches))

function fail(error?: unknown) {
  const text = error instanceof Error ? error.message : ''
  alertBox.textContent = [cart.noStart, cart.errors[text] ?? text].filter(Boolean).join(': ')
  alertBox.hidden = false
}

async function start() {
  const bytes = new Uint8Array(await (await fetch(cart.wasm)).arrayBuffer())
  const joguin = await JoguinConsole.create(canvas, () => fail())
  let playing = false
  const toggle = () => {
    playing = !playing
    if (playing)
      joguin.play()
    else
      joguin.pause()
    const [play, pause] = playButton.children as unknown as HTMLElement[]
    play!.hidden = playing
    pause!.hidden = !playing
    playButton.title = playing ? cart.pause : cart.resume
    playButton.setAttribute('aria-label', playButton.title)
    for (const button of actions)
      button.disabled = !playing
  }
  joguin.run(cart.file, bytes)
  playButton.onclick = toggle
  for (const button of actions)
    button.onclick = () => joguin.act(button.dataset.action!)
  // The keys work at once, without a ring nobody asked for; it shows the next time
  canvas.style.outline = 'none'
  canvas.addEventListener('blur', () => canvas.style.outline = '', { once: true })
  canvas.focus()
  toggle()
}

start().catch(fail)
