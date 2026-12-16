// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// CodeMirror pane of the JOGUIN embed: C with completion, explanations, uses and problems.
// Its colours are the variables of JoguinEmbed.vue, so a change of theme needs nothing from here.
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { Diagnostic } from '@codemirror/lint'
import type { EditorState, Extension } from '@codemirror/state'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { Headers } from './compile'
import type { Analysis, CSymbol, Problem } from './language/analyze'
import type { Messages } from './messages'
import { snippetCompletion } from '@codemirror/autocomplete'
import { HighlightStyle, StreamLanguage, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { c } from '@codemirror/legacy-modes/mode/clike'
import { forEachDiagnostic, setDiagnostics, setDiagnosticsEffect } from '@codemirror/lint'
import { Prec, StateField } from '@codemirror/state'
import { Decoration, hoverTooltip, keymap, tooltips, ViewPlugin, WidgetType } from '@codemirror/view'
import { highlightCode, tags } from '@lezer/highlight'
import { basicSetup, EditorView } from 'codemirror'
import { check, isReady } from './compiler'
import { analyze, findProblems, isInside, KEYWORDS, symbolAt, usesOf } from './language/analyze'

export interface Problems {
  errors: number
  warnings: number
}

export interface EditorOptions {
  label: string
  doc: string
  /** The headers beside the cartridge, by file name */
  headers: Headers
  /** Language of the blocks clang reads: see preprocess.ts */
  lang: string
  /** Where lists and explanations open: outside the pane, which would cut them */
  popups: HTMLElement
  t: Messages
  onRun: () => void
  onChange: (text: string) => void
  onProblems: (problems: Problems) => void
}

const sdk = Object.entries(import.meta.glob<string>('./vendor/include/*.h', { query: '?raw', import: 'default', eager: true }))
  .map(([path, text]) => [path.split('/').pop()!, text] as [string, string])

const INSTANT_DELAY = 400
const COMPILER_DELAY = 800 // Milliseconds without typing before the compiler reads the code again

const language = StreamLanguage.define(c)

const highlighter = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier], color: 'var(--c-keyword)' },
  { tag: [tags.name, tags.propertyName, tags.macroName], color: 'var(--c-name)' },
  { tag: [tags.typeName, tags.number], color: 'var(--c-type)' },
  { tag: [tags.definition(tags.variableName), tags.function(tags.variableName), tags.labelName], color: 'var(--c-function)' },
  { tag: [tags.atom, tags.bool, tags.standard(tags.name)], color: 'var(--c-constant)' },
  { tag: [tags.operator, tags.escape], color: 'var(--c-operator)' },
  { tag: tags.string, color: 'var(--c-string)' },
  { tag: [tags.meta, tags.comment], color: 'var(--c-comment)' },
])

const theme: Extension = [
  syntaxHighlighting(highlighter),
  EditorView.theme({
    '&': { color: 'var(--code-ink)', backgroundColor: 'var(--code)' },
    '.cm-content': { caretColor: 'var(--caret)' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--caret)' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'var(--selection)' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--active-line)' },
    '.cm-gutters': { backgroundColor: 'var(--code)', color: 'var(--c-comment)', border: 'none' },
    '.cm-selectionMatch, &.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--match)' },
    '&.cm-focused .cm-nonmatchingBracket': { backgroundColor: 'transparent', color: 'var(--error)' },
    '.cm-foldPlaceholder': { backgroundColor: 'transparent', border: 'none', color: 'inherit' },
    '.cm-panels': { backgroundColor: 'var(--bar)', color: 'var(--code-ink)' },
    '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--line)' },
    '.cm-textfield, .cm-button': { background: 'var(--code)', border: '1px solid var(--line)', color: 'inherit' },
    '.cm-tooltip': { backgroundColor: 'var(--code)', color: 'var(--code-ink)', border: '1px solid var(--line)', borderRadius: '8px', overflow: 'hidden', width: 'max-content', maxWidth: 'min(420px, 92vw)' },
    // The box beside the list hangs out of it
    '.cm-tooltip.cm-tooltip-autocomplete': { overflow: 'visible' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: '\'DM Mono\', monospace', fontSize: '12px', maxHeight: '190px', borderRadius: '8px' },
    // The article's rules for lists reach in here
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '3px 8px', margin: '0' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li::before': { display: 'none' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--selection)', color: 'var(--code-ink)' },
    '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '600' },
    '.cm-diagnostic': { fontSize: '12px', padding: '6px 10px' },
    '.cm-diagnostic-error': { borderLeftColor: 'var(--error)' },
    '.cm-diagnostic-warning': { borderLeftColor: 'var(--warn)' },
    '.cm-lintRange-error, .cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy 1px', textUnderlineOffset: '3px' },
    '.cm-lintRange-error': { textDecorationColor: 'var(--error)' },
    '.cm-lintRange-warning': { textDecorationColor: 'var(--warn)' },
    '.cm-explain': { padding: '7px 10px', fontSize: '12px', lineHeight: '1.45', overflowWrap: 'anywhere' },
    '.cm-explain samp': { fontFamily: '\'DM Mono\', monospace', color: 'var(--c-function)' },
    '.cm-explain small': { color: 'var(--c-comment)' },
    // Over the code without taking room, so nothing jumps when it shows up
    '.cm-sticky': { position: 'absolute', inset: '0 0 auto', zIndex: '1', display: 'flex', overflow: 'hidden', width: '100%', textAlign: 'left', whiteSpace: 'pre', font: 'inherit', fontFamily: '\'DM Mono\', monospace', lineHeight: '1.55', color: 'inherit', backgroundColor: 'var(--code)', borderBottom: '1px solid var(--line)', cursor: 'pointer' },
    '.cm-sticky[hidden]': { display: 'none' },
    '.cm-sticky-number': { flex: 'none', textAlign: 'right', color: 'var(--c-comment)', backgroundColor: 'var(--code)', zIndex: '1' },
    '.cm-uses': { padding: '6px 0 1px 6px', lineHeight: '1' },
    '.cm-uses button': { font: '11px/16px \'DM Mono\', monospace', padding: '0 7px', borderRadius: '8px', color: 'var(--c-comment)', backgroundColor: 'var(--active-line)', cursor: 'pointer' },
    '.cm-uses button:disabled': { cursor: 'default' },
    '.cm-uses button:not(:disabled):hover': { color: 'var(--code-ink)', backgroundColor: 'var(--selection)' },
  }),
]

