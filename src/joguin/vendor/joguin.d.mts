// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// Types of joguin.mjs, the Emscripten output of platform/web in the joguin repository
export interface JoguinModule {
  HEAPU8: Uint8Array
  HEAP16: Int16Array
  _jg_web_cart_buffer: () => number
  _jg_web_frame: () => number
  _jg_web_call: (name: number) => number
  _jg_web_close: () => void
  _jg_web_button: (id: number, down: number) => void
  _jg_web_key: (key: number, down: number) => void
  _jg_web_mouse: (x: number, y: number, buttons: number, scroll: number) => void
  cwrap: (name: string, returns: string | null, args: string[]) => (...args: unknown[]) => unknown
}

export default function createJoguin(options?: { locateFile?: (path: string) => string }): Promise<JoguinModule>
