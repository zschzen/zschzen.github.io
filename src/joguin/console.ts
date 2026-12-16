// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// The JOGUIN console in a canvas, adapted from joguin-web for an embed in the middle of a page:
// it never takes focus or the page scroll by itself, works by touch and stops while paused.
import type { JoguinModule } from './vendor/joguin.mjs'
import createJoguin from './vendor/joguin.mjs'
import wasmUrl from './vendor/joguin.wasm?url'

const SCREEN_WIDTH = 480
const SCREEN_HEIGHT = 272

const STEP = 1000 / 60
const MAX_CATCHUP = 4 // Frames run at most per animation frame, so a stalled tab does not spiral
const SAMPLE_RATE = 44100
const FRAME_SAMPLES = 735 // Stereo samples per console frame
const AUDIO_LEAD = 0.05 // Seconds queued ahead when the sound restarts
const AUDIO_MAX_QUEUE = 0.12 // Seconds queued at most; more is dropped to keep latency low
const CART_MAX = 1 << 20
const SKIP_BUTTON = 6 // X, not start: it opens the console's SETUP
const BOOT_SKIP_FRAME = 30 // JG_BOOT_SKIP_FRAME of the console, the first frame that accepts a skip

// Pad 0, in the order of the JG_BTN_* ids, and the key that stands for each button
const BUTTONS = ['up', 'down', 'left', 'right', 'a', 'b', 'x', 'y', 'start']
const BUTTON_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyX', 'KeyA', 'KeyS', 'Enter']

// KeyboardEvent.code of each HID keyboard id from 40 on; a dash is a key left to the browser. Tab is the way out of
// the screen, F5 reloads the page and F1 would open the console's SETUP. Shift, Ctrl and Alt are past JG_KEYS.
const KEY_CODES = (
  'Enter Escape Backspace - Space Minus Equal BracketLeft BracketRight Backslash - Semicolon Quote Backquote Comma Period Slash CapsLock '
  + '- - - - - - - - - - - - PrintScreen ScrollLock Pause Insert Home PageUp Delete End PageDown ArrowRight ArrowLeft ArrowDown ArrowUp '
  + 'NumLock NumpadDivide NumpadMultiply NumpadSubtract NumpadAdd NumpadEnter Numpad1 Numpad2 Numpad3 Numpad4 Numpad5 Numpad6 Numpad7 '
  + 'Numpad8 Numpad9 Numpad0 NumpadDecimal IntlBackslash'
).split(' ')

/** USB HID usage id of a KeyboardEvent.code, the console's JG_KEY_* numbering; -1 for keys left to the browser. */
function keyId(code: string): number {
  if (/^Key[A-Z]$/.test(code))
    return 4 + code.charCodeAt(3) - 65
  if (/^Digit[1-9]$/.test(code))
    return 30 + code.charCodeAt(5) - 49
  if (code === 'Digit0')
    return 39
  const id = KEY_CODES.indexOf(code)
  return id < 0 ? -1 : 40 + id
}

/**
 * PointerEvent.buttons (left 1, right 2, middle 4) to the JG_MOUSE_* bits (left 1, middle 2, right 4).
 * Back 8 and forward 16 keep their bits, which the console passes on without a name for them.
 */
function consoleButtons(dom: number): number {
  return (dom & 1) | ((dom & 4) >> 1) | ((dom & 2) << 1) | (dom & 24)
}

export class JoguinConsole {
  private readonly load: (name: string, size: number) => void
  private readonly call: (name: string) => void
  private readonly observer = new ResizeObserver(() => this.resize())
  private readonly listeners = new AbortController()
  private audio: AudioContext | undefined
  private audioTime = 0
  private lag = 0
  private last = 0
  private raf = 0
  private pointer = { x: 0, y: 0, held: 0, pressed: 0 } // `pressed` keeps a click shorter than a frame until one sees it

  private constructor(private readonly module: JoguinModule, private readonly canvas: HTMLCanvasElement, onLost: () => void) {
    this.load = module.cwrap('jg_web_load', null, ['string', 'number']) as (name: string, size: number) => void
    this.call = module.cwrap('jg_web_call', null, ['string']) as (name: string) => void
    this.listen()
    // The browser takes the context away when the GPU restarts or the page holds too many
    canvas.addEventListener('webglcontextlost', onLost, { signal: this.listeners.signal })
  }