export function createEditor(parent: HTMLElement, { label, doc, headers, lang, popups, t, onRun, onChange, onProblems }: EditorOptions): EditorView {
  const read = (state: EditorState) => analyze([...sdk, ...Object.entries(headers), ['cart.c', state.doc.toString()]])
  const analysis = StateField.define<Analysis>({
    create: read,
    update: (value, transaction) => transaction.docChanged ? read(transaction.state) : value,
  })

  return new EditorView({
    parent,
    doc,
    extensions: [
      // Above basicSetup, where Mod-Enter inserts a blank line
      Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => {
        onRun()
        return true
      } }])),
      basicSetup,
      language,
      theme,
      analysis,
      tooltips({ parent: popups }),
      language.data.of({ autocomplete: (context: CompletionContext) => complete(context, context.state.field(analysis)) }),
      hoverTooltip((view, position) => explain(view, position, view.state.field(analysis))),
      usageChips(analysis, t),
      stickyLine(analysis),
      watchProblems(headers, lang, state => findProblems(state.field(analysis)).map(problem => diagnosticOf(problem, t))),
      EditorView.contentAttributes.of({ 'aria-label': label }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged)
          onChange(update.state.doc.toString())
        if (update.transactions.some(({ effects }) => effects.some(effect => effect.is(setDiagnosticsEffect)))) {
          const problems = { errors: 0, warnings: 0 }
          forEachDiagnostic(update.state, ({ severity }) => {
            if (severity === 'error')
              problems.errors++
            else if (severity === 'warning')
              problems.warnings++
          })
          onProblems(problems)
        }
      }),
    ],
  })
}

/** Mark clang's `cart.c:LINE:COL: error|warning|note: text` lines in the code. */
export function showDiagnostics(view: EditorView, messages: string): void {
  const { doc } = view.state
  const found: Diagnostic[] = []
  for (const [, row, column, kind, message] of messages.matchAll(/^cart\.c:(\d+):(\d+): (?:fatal )?(error|warning|note): (.*)$/gm)) {
    if (Number(row) > doc.lines)
      continue
    const line = doc.line(Number(row))
    const from = line.from + columnOf(line.text, Number(column))
    found.push({
      from,
      to: view.state.wordAt(from)?.to ?? line.to,
      severity: kind === 'note' ? 'info' : kind as 'error' | 'warning',
      message: message!,
    })
  }
  view.dispatch(setDiagnostics(view.state, found))
}

/** clang counts bytes, and an accented letter has two. */
function columnOf(line: string, column: number): number {
  return Math.min(new TextDecoder().decode(new TextEncoder().encode(line).slice(0, column - 1)).length, line.length)
}

/** Takes the reader to the next error or warning after the caret, and from the last one back to the first. */
export function nextProblem(view: EditorView, severity: 'error' | 'warning'): void {
  const places: number[] = []
  forEachDiagnostic(view.state, (problem, from) => {
    if (problem.severity === severity)
      places.push(from)
  })
  const { head } = view.state.selection.main
  const anchor = places.find(place => place > head) ?? places[0]
  if (anchor !== undefined)
    view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) })
  view.focus()
}

