// Copyright (c) 2026 SOHNE, Leandro Peres (@zschzen)
// JOGUIN is free software, under the GNU Affero General Public License, version 3 or later: see src/joguin/LICENSE
// SPDX-License-Identifier: AGPL-3.0-or-later

// What the editor knows about a cartridge without the compiler: its names, where they come from, how often they
// are used, and the mistakes that can be told for sure. It reads C loosely, so in doubt it says nothing.

export interface CSymbol {
  name: string
  kind: 'function' | 'macro' | 'variable' | 'type' | 'local'
  file: string
  from: number
  /** Where its declaration starts, return type included */
  start: number
  signature: string
  doc: string
  /** How many arguments a call takes; undefined when it is not known or not callable */
  args?: number
  variadic?: boolean
  isStatic?: boolean
  exported?: boolean
  /** A function with a body: the range of that body. A local: the block it lives in. */
  scope?: [number, number]
}

export interface Problem {
  kind: 'unclosed' | 'unexpected' | 'args' | 'undeclared' | 'unusedFunction' | 'unusedVariable'
  from: number
  to: number
  name: string
  expected?: number
  got?: number
}

interface Token {
  text: string
  from: number
  to: number
  isName: boolean
  /** Part of a #line */
  directive: boolean
}

type Span = [from: number, to: number]

interface Parsed {
  tokens: Token[]
  /** Comments and strings, where nothing is completed or explained */
  quiet: Span[]
  symbols: CSymbol[]
  /** Names that declare something, so they do not count as uses */
  declared: Set<number>
}

export interface Analysis extends Parsed {
  /** The cartridge's own symbols first, then its headers', then the console's */
  all: CSymbol[]
}

export const KEYWORDS = 'break case char const continue default do double else enum extern float for goto if inline int long return short signed sizeof static struct switch typedef union unsigned void volatile while'.split(' ')
const TYPES = 'void char short int long float double signed unsigned const static inline extern volatile register struct enum union'.split(' ')
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}' }
const CLOSERS = Object.values(PAIRS)
const SCANNER = /\/\/(?:\\\r?\n|[^\n])*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|[a-z_]\w*|\.?\d[\w.]*|\.{3}|\\\r?\n|\n|\S/gi

/** Reads the files in order, so each one knows the types of those before it. The last one is the cartridge. */
export function analyze(files: [name: string, text: string][]): Analysis {
  const types = new Set(TYPES)
  const parsed = files.map(([name, text]) => parse(name, text, types))
  return { ...parsed.at(-1)!, all: parsed.reverse().flatMap(({ symbols }) => symbols) }
}

