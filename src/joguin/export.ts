// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// A cartridge as one HTML file that runs by itself, offline and from disk: the console, the cartridge and the embed.
// The page is a copy of the embed on screen with the CSS rules and fonts it uses, so it always looks like the site.
import player from 'virtual:joguin-player'
import { site } from '../site'

/** What the page carries for player.ts */
export interface ExportedCart {
  file: string
  /** The cartridge as a data: URL */
  wasm: string
  pause: string
  resume: string
  noStart: string
  errors: Record<string, string>
}

export interface ExportOptions extends Omit<ExportedCart, 'wasm'> {
  program: Uint8Array<ArrayBuffer>
  /** What the cartridge exports; the buttons that call anything else stay behind */
  routines: string[]
  /** Parts marked data-export="drop" stay behind too */
  embed: HTMLElement
  title: string
  lang: string
}

// The card grows with the window, and the scene still fits with the bars around it
const LAYOUT = `
body { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; min-height: 100vh; min-height: 100svh; margin: 0; padding: 16px; background: var(--background); }
html { overflow-y: auto; }
.joguin-embed { width: max(min(100%, 288px), min(100%, 960px, (100vh - 230px) * 480 / 272)); margin: 0; }
.joguin-screen { width: 100%; }
footer { font-size: 13px; color: var(--muted-foreground); }
/* Browsers write out a shorthand made of a variable as nothing, so the masks of the icons do not come along */
[class*='i-ph-'] { -webkit-mask: var(--un-icon) no-repeat 0 0 / 100% 100%; mask: var(--un-icon) no-repeat 0 0 / 100% 100%; }
[hidden] { display: none !important; }
.joguin-alert { position: absolute; inset: auto 0 12px; width: max-content; max-width: 90%; margin: auto; padding: 8px 12px; border-radius: 10px; background: var(--background); text-align: center; }
`

const LICENSE = '<!-- The JOGUIN console in this page: Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen), GNU AGPL 3.0 or later, https://www.gnu.org/licenses/agpl-3.0.html -->'

/** Starts the download of the page, named after the cartridge. */
export async function exportCart({ program, routines, embed, title, lang, ...rest }: ExportOptions): Promise<void> {
  const cart: ExportedCart = { ...rest, wasm: await toDataUrl(new Blob([program], { type: 'application/wasm' })) }
  const page = document.implementation.createHTMLDocument(title)
  const add = <K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, props: Partial<HTMLElementTagNameMap[K]>) =>
    parent.appendChild(Object.assign(page.createElement(tag), props))

  page.documentElement.lang = lang
  page.documentElement.className = 'dark' // So the rules of both themes come along; the script below sets the right one
  page.body.className = document.body.className
  page.body.append(page.importNode(embed, true))
  for (const part of page.querySelectorAll('[data-export="drop"]'))
    part.remove()
  for (const button of page.querySelectorAll<HTMLButtonElement>('[data-action]')) {
    const action = button.dataset.action!
    if (!action.includes(':') && !routines.includes(action))
      button.remove()
    button.disabled = false
    button.removeAttribute('title')
  }
  const group = page.querySelector('.joguin-actions')
  if (group && !group.querySelector('button'))
    group.remove()
  const canvas = page.querySelector('canvas')!
  Object.assign(canvas, { id: 'screen', width: 480, height: 272, tabIndex: 0 })
  add(page.querySelector('.joguin-screen')!, 'div', { hidden: true, className: 'joguin-alert' }).setAttribute('role', 'alert')
  const play = page.querySelector('[data-play]')!
  play.removeAttribute('aria-disabled')
  play.innerHTML = '<span class="i-ph-play-fill icon-md" aria-hidden="true"></span><span class="i-ph-pause-fill icon-md" aria-hidden="true" hidden></span>'
  const link = add(add(page.body, 'footer', {}), 'a', { className: 'link', textContent: new URL(site.url).host })
  link.href = site.url + location.pathname

  page.head.insertAdjacentHTML('afterbegin', '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">')
  add(page.head, 'style', { textContent: (await collectStyles(page)).replaceAll('</', '<\\/') + LAYOUT })
  add(page.head, 'script', { textContent: `document.documentElement.classList.toggle('dark', matchMedia('(prefers-color-scheme: dark)').matches)` })
  add(page.body, 'script', { type: 'application/json', id: 'cart', textContent: JSON.stringify(cart).replaceAll('<', '\\u003C') })
  add(page.body, 'script', { type: 'module', textContent: player.replace(/<(?=\/script|!--)/gi, '\\x3C') })

  const file = document.createElement('a')
  file.href = URL.createObjectURL(new Blob([`<!doctype html>\n${LICENSE}\n${page.documentElement.outerHTML}`], { type: 'text/html' }))
  file.download = cart.file.replace(/\.c$/, '.html')
  file.click()
  setTimeout(() => URL.revokeObjectURL(file.href), 60_000) // Some browsers read the file only after the click returns
}

/** The rules of this site that reach something in the page, states such as :hover included, and the fonts as data. */
async function collectStyles(page: Document): Promise<string> {
  const fonts = new Map<string, CSSFontFaceRule>()
  const reaches = (selector: string) => {
    try {
      return page.querySelector(selector.replace(/(?<!\\)::?(?!not\b|where\b|is\b|has\b|root\b|last-child\b)[a-z-]+(?:\([^)]*\))?/g, ':not(x-none)'))
    }
    catch {
      return false
    }
  }
  const pick = (rules: CSSRuleList): string => [...rules].map((rule) => {
    if (rule instanceof CSSStyleRule)
      return reaches(rule.selectorText) ? rule.cssText : ''
    if (rule instanceof CSSFontFaceRule) {
      // The text and the key caps, in the Latin file: it has every letter of the languages of the site
      const url = /url\("?([^")]+)/.exec(rule.style.getPropertyValue('src'))?.[1]
      if (url && /Schibsted|DM Mono/.test(rule.style.getPropertyValue('font-family')) && /U\+(?:\?\?|0+-0*FF)/i.test(rule.style.getPropertyValue('unicode-range')))
        fonts.set(new URL(url, rule.parentStyleSheet?.href ?? location.href).href, rule)
      return ''
    }
    if (rule instanceof CSSGroupingRule) {
      const inside = pick(rule.cssRules)
      return inside && `${rule.cssText.slice(0, rule.cssText.indexOf('{'))}{${inside}}`
    }
    return ''
  }).join('\n')

  const css = [...document.styleSheets].map((sheet) => {
    try {
      return pick(sheet.cssRules)
    }
    catch { // Another site's, such as an extension's
      return ''
    }
  }).join('\n')
  // One variable file serves every weight. Without it the page falls back to the system font
  const faces = await Promise.all([...fonts].map(async ([url, rule]) => {
    const response = await fetch(url).catch(() => undefined)
    return response?.ok
      ? `@font-face { font-family: ${rule.style.getPropertyValue('font-family')}; font-weight: 400 500; src: url(${await toDataUrl(await response.blob())}) format("woff2"); }`
      : ''
  }))
  return [...faces, css].join('\n')
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