/** The compiler's word once it is loaded, and before that what can be told without it. */
function watchProblems(headers: Headers, lang: string, instant: (state: EditorState) => Diagnostic[]): Extension {
  return ViewPlugin.fromClass(class {
    timer: ReturnType<typeof setTimeout> | undefined
    gone = false

    constructor(readonly view: EditorView) {}

    update({ docChanged }: ViewUpdate) {
      if (!docChanged)
        return
      clearTimeout(this.timer)
      this.timer = setTimeout(() => void this.look(), isReady() ? COMPILER_DELAY : INSTANT_DELAY)
    }

    async look() {
      const { view } = this
      const { doc } = view.state
      if (!isReady()) {
        view.dispatch(setDiagnostics(view.state, instant(view.state)))
        return
      }
      const messages = await check(doc.toString(), headers, lang).catch(() => undefined)
      if (messages !== undefined && !this.gone && view.state.doc.eq(doc))
        showDiagnostics(view, messages)
    }

    destroy() {
      this.gone = true
      clearTimeout(this.timer)
    }
  })
}

function diagnosticOf({ kind, from, to, name, expected, got }: Problem, { analysis }: Messages): Diagnostic {
  return {
    from,
    to,
    severity: kind.startsWith('unused') ? 'warning' : 'error',
    message: kind === 'args' ? analysis.args(name, expected!, got!) : analysis[kind](name),
  }
}

const COMPLETION_TYPES = { function: 'function', macro: 'constant', variable: 'variable', local: 'variable', type: 'type' }
const extras: Completion[] = [
  ...KEYWORDS.map(label => ({ label, type: 'keyword', boost: -1 })),
  ...['cart_init', 'cart_update', 'cart_draw'].map(label => snippetCompletion(`void\n${label}( void )\n{\n\t\${}\n}`, { label, type: 'function', detail: 'void' })),
]

function complete(context: CompletionContext, analysis: Analysis): CompletionResult | null {
  const word = context.matchBefore(/\w+/)
  if (!(word && /^\D/.test(word.text)) && !context.explicit)
    return null
  const from = word?.from ?? context.pos
  if (analysis.quiet.some(([start, end]) => from > start && from < end))
    return null
  const options = new Map<string, Completion>()
  for (const symbol of analysis.all) {
    if (symbol.from === from || options.has(symbol.name) || (symbol.kind === 'local' && !isInside(symbol.scope, from)))
      continue
    const callable = symbol.kind !== 'local' && symbol.args !== undefined
    options.set(symbol.name, {
      label: symbol.name,
      type: COMPLETION_TYPES[symbol.kind],
      info: () => describe(symbol),
      boost: symbol.kind === 'local' ? 2 : symbol.file === 'cart.c' ? 1 : 0,
      ...callable && {
        apply: (view: EditorView, _: Completion, start: number, end: number) => {
          const insert = symbol.args ? `${symbol.name}(  )` : `${symbol.name}()`
          view.dispatch({ changes: { from: start, to: end, insert }, selection: { anchor: start + insert.length - (symbol.args ? 2 : 0) }, userEvent: 'input.complete' })
        },
      },
    })
  }
  return { from, options: [...options.values(), ...extras.filter(({ label }) => !options.has(label))], validFor: /^\w*$/ }
}

function explain(view: EditorView, position: number, analysis: Analysis) {
  const word = view.state.wordAt(position)
  if (!word || analysis.quiet.some(([from, to]) => position >= from && position < to))
    return null
  const symbol = symbolAt(analysis, view.state.sliceDoc(word.from, word.to), position)
  return symbol ? { pos: word.from, end: word.to, above: true, create: () => ({ dom: describe(symbol) }) } : null
}

function describe({ signature, doc, file }: CSymbol): HTMLElement {
  const box = document.createElement('div')
  box.className = 'cm-explain'
  for (const [name, text] of [['samp', signature], ['div', doc], ['small', file === 'cart.c' ? '' : file]] as const) {
    if (text)
      box.appendChild(document.createElement(name)).textContent = text
  }
  return box
}

class UsageChip extends WidgetType {
  constructor(readonly name: string, readonly count: number, readonly field: StateField<Analysis>, readonly t: Messages) {
    super()
  }

  eq(other: UsageChip) {
    return other.name === this.name && other.count === this.count
  }