  /** The canvas needs an id: the console finds it by selector. Starts paused. */
  static async create(canvas: HTMLCanvasElement, onLost: () => void): Promise<JoguinConsole> {
    const module = await createJoguin({ locateFile: () => wasmUrl })
    // The console asks for the high-performance GPU, which wakes the dedicated one of a laptop for a 2D scene.
    // A canvas has a single context, so it gets this one instead.
    canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' })
    const start = module.cwrap('jg_web_start', 'number', ['string']) as (selector: string) => number
    const code = withoutPagehide(() => start(`#${CSS.escape(canvas.id)}`))
    if (code !== 0)
      throw new Error(code === 1 ? 'no-webgl2' : 'no-gpu')
    const console = new JoguinConsole(module, canvas, onLost)
    console.resize()
    console.observer.observe(canvas)
    return console
  }

  /** Run a .wasm cartridge; problems show on the console's error screen. */
  run(name: string, bytes: Uint8Array): void {
    if (bytes.byteLength > CART_MAX)
      throw new Error('cart-too-big')
    this.module.HEAPU8.set(bytes, this.module._jg_web_cart_buffer())
    this.load(name, bytes.byteLength)
    // Holding a button skips the boot screen, which would delay the figure by seconds on every run
    this.module._jg_web_button(SKIP_BUTTON, 1)
    for (let i = 0; i <= BOOT_SKIP_FRAME; ++i)
      this.module._jg_web_frame()
    this.module._jg_web_button(SKIP_BUTTON, 0)
    this.module._jg_web_frame()
  }

  /**
   * Do what a button of the page stands for: the name of a function the cartridge exports with JG_EXPORT,
   * `pad:a` for a button of the pad or `key:KeyR` for a key, by its KeyboardEvent.code.
   */
  act(action: string): void {
    const [device, name] = action.split(':')
    if (name === undefined) {
      this.call(action)
      return
    }
    const id = device === 'pad' ? BUTTONS.indexOf(name) : keyId(name)
    const set = device === 'pad' ? this.module._jg_web_button : this.module._jg_web_key
    set(id, 1)
    this.frame()
    set(id, 0)
  }

  play(): void {
    if (this.raf)
      return
    void this.audio?.resume()
    this.last = performance.now()
    this.pointer.pressed = this.pointer.held // Clicks on a paused scene do nothing
    this.raf = requestAnimationFrame(now => this.tick(now))
  }