function scan(text: string) {
  const tokens: Token[] = []
  const quiet: Span[] = []
  const comments: Span[] = []
  let lineStart = true
  let directive = false
  for (const { 0: found, index: from } of text.matchAll(SCANNER)) {
    const to = from + found.length
    if (found === '\n') {
      lineStart = true
      directive = false
      continue
    }
    if (found.startsWith('\\'))
      continue
    if (found.startsWith('//') || found.startsWith('/*')) {
      comments.push([from, to])
      quiet.push([from, to])
      continue
    }
    if (found === '#' && lineStart)
      directive = true
    lineStart = false
    if (/^["']/.test(found))
      quiet.push([from, to])
    tokens.push({ text: found, from, to, directive, isName: /^[a-z_]/i.test(found) })
  }
  return { tokens, quiet, comments }
}

/** The index of the bracket that closes the one at `open`, or the last index when none does. */
function closing(tokens: Token[], open: number): number {
  let depth = 0
  for (let i = open; i < tokens.length; i++) {
    if (PAIRS[tokens[i]!.text])
      depth++
    else if (CLOSERS.includes(tokens[i]!.text) && --depth === 0)
      return i
  }
  return tokens.length - 1
}

/** The pieces between the commas of a bracket pair. */
function pieces(tokens: Token[], open: number, close: number): Token[][] {
  const found: Token[][] = [[]]
  for (let i = open + 1; i < close; i++) {
    if (tokens[i]!.text === ',') {
      found.push([])
      continue
    }
    const end = PAIRS[tokens[i]!.text] ? Math.min(closing(tokens, i), close - 1) : i
    found.at(-1)!.push(...tokens.slice(i, end + 1))
    i = end
  }
  return found.length === 1 && !found[0]!.length ? [] : found
}

function parse(file: string, text: string, types: Set<string>): Parsed {
  const { tokens, quiet, comments } = scan(text)
  const symbols: CSymbol[] = []
  const declared = new Set<number>()
  const add = (kind: CSymbol['kind'], token: Token, start: number, end: number, signature: string, more: Partial<CSymbol> = {}) => {
    declared.add(token.from)
    symbols.push({ name: token.text, kind, file, from: token.from, start, signature: signature.replace(/\s+/g, ' ').trim(), doc: docOf(text, comments, start, end), ...more })
  }

  /** `int a, * b = 0, c[4];` from its first token; returns the index of what ends it. */
  const declaration = (code: Token[], first: number, kind: 'variable' | 'local', scope?: Span): number => {
    let i = first
    while (i < code.length && (types.has(code[i]!.text) || (i > first && /^(?:struct|enum|union)$/.test(code[i - 1]!.text)))) i++
    const type = text.slice(code[first]!.from, code[i - 1]?.to)
    const isStatic = code.slice(first, i).some(token => token.text === 'static')
    let expectsName = i > first
    for (; i < code.length; i++) {
      const token = code[i]!
      if (token.text === ';' || token.text === ')')
        break
      if (token.text === ',') {
        expectsName = true
      }
      else if (PAIRS[token.text]) {
        i = closing(code, i)
      }
      else if (expectsName && token.isName) {
        expectsName = false
        if (/^[,;=[)]$/.test(code[i + 1]?.text ?? ''))
          add(kind, token, code[first]!.from, token.to, `${type} ${token.text}`, { isStatic, scope })
      }
      else if (token.text === '=') {
        expectsName = false
      }
    }
    return i
  }

  const locals = (code: Token[]) => {
    const blocks: Span[] = []
    for (let i = 0; i < code.length; i++) {
      if (code[i]!.text === '{')
        blocks.push([code[i]!.from, code[closing(code, i)]!.to])
      else if (code[i]!.text === '}')
        blocks.pop()
      else if (types.has(code[i]!.text) && /^[;{}(]$/.test(code[i - 1]?.text ?? ''))
        i = declaration(code, i, 'local', blocks.at(-1)) - 1
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    const [hash, define, name, paren] = tokens.slice(i, i + 4)
    if (hash!.text !== '#' || !hash!.directive || define?.text !== 'define' || !name)
      continue
    let end = i + 2
    while (tokens[end + 1]?.directive && tokens[end + 1]!.text !== '#') end++
    const line = text.slice(hash!.from, tokens[end]!.to)
    const callable = paren?.text === '(' && paren.from === name.to
    const params = callable ? pieces(tokens, i + 3, closing(tokens, i + 3)) : []
    add('macro', name, hash!.from, tokens[end]!.to, line.length > 120 ? `${line.slice(0, 117)}...` : line, {
      args: callable ? params.length : undefined,
      variadic: params.at(-1)?.at(-1)?.text === '...',
    })
  }

  const code = tokens.filter(token => !token.directive)
  for (let i = 0; i < code.length; i++) {
    const start = i
    let exported = false
    while (/^JG_(?:EXPORT|IMPORT)$/.test(code[i]?.text ?? '') && code[i + 1]?.text === '(') {
      exported ||= code[i]!.text === 'JG_EXPORT'
      declared.add(code[i + 2]?.from ?? -1)
      i = closing(code, i + 1) + 1
    }
    const head = i
    let params = -1
    let body = -1
    for (; i < code.length && code[i]!.text !== ';'; i++) {
      if (code[i]!.text === '{' && params >= 0 && code[i - 1]!.text === ')') {
        body = i
        i = closing(code, i)
        break
      }
      if (code[i]!.text === '(' && params < 0 && i > head + 1 && code[i - 1]!.isName)
        params = i
      if (PAIRS[code[i]!.text])
        i = closing(code, i)
    }
    const end = code[Math.min(i, code.length - 1)]!
    if (head >= code.length)
      break
    if (code[head]!.text === 'typedef') {
      const alias = code.slice(head, i).filter(token => token.isName).at(-1)!
      types.add(alias.text)
      add('type', alias, code[head]!.from, end.to, text.slice(code[head]!.from, end.from))
    }
    else if (params > 0 && !code.slice(head, params).some(token => token.text === '=')) {
      const token = code[params - 1]!
      const close = closing(code, params)
      const list = pieces(code, params, close)
      const none = list.length === 1 && list[0]!.length === 1 && list[0]![0]!.text === 'void'
      const scope: Span | undefined = body > 0 ? [code[body]!.from, end.to] : undefined
      add('function', token, code[start]!.from, body > 0 ? code[close]!.to : end.to, text.slice(code[head]!.from, code[close]!.to), {
        args: none ? 0 : list.length || undefined, // `f()` promises nothing about its arguments
        variadic: list.at(-1)?.at(-1)?.text === '...',
        isStatic: code.slice(head, params).some(({ text }) => text === 'static'),
        exported: exported || token.text.startsWith('cart_'),
        scope,
      })
      if (scope) {
        for (const param of none ? [] : list) {
          const name = param.filter(({ isName, text }) => isName && !types.has(text)).at(-1)
          if (name)
            add('local', name, name.from, name.to, text.slice(param[0]!.from, param.at(-1)!.to), { scope, args: -1 })
        }
        locals(code.slice(body, i + 1))
      }
    }
    else if (types.has(code[head]!.text)) {
      declaration(code, head, 'variable')
    }
  }
  return { tokens, quiet, symbols, declared }
}

/** The comment at the end of the line, or the ones right above it. */
function docOf(text: string, comments: Span[], start: number, end: number): string {
  const clean = ([from, to]: Span) => text.slice(from, to).replace(/^\s*(?:\/\*+|\*+\/|\/{2,}|\*)/gm, '').replace(/\*+\/$/, '').replace(/\s+/g, ' ').trim()
  const beside = comments.find(([from]) => from >= end && /^[ \t;,)]*$/.test(text.slice(end, from)))
  if (beside)
    return clean(beside)
  const lines: string[] = []
  let top = start
  for (const span of comments.filter(([, to]) => to <= start).reverse()) {
    const alone = !text.slice(text.lastIndexOf('\n', span[0] - 1) + 1, span[0]).trim()
    if (!alone || !/^[ \t]*\r?\n[ \t]*$/.test(text.slice(span[1], top)) || /^\/\/[=*-]{4}/.test(text.slice(...span)))
      break
    lines.unshift(clean(span))
    top = span[0]
  }
  return lines.join(' ')
}

/** Uses of a name in the cartridge, its declarations left out. */
export function usesOf({ tokens, declared }: Parsed, name: string): Token[] {
  return tokens.filter(token => token.text === name && !declared.has(token.from))
}

/** The symbol a name stands for at a position: the innermost local, else the nearest file's. */
export function symbolAt({ all, symbols }: Analysis, name: string, position: number): CSymbol | undefined {
  const local = symbols.filter(symbol => symbol.kind === 'local' && symbol.name === name && isInside(symbol.scope, position)).at(-1)
  return local ?? all.find(symbol => symbol.kind !== 'local' && symbol.name === name)
}

export function isInside(span: Span | undefined, position: number): boolean {
  return !!span && position >= span[0] && position <= span[1]
}

export function findProblems(analysis: Analysis): Problem[] {
  const { tokens, symbols } = analysis
  // Branches of the preprocessor may hold the same code twice, and only the compiler knows which one counts
  if (tokens.some((token, i) => token.text === '#' && token.directive && /^(?:if|ifdef|ifndef)$/.test(tokens[i + 1]?.text ?? '')))
    return []
  const code = tokens.filter(token => !token.directive)
  const problems: Problem[] = []
  const report = (kind: Problem['kind'], { text, from, to }: Token, more: Partial<Problem> = {}) => problems.push({ kind, from, to, name: text, ...more })

  const open: Token[] = []
  for (const token of code) {
    if (PAIRS[token.text])
      open.push(token)
    else if (CLOSERS.includes(token.text) && PAIRS[open.at(-1)?.text ?? ''] === token.text)
      open.pop()
    else if (CLOSERS.includes(token.text))
      return [{ kind: 'unexpected', from: token.from, to: token.to, name: token.text }]
  }
  if (open.length) { // Everything after it reads wrong, so it goes alone
    report('unclosed', open.at(-1)!)
    return problems
  }

  const bodies = symbols.filter(({ kind, scope }) => kind === 'function' && scope)
  code.forEach((token, i) => {
    if (!token.isName || code[i + 1]?.text !== '(' || KEYWORDS.includes(token.text) || token.text.startsWith('__') || /^[.>]$/.test(code[i - 1]?.text ?? '') || !bodies.some(({ scope }) => isInside(scope, token.from)))
      return
    const symbol = symbolAt(analysis, token.text, token.from)
    if (!symbol) {
      report('undeclared', token)
    }
    else if ((symbol.kind === 'function' || symbol.kind === 'macro') && symbol.args !== undefined && !symbol.variadic) {
      const got = pieces(code, i + 1, closing(code, i + 1)).length
      if (got !== symbol.args)
        report('args', token, { expected: symbol.args, got })
    }
  })
  for (const symbol of symbols) {
    const token = { text: symbol.name, from: symbol.from, to: symbol.from + symbol.name.length } as Token
    const uses = usesOf(analysis, symbol.name)
    if (symbol.kind === 'function' && symbol.isStatic && !symbol.exported && symbol.scope && !uses.length)
      report('unusedFunction', token)
    else if (symbol.kind === 'variable' && symbol.isStatic && !uses.length)
      report('unusedVariable', token)
    else if (symbol.kind === 'local' && symbol.args === undefined && !uses.some(({ from }) => isInside(symbol.scope, from)))
      report('unusedVariable', token)
  }
  return problems.sort((a, b) => a.from - b.from)
}