  toDOM(view: EditorView) {
    const row = document.createElement('div')
    row.className = 'cm-uses'
    const button = row.appendChild(document.createElement('button'))
    button.type = 'button'
    button.textContent = this.t.usage(this.count)
    button.title = this.t.usageHint
    button.setAttribute('aria-label', `${this.name}: ${this.t.usage(this.count)}`)
    button.disabled = !this.count
    button.onclick = () => {
      const uses = usesOf(view.state.field(this.field), this.name)
      const { from: caret } = view.state.selection.main
      const { from, to } = uses.find(use => use.from > caret) ?? uses[0]!
      view.dispatch({ selection: { anchor: from, head: to }, effects: EditorView.scrollIntoView(from, { y: 'center' }) })
      view.focus()
    }
    return row
  }

  ignoreEvent() {
    return true
  }
}

/** Over each function, how many times the cartridge uses it. */
function usageChips(analysis: StateField<Analysis>, t: Messages): Extension {
  const build = (state: EditorState): DecorationSet => {
    const found = state.field(analysis)
    return Decoration.set(found.symbols.flatMap(({ kind, scope, name, start, exported }) => {
      const count = usesOf(found, name).length
      // The console calls the exported ones, so "0" would mislead
      return kind === 'function' && scope && (count || !exported)
        ? [Decoration.widget({ widget: new UsageChip(name, count, analysis, t), block: true, side: -1 }).range(state.doc.lineAt(start).from)]
        : []
    }), true)
  }
  return StateField.define<DecorationSet>({
    create: build,
    update: (chips, transaction) => transaction.docChanged ? build(transaction.state) : chips,
    provide: field => EditorView.decorations.from(field),
  })
}

/** The declaration of the function being read stays at the top while its body scrolls by, as in the Actis playground. */
function stickyLine(analysis: StateField<Analysis>): Extension {
  const plugin = ViewPlugin.fromClass(class {
    readonly row = document.createElement('button')
    readonly number = this.row.appendChild(document.createElement('span'))
    readonly code = this.row.appendChild(document.createElement('span'))
    readonly place = () => this.view.requestMeasure({ key: this, read: () => this.find(), write: found => this.show(found) })
    start = 0
    name = 0

    constructor(readonly view: EditorView) {
      this.row.type = 'button'
      this.row.className = 'cm-sticky'
      this.row.hidden = true
      this.number.className = 'cm-sticky-number'
      this.code.className = 'cm-line'
      this.row.onclick = () => {
        view.dispatch({ selection: { anchor: this.name }, effects: EditorView.scrollIntoView(this.start, { y: 'start' }) })
        view.focus()
      }
      view.dom.append(this.row)
      view.scrollDOM.addEventListener('scroll', this.place, { passive: true })
      this.place()
    }

    update({ docChanged, geometryChanged }: ViewUpdate) {
      if (docChanged || geometryChanged)
        this.place()
    }

    find() {
      const { view } = this
      const { left, top } = view.scrollDOM.getBoundingClientRect()
      const bottom = (position: number) => view.documentTop + view.lineBlockAt(position).bottom
      const found = view.state.field(analysis).symbols.find(({ kind, scope, start }) =>
        kind === 'function' && scope && bottom(start) - view.defaultLineHeight < top && bottom(scope[1]) > top)
      const sample = [...view.dom.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].at(-1)
      const text = view.contentDOM.getBoundingClientRect().left + view.scrollDOM.scrollLeft - left
      return { found, text, pad: sample ? text - (sample.getBoundingClientRect().right - left) + Number.parseFloat(getComputedStyle(sample).paddingRight) : 0, shift: view.scrollDOM.scrollLeft }
    }

    show({ found, text, pad, shift }: ReturnType<typeof this.find>) {
      this.row.hidden = !found
      if (!found)
        return
      const { state } = this.view
      // GNU style leaves the return type on its own line, so there may be two
      const first = state.doc.lineAt(found.start)
      const last = state.doc.lineAt(found.from)
      this.start = first.from
      this.name = found.from
      this.row.title = found.signature
      this.number.textContent = Array.from({ length: last.number - first.number + 1 }, (_, i) => first.number + i).join('\n')
      Object.assign(this.number.style, { width: `${text}px`, paddingRight: `${pad}px` })
      this.code.style.marginLeft = `${-shift}px`
      this.code.replaceChildren()
      highlightCode(state.doc.toString(), syntaxTree(state), highlighter, (part, classes) => {
        this.code.appendChild(Object.assign(document.createElement('span'), { textContent: part, className: classes }))
      }, () => this.code.append('\n'), first.from, last.to)
    }

    destroy() {
      this.view.scrollDOM.removeEventListener('scroll', this.place)
      this.row.remove()
    }
  })
  return [plugin, EditorView.scrollMargins.of(view => ({ top: view.plugin(plugin)?.row.offsetHeight ?? 0 }))]
}