  pause(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    void this.audio?.suspend() // An open AudioContext keeps the audio hardware awake even in silence
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    this.observer.disconnect()
    this.listeners.abort()
    void this.audio?.close()
    // Browsers keep few WebGL contexts per page, do not wait for the garbage collector
    this.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private frame(): number {
    const { x, y, held, pressed } = this.pointer
    this.module._jg_web_mouse(x, y, pressed, 0)
    this.pointer.pressed = held
    return this.module._jg_web_frame()
  }

  private tick(now: number): void {
    let frames = 0

    this.raf = requestAnimationFrame(next => this.tick(next))
    this.lag += now - this.last
    this.last = now
    while (this.lag >= STEP && frames < MAX_CATCHUP) {
      this.sound(this.frame())
      this.lag -= STEP
      ++frames
    }
    if (frames === MAX_CATCHUP)
      this.lag = 0
  }

  /**
   * Uneven pixels come from nearest-neighbour stretching by a fraction. The drawing buffer is the next whole
   * multiple of the screen at or above the CSS box (the console fills it exactly) and the browser smooths it down.
   */
  private resize(): void {
    const scale = Math.max(1, Math.ceil(this.canvas.clientWidth * window.devicePixelRatio / SCREEN_WIDTH))
    if (this.canvas.width !== SCREEN_WIDTH * scale) {
      this.canvas.width = SCREEN_WIDTH * scale
      this.canvas.height = SCREEN_HEIGHT * scale
      this.module._jg_web_frame() // Resizing clears the canvas, and a paused console would stay black
    }
  }

  /** Queue one frame of samples (a pointer into the console memory, 0 when the frame was silent). */
  private sound(samples: number): void {
    const first = samples >> 1
    // Created by the first sound: a silent cartridge never holds the audio hardware
    if (!samples || (!this.audio && this.module.HEAP16.subarray(first, first + 2 * FRAME_SAMPLES).every(sample => sample === 0)))
      return
    const audio = this.audio ??= new AudioContext({ sampleRate: SAMPLE_RATE })
    if (audio.state !== 'running')
      return
    if (this.audioTime < audio.currentTime)
      this.audioTime = audio.currentTime + AUDIO_LEAD
    if (this.audioTime - audio.currentTime > AUDIO_MAX_QUEUE)
      return

    const buffer = audio.createBuffer(2, FRAME_SAMPLES, SAMPLE_RATE)
    const left = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    const heap = this.module.HEAP16
    for (let i = 0; i < FRAME_SAMPLES; ++i) {
      left[i] = heap[first + 2 * i]! / 32768
      right[i] = heap[first + 2 * i + 1]! / 32768
    }
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.start(this.audioTime)
    this.audioTime += FRAME_SAMPLES / SAMPLE_RATE
  }

  private listen(): void {
    const canvas = this.canvas
    const { signal } = this.listeners
    const key = (event: KeyboardEvent, down: number): void => {
      // Browser shortcuts stay with the browser, but a release always reaches the console
      if (down && (event.ctrlKey || event.metaKey || event.altKey))
        return
      const button = BUTTON_KEYS.indexOf(event.code)
      const id = keyId(event.code)
      if (button >= 0)
        this.module._jg_web_button(button, down)
      if (id >= 0) {
        this.module._jg_web_key(id, down)
        event.preventDefault()
      }
    }
    const pointer = (event: PointerEvent): void => {
      if (!event.isPrimary) // A second finger is not a second button
        return
      // The screen covers the whole canvas box, whatever the drawing buffer size
      const rect = canvas.getBoundingClientRect()
      const clamp = (value: number, max: number): number => Math.min(max - 1, Math.max(0, Math.floor(value)))
      this.pointer.x = clamp((event.clientX - rect.left) * SCREEN_WIDTH / rect.width, SCREEN_WIDTH)
      this.pointer.y = clamp((event.clientY - rect.top) * SCREEN_HEIGHT / rect.height, SCREEN_HEIGHT)
      this.pointer.held = event.type === 'pointercancel' ? 0 : consoleButtons(event.buttons)
      this.pointer.pressed |= this.pointer.held
    }
    // Autoscroll, paste and the page history sit on the other buttons. The click still focuses the scene.
    const claim = (event: MouseEvent): void => {
      if (event.button === 0)
        return
      event.preventDefault()
      if (event.type === 'mousedown')
        canvas.focus({ preventScroll: true })
    }
    let ours = false // The last press was on the scene

    canvas.addEventListener('keydown', event => key(event, 1), { signal })
    canvas.addEventListener('keyup', event => key(event, 0), { signal })
    canvas.addEventListener('pointermove', pointer, { signal })
    canvas.addEventListener('pointerup', pointer, { signal })
    canvas.addEventListener('pointercancel', pointer, { signal })
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId) // A release outside the canvas must arrive too
      pointer(event)
      // Sound needs a user gesture
      void this.audio?.resume()
    }, { signal })
    for (const type of ['mousedown', 'mouseup', 'auxclick'] as const)
      canvas.addEventListener(type, claim, { signal })
    // On the window: a right drag may end outside the canvas, and Windows opens the menu where it ends
    window.addEventListener('pointerdown', event => ours = event.target === canvas, { signal, capture: true })
    window.addEventListener('contextmenu', (event) => {
      if (event.target === canvas || (ours && event.button === 2))
        event.preventDefault()
    }, { signal, capture: true })
    // A key or button released while focus is elsewhere would stay held
    canvas.addEventListener('blur', () => {
      this.pointer.held = 0
      for (let id = 0; id < BUTTON_KEYS.length; ++id)
        this.module._jg_web_button(id, 0)
      for (let id = 0; id < 128; ++id)
        this.module._jg_web_key(id, 0)
    }, { signal })
  }
}

/**
 * The console registers a pagehide listener (to save its disk) that nobody can remove, and it would keep the
 * memory of each console alive after the reader goes to another page of the site. Embeds save nothing: drop it.
 */
function withoutPagehide<T>(start: () => T): T {
  const add = window.addEventListener
  window.addEventListener = () => {}
  try {
    return start()
  }
  finally {
    window.addEventListener = add
  }
}
