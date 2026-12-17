<script setup lang="ts">
// A JOGUIN cartridge running in a post, in the manner of a CodePen embed: the screen, and
// its C code in a pane the reader can show, change and run.
//   <JoguinEmbed cart="boids/neighbours" title="Quem está perto de mim?" />
// To make one: write src/joguin/carts/<post>/<name>.c (its own headers go beside it), then `pnpm build:carts <post>/<name>`.
// One file holds every language, in #ifdef LANG_EN blocks: see src/joguin/preprocess.ts.
// Nothing loads before the reader presses play, which runs the .wasm; only "Compilar" needs the compiler.
// The text follows the `lang` of the post.
import type { EditorView } from '@codemirror/view'
import type { Headers } from '~/joguin/compile'
import type { JoguinConsole } from '~/joguin/console'
import type { Problems } from '~/joguin/editor'
import { findCart, listRoutines } from '~/joguin/cart'
import { cancelDownload, checkDownloaded, compile, downloaded, holdCompiler } from '~/joguin/compiler'
import { messages as words } from '~/joguin/messages'
import { useLang } from '~/logics/i18n'

const { cart: name, title, description, inputs = [], actions = {}, legend = {}, view = 'result' } = defineProps<{
  /** <post>/<name>, under src/joguin/carts */
  cart: string
  title: string
  /** What the scene shows and how it answers, for who cannot see it */
  description?: string
  /**
   * How the reader acts on the scene, drawn as signs under the title: { by: ['left', 'KeyZ'], icon: 'i-ph-swap', label: 'Trocar busca' }.
   * `by` takes the pointer ('move', 'left', 'middle', 'right') and keys, by their KeyboardEvent.code; `icon` is the effect and
   * `label` its name, for the tooltip and screen readers.
   */
  inputs?: { by: string[], icon: string, label: string }[]
  /**
   * Buttons under the scene, what each does and its label. A button calls a routine the cartridge exports,
   * JG_EXPORT( swap_search ): { swap_search: 'Trocar busca' }. It can also press the pad, 'pad:a', or a key, 'key:KeyR'.
   */
  actions?: Record<string, string>
  /** Colour on the screen and what it means */
  legend?: Record<string, string>
  /** What is open at first */
  view?: 'result' | 'code' | 'both'
}>()

const RELEASE_DELAY = 10_000 // Milliseconds far from the screen, so scrolling back and forth does not restart it

const lang = useLang()
const cart = findCart(name, lang)
const t = words[lang]
const id = useId()
const root = useTemplateRef('root')
const screen = useTemplateRef('screen')
const canvas = useTemplateRef('canvas')
const playButton = useTemplateRef('playButton')
const host = useTemplateRef('host')
const popups = useTemplateRef('popups')
const runButton = useTemplateRef('runButton')

const showCode = ref(view !== 'result')
const showScreen = ref(view !== 'code')
const started = ref(false)
const playing = ref(false)
const canvasKey = ref(0)
const edited = ref(false)
const phase = ref<'idle' | 'busy' | 'done' | 'warning' | 'error'>('idle')
const status = ref('') // For screen readers only; everyone else sees it in the "Compilar" button
const progress = ref(1)
const confirming = ref(false) // The button asks for the second click, the one that downloads
const failure = ref('')
const stale = ref(false) // The code on the editor is not the one of the cartridge
const exporting = ref<'idle' | 'busy' | 'done' | 'error'>('idle')
const exportNote = ref('')
const messages = ref('')
const problems = ref<Problems>({ errors: 0, warnings: 0 })

// The middle and right buttons and the keyboard have no finger to stand for them
const SIGNS: Record<string, { mouse: string, touch?: string }> = {
  move: { mouse: 'i-ph-mouse', touch: 'i-ph-hand-swipe-right' },
  left: { mouse: 'i-ph-mouse-left-click-fill', touch: 'i-ph-hand-tap' },
  middle: { mouse: 'i-ph-mouse-middle-click-fill' },
  right: { mouse: 'i-ph-mouse-right-click-fill' },
}

/** KeyZ is the Z of the keycap */
function nameOf(input: string): string {
  return t.signs[input as keyof typeof t.signs] ?? input.replace(/^(?:Key|Digit)/, '')
}

const phaseIcon = {
  idle: 'i-ph-hammer-fill',
  busy: 'i-ph-circle-notch animate-spin motion-reduce:animate-none',
  done: 'i-ph-check-circle-fill',
  warning: 'i-ph-warning-fill',
  error: 'i-ph-x-circle-fill',
}

const joguin = shallowRef<JoguinConsole>()
const routines = shallowRef<string[]>([])
const editor = shallowRef<EditorView>()
const editorApi = shallowRef<typeof import('~/joguin/editor')>()
// Once started: within a screen of the reader it loads, on screen it runs, far away it gives everything back
const near = useElementVisibility(root, { rootMargin: '100% 0px' })
const visible = useElementVisibility(screen)
const tab = useDocumentVisibility()
const loading = computed(() => playing.value && !joguin.value)
const playFace = computed(() => {
  if (loading.value)
    return { label: t.loading, icon: phaseIcon.busy }
  if (playing.value)
    return { label: t.pause, icon: 'i-ph-pause-fill' }
  if (started.value)
    return { label: t.resume, icon: 'i-ph-play-fill' }
  return failure.value ? { label: t.retry, icon: 'i-ph-arrow-clockwise-bold' } : { label: t.start, icon: 'i-ph-play-fill' }
})
const downloading = computed(() => phase.value === 'busy' && !downloaded.value)
const label = computed(() => {
  if (downloading.value)
    return `${Math.floor(progress.value * 100)}%`
  if (!editor.value || downloaded.value || phase.value === 'busy')
    return t.run
  if (confirming.value)
    return t.confirmDownload
  return t.download
})
const runIcon = computed(() => {
  if (!editor.value || downloaded.value || phase.value === 'busy')
    return phaseIcon[phase.value]
  return confirming.value ? 'i-ph-check-bold' : 'i-ph-download-simple-bold'
})
const { start: disarmLater, stop: keepArmed } = useTimeoutFn(disarm, 6_000, { immediate: false })

function disarm() {
  if (!confirming.value)
    return
  keepArmed()
  confirming.value = false
  status.value = ''
}

/** The X beside the compile button: takes back the question or stops the download. It goes away, so focus moves on. */
function cancel() {
  runButton.value?.focus({ preventScroll: true })
  if (downloading.value)
    cancelDownload()
  else
    disarm()
}

let original = ''
let headers: Headers = {}
let compiled = '' // The code `program` came from
let program: Uint8Array<ArrayBuffer> | undefined // Last cartridge run, so the reader's version survives a release
let gone = false
let booting: Promise<void> | undefined

function boot(): Promise<void> {
  return booting ??= (async () => {
    try {
      const [{ JoguinConsole }, bytes] = await Promise.all([import('~/joguin/console'), program ?? download()])
      await nextTick() // The canvas may have just been replaced
      if (gone)
        return
      const created = await JoguinConsole.create(canvas.value!, stop)
      if (gone) {
        created.dispose()
        return
      }
      joguin.value = created
      program ??= bytes
      await load(created, program)
    }
    catch (error) {
      stop()
      failure.value = `${t.noStart}: ${reason(error)}.`
    }
  })()
}

async function load(target: JoguinConsole, bytes: Uint8Array<ArrayBuffer>) {
  target.run(cart.file, bytes)
  routines.value = await listRoutines(bytes)
}

/** Give back the memory and the WebGL context. A canvas never gets a second context, so it goes too. */
function reset() {
  joguin.value?.dispose()
  joguin.value = undefined
  booting = undefined
  canvasKey.value++
}

/** Back to the play button, from where the reader can start again. */
function stop() {
  reset()
  started.value = false
  playing.value = false
}

async function release() {
  await booting
  if (!gone && !near.value && joguin.value)
    reset()
}

async function download(): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(cart.wasm)
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`)
  return new Uint8Array(await response.arrayBuffer())
}

const { start: settle } = useTimeoutFn(() => {
  if (phase.value === 'done')
    phase.value = 'idle'
}, 1600, { immediate: false })

function report(next: typeof phase.value, text: string) {
  phase.value = next
  status.value = text
  if (next === 'done')
    settle()
}

/** A problem the code cannot show by itself, so it needs words. */
function fail(what: string, error: unknown) {
  messages.value = `${what}: ${reason(error)}`
  report('error', messages.value)
}

function reason(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return t.errors[text] ?? text
}

const { start: settleExport } = useTimeoutFn(() => exporting.value = 'idle', 1600, { immediate: false })

/** The cartridge as a page of its own, the reader's version if they compiled one. Needs no compiler. */
async function exportPage() {
  if (exporting.value === 'busy')
    return
  exporting.value = 'busy'
  exportNote.value = ''
  try {
    const [{ exportCart }, bytes] = await Promise.all([import('~/joguin/export'), program ?? download()])
    await exportCart({
      program: bytes,
      routines: await listRoutines(bytes),
      embed: root.value!,
      file: cart.file,
      title,
      lang,
      pause: t.pause,
      resume: t.resume,
      noStart: t.noStart,
      errors: t.errors,
    })
    exporting.value = 'done'
    exportNote.value = t.exported
    settleExport()
  }
  catch (error) {
    exporting.value = 'error'
    exportNote.value = `${t.noExport}: ${reason(error)}`
  }
}

async function play() {
  failure.value = ''
  started.value = true
  playing.value = true
  await boot()
}

/** A click on the still picture: whoever goes for the scene wants to use it, so it takes the focus. */
async function open() {
  if (started.value)
    return
  await play()
  if (joguin.value)
    canvas.value?.focus({ preventScroll: true })
}

function toggle() {
  if (loading.value)
    return
  if (started.value)
    playing.value = !playing.value
  else
    void play()
}

/** The stop button: everything as it was before the first play, so the reader's version of the code goes too. */
async function quit() {
  // eslint-disable-next-line no-alert
  if (edited.value && !window.confirm(t.discard))
    return
  compiled = original
  editor.value?.dispatch({ changes: { from: 0, to: editor.value.state.doc.length, insert: original } })
  if (editor.value)
    editorApi.value?.showDiagnostics(editor.value, '')
  program = undefined
  messages.value = ''
  report('idle', '')
  stop()
  await nextTick()
  playButton.value?.focus({ preventScroll: true }) // The stop button is gone now and would lose it
}

/** Run `program` now, or leave it for the moment the reader comes back. */
async function runProgram() {
  if (joguin.value && program)
    await load(joguin.value, program)
  if (near.value)
    return play()
  started.value = true
  playing.value = true
}

// Frames and sound only while the reader can see the screen; a hidden pane does not count as visible
watchEffect(() => {
  if (playing.value && visible.value && tab.value === 'visible')
    joguin.value?.play()
  else
    joguin.value?.pause()
})

async function openCode() {
  if (editor.value || !host.value || !popups.value)
    return
  try {
    const [api, text, beside] = await Promise.all([import('~/joguin/editor'), cart.source(), cart.headers(), checkDownloaded()])
    if (gone || editor.value || !host.value || !popups.value)
      return
    original = text
    compiled = text
    headers = beside
    editorApi.value = api
    problems.value = { errors: 0, warnings: 0 }
    editor.value = api.createEditor(host.value, {
      label: t.editor,
      doc: text,
      headers: beside,
      lang,
      popups: popups.value,
      t,
      onRun: () => void run(),
      onChange: (current) => {
        edited.value = current !== original
        stale.value = current !== compiled
        if (phase.value === 'error' || phase.value === 'warning') {
          phase.value = 'idle'
          status.value = ''
          messages.value = ''
        }
      },
      onProblems: (next) => {
        if (next.errors !== problems.value.errors || next.warnings !== problems.value.warnings)
          problems.value = next
      },
    })
  }
  catch (error) {
    fail(t.noEditor, error)
  }
}

function toggleCode() {
  showCode.value = !showCode.value
  if (showCode.value)
    void openCode()
  else
    showScreen.value = true // One pane always stays open
}

function toggleScreen() {
  showScreen.value = !showScreen.value
  if (!showScreen.value && !showCode.value)
    toggleCode()
}

/** The compile button: without the compiler, the first click asks and the second downloads. 100 MB never start without the reader's word. */
async function run(clicks = 0) {
  if (phase.value === 'busy')
    return
  if (downloaded.value)
    return build()
  if (!confirming.value) {
    messages.value = ''
    report('idle', t.confirmDownload)
    confirming.value = true
    disarmLater()
    runButton.value?.focus({ preventScroll: true })
    return
  }
  if (clicks > 1)
    return
  return build()
}

async function build() {
  const code = editor.value
  if (!code || phase.value === 'busy')
    return
  confirming.value = false
  keepArmed()
  if (!downloaded.value)
    progress.value = 0
  const local = downloaded.value
  report('busy', t.compiling)
  const text = code.state.doc.toString()
  try {
    const result = await compile(text, headers, lang, (loaded) => {
      if (local)
        return
      progress.value = loaded
      status.value = loaded < 1 ? t.downloading : t.compiling
    })
    if (gone)
      return
    messages.value = result.messages
    editorApi.value?.showDiagnostics(code, result.messages)
    if (!result.wasm) {
      report('error', t.broken)
      return
    }
    showScreen.value = true
    program = result.wasm
    compiled = text
    stale.value = code.state.doc.toString() !== compiled
    await runProgram()
    if (failure.value)
      report('idle', '') // The screen already says what went wrong
    else if (result.messages.trim())
      report('warning', t.compiledWithWarnings)
    else
      report('done', t.running)
  }
  catch (error) {
    if (error instanceof Error && error.message === 'cancelled')
      report('idle', '')
    else
      fail(t.noRun, error)
  }
  finally {
    progress.value = 1
  }
}

async function restore() {
  const code = editor.value
  if (!code)
    return
  compiled = original
  code.dispatch({ changes: { from: 0, to: code.state.doc.length, insert: original } })
  editorApi.value?.showDiagnostics(code, '')
  messages.value = ''
  program = undefined // If the download fails, the next start or export asks for it again
  try {
    program = await download()
    if (started.value)
      await runProgram()
    report('done', t.restored)
  }
  catch (error) {
    fail(t.noRun, error)
  }
}

/** Move the editor's caret to the next error or warning and focus it. */
function goToProblem(severity: 'error' | 'warning') {
  const code = editor.value
  if (code)
    editorApi.value?.nextProblem(code, severity)
}

const { start: releaseLater, stop: keep } = useTimeoutFn(release, RELEASE_DELAY, { immediate: false })

watch(near, (isNear) => {
  if (!isNear) {
    releaseLater()
    return
  }
  keep()
  if (started.value)
    void boot()
  if (showCode.value)
    void openCode()
})

let dropCompiler: (() => void) | undefined
onMounted(() => dropCompiler = holdCompiler())
onBeforeUnmount(() => {
  gone = true
  joguin.value?.dispose()
  editor.value?.destroy()
  dropCompiler?.()
})
</script>

<template>
  <!-- No p, ul, pre or strong in here: the article's .prose rules would restyle them -->
  <!-- The embed answers to its own width, from a 260px card to the 720px column -->
  <section ref="root" class="joguin-embed relative mb-3 mt-8 grid grid-cols-1 gap-1.5 rounded-[16px] bg-secondary p-1.5 text-sm text-secondary-foreground @container" :aria-label="`${t.example}: ${title}`">
    <!-- The title and its signs are as tall as the switch, and the edges are those of the bars below -->
    <header class="flex items-center justify-between gap-3 py-2 pl-3.5 pr-2">
      <div class="min-w-0 flex flex-1 flex-col gap-1">
        <span class="text-base font-medium leading-[1.3] text-balance">{{ title }}</span>
        <div v-if="inputs.length" class="joguin-inputs flex flex-wrap gap-x-4 gap-y-1 -ml-[3px]" role="list" :aria-label="t.inputs">
          <span v-for="{ by, icon, label: effect } in inputs" :key="effect" class="sign" role="listitem" :title="`${by.map(nameOf).join(', ')}: ${effect}`">
            <span class="sr-only">{{ by.map(nameOf).join(', ') }}: {{ effect }}</span>
            <template v-for="input in by" :key="input">
              <template v-if="SIGNS[input]">
                <span class="icon-md media-coarse:hidden" :class="SIGNS[input].mouse" aria-hidden="true" />
                <span v-if="SIGNS[input].touch" class="hidden icon-md media-coarse:inline-block" :class="SIGNS[input].touch" aria-hidden="true" />
              </template>
              <span v-else class="h-4.5 min-w-4.5 inline-flex items-center justify-center border border-current rounded-[5px] px-1 text-[11px] font-mono leading-none media-coarse:hidden" aria-hidden="true">{{ nameOf(input) }}</span>
            </template>
            <!-- A finger gets no tooltip, so there the effect goes in words -->
            <span class="icon-md text-secondary-foreground media-coarse:hidden" :class="icon" aria-hidden="true" />
            <span class="hidden text-[13px] leading-[18px] media-coarse:inline" aria-hidden="true">{{ effect }}</span>
          </span>
        </div>
      </div>
      <div class="shrink-0 flex-nowrap bg-secondary-hover control-group" role="group" :aria-label="t.panes" data-export="drop">
        <button
          v-for="pane in [
            { label: t.result, hint: t.toggleResult, icon: 'i-ph-monitor-play', on: showScreen, toggle: toggleScreen },
            { label: t.code, hint: t.toggleCode, icon: 'i-ph-code', on: showCode, toggle: toggleCode },
          ]"
          :key="pane.icon" type="button" :aria-pressed="pane.on" :title="pane.hint"
          class="min-w-9 px-0 media-coarse:min-w-11 btn-control @[480px]:pl-[11px] @[480px]:pr-3.5"
          :class="pane.on ? 'bg-background text-foreground' : 'text-secondary-muted-foreground hover:text-secondary-foreground'"
          @click="pane.toggle"
        >
          <span class="icon-md" :class="pane.icon" aria-hidden="true" /><span class="sr-only @[480px]:not-sr-only">{{ pane.label }}</span>
        </button>
      </div>
    </header>

    <div v-show="showScreen" class="overflow-hidden rounded-md bg-background text-foreground">
      <!-- The scene has the colours of the cartridge in both themes; landscape keeps it no taller than what the site header leaves visible -->
      <div class="bg-scene">
        <div ref="screen" class="joguin-screen theme-dark relative mx-auto w-[min(100%,calc((100svh-112px)*480/272))] text-foreground" :data-fresh="phase === 'done' ? 'ok' : phase === 'warning' ? 'warn' : phase === 'error' ? 'error' : undefined">
          <!-- A finger moving sideways plays, moving up and down still scrolls the page -->
          <canvas
            :id="`joguin-${id}`" :key="`canvas-${canvasKey}`" ref="canvas" width="480" height="272" :tabindex="joguin ? 0 : -1" role="application"
            class="aspect-[480/272] block h-auto w-full cursor-crosshair select-none touch-pan-y focus-visible:outline-offset-[-2px]!"
            :aria-label="[title, description].filter(Boolean).join('. ')"
          />
          <!-- A large target for the pointer; the keyboard and screen readers have the same in the play button below -->
          <div v-if="!joguin" data-export="drop" class="absolute inset-0 bg-background" :class="started ? 'cursor-progress' : 'cursor-pointer'" :title="started ? undefined : t.preview" aria-hidden="true" @click="open">
            <AppImage v-if="cart.still" :src="cart.still" :animated="cart.loop" alt="" loading="lazy" width="480" height="272" class="absolute inset-0 m-0! h-full w-full op60 [image-rendering:pixelated]" />
            <!-- The loop is a recording and looks like the scene: the dimmed picture and this mark go away when the real one runs -->
            <span v-if="cart.loop" class="badge-overlay bottom-auto! left-2.5! top-2.5! motion-reduce:hidden"><span class="i-ph-gif-bold h-5! w-5!" /></span>
          </div>
          <div v-if="failure" data-export="drop" class="pointer-events-none absolute inset-x-0 bottom-3 mx-auto max-w-9/10 w-max rounded-md bg-background px-3 py-2 text-center" role="alert">
            {{ failure }}
          </div>
        </div>
      </div>
      <!-- Explains the colours of the scene, so it continues the screen: same ground, no gap -->
      <!-- Narrow: an even number makes two full columns; an odd one would leave a hole there, so it flows -->
      <div
        v-if="Object.keys(legend).length" class="joguin-legend theme-dark gap-x-3 gap-y-1.5 border-t border-[#ffffff1f] bg-scene px-3.5 py-2.5 text-[13px] text-foreground leading-[18px] @[461px]:flex @[461px]:flex-wrap @[461px]:gap-x-5"
        :class="Object.keys(legend).length % 2 ? 'flex flex-wrap' : 'grid grid-cols-2'" role="list" :aria-label="t.legend"
      >
        <span v-for="(meaning, color) in legend" :key="color" class="inline-flex min-w-0 items-center gap-2" role="listitem">
          <span class="h-[9px] w-[9px] shrink-0 rounded-full [forced-color-adjust:none]" :style="{ background: color }" aria-hidden="true" />{{ meaning }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2 p-2">
        <div class="joguin-controls control-group" role="group" :aria-label="t.controls">
          <button ref="playButton" data-play type="button" class="btn-control-primary btn-control-icon" :aria-disabled="loading" :aria-label="playFace.label" :title="playFace.label" @click="toggle">
            <span class="icon-md" :class="playFace.icon" aria-hidden="true" />
          </button>
          <button v-if="joguin" data-export="drop" type="button" class="btn-control-ghost btn-control-icon" :disabled="phase === 'busy'" :aria-label="t.stop" :title="t.stop" @click="quit">
            <span class="i-ph-stop-fill icon-md" aria-hidden="true" />
          </button>
        </div>
        <!-- The actions take what play and the file button leave; under 300px they get a row of their own -->
        <div v-if="Object.keys(actions).length" class="joguin-actions order-1 w-full control-group @[300px]:order-none @[300px]:w-auto @[300px]:flex-1 @[461px]:flex-none" role="group" :aria-label="t.actions">
          <button
            v-for="(label, action) in actions" :key="action" :data-action="action" type="button" class="flex-1 btn-control-ghost @[461px]:flex-none"
            :disabled="!joguin || !playing || !(action.includes(':') || routines.includes(action))" :title="playing ? undefined : t.needsPlay" @click="joguin?.act(action)"
          >
            {{ label }}
          </button>
        </div>
        <!-- About the file and not the scene: away from the controls, in the corner -->
        <button
          data-export="drop" type="button" class="joguin-export ml-auto min-w-9 px-0 media-coarse:min-w-11 btn-control-ghost @[461px]:px-3.5" :disabled="stale" :aria-disabled="exporting === 'busy'"
          :aria-label="stale ? t.exportStale : t.exportHint" :title="stale ? t.exportStale : exportNote || t.exportHint" @click="exportPage"
        >
          <span class="icon-md" :class="exporting === 'idle' ? 'i-ph-download-simple-bold' : phaseIcon[exporting]" aria-hidden="true" /><span class="sr-only @[461px]:not-sr-only">HTML</span>
        </button>
        <span data-export="drop" class="sr-only" role="status">{{ exportNote }}</span>
      </div>
    </div>

    <div v-show="showCode" data-export="drop" class="joguin-code overflow-hidden rounded-md bg-$bar text-foreground">
      <!-- Under 300px the controls get their own line above the tab, so nothing is squeezed -->
      <div class="relative flex flex-wrap items-center gap-0.5 border-b border-$line py-2 pr-2 @[300px]:flex-nowrap @[461px]:gap-1">
        <span class="joguin-tab mt-1 px-3 pb-2.5 pt-2 text-[13px] font-mono leading-[18px] @[300px]:mt-0 @[461px]:px-4 @[461px]:pb-[11px] @[461px]:pt-2.5">
          <span class="min-w-0 truncate">{{ cart.file }}</span>
          <span v-if="edited" class="joguin-edited ml-2 h-[7px] w-[7px] shrink-0 rounded-full bg-accent" role="img" :aria-label="t.edited" />
        </span>
        <span class="sr-only" role="status">{{ status }}</span>
        <div class="order--1 w-full flex shrink-0 flex-wrap items-center justify-end gap-0.5 @[300px]:order-none @[300px]:w-auto @[300px]:flex-nowrap @[461px]:gap-1">
          <!-- The download's longer labels need the room of the counters; the editor still underlines each problem -->
          <div class="shrink-0 items-center @[461px]:gap-0.5" :class="downloaded ? 'flex' : 'hidden @[461px]:flex'">
            <button
              v-for="{ severity, count, name: counter, icon, color } in [
                { severity: 'error' as const, count: problems.errors, name: t.errorCount(problems.errors), icon: 'i-ph-x-circle-fill', color: 'text-error' },
                { severity: 'warning' as const, count: problems.warnings, name: t.warningCount(problems.warnings), icon: 'i-ph-warning-fill', color: 'text-warn' },
              ]"
              :key="severity" type="button" class="w-9 gap-1 px-0 text-xs text-secondary-muted-foreground leading-none media-coarse:w-11 btn-control-ghost enabled:text-secondary-foreground"
              :class="!count && 'hidden @[461px]:inline-flex'"
              :disabled="!count || !editor" :aria-label="counter" :title="counter" @click="goToProblem(severity)"
            >
              <span class="h-4! w-4! shrink-0 media-forced:text-current!" :class="[icon, count && editor && color]" aria-hidden="true" />
              <span class="tabular-nums">{{ count }}</span>
            </button>
          </div>
          <button
            v-if="edited" type="button" class="w-9 px-0 media-coarse:w-11 btn-control-ghost"
            :class="(downloading || (confirming && !downloaded)) && 'hidden @[461px]:inline-flex'" :title="t.restore" :aria-label="t.restore" :disabled="phase === 'busy'" @click="restore"
          >
            <span class="i-ph-arrow-counter-clockwise icon-md" aria-hidden="true" />
          </button>
          <!-- Leaving both buttons takes the question back -->
          <div class="flex items-center gap-1" @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node | null) && disarm()" @keydown.esc="disarm">
            <button v-if="downloading || (confirming && !downloaded)" type="button" class="joguin-cancel w-9 px-0 media-coarse:w-11 btn-control-ghost" :title="t.cancel" :aria-label="t.cancel" @click="cancel">
              <span class="i-ph-x-bold icon-md" aria-hidden="true" />
            </button>
            <button
              ref="runButton" type="button" class="joguin-run relative gap-1 overflow-hidden px-2 text-[13px] btn-control-primary @[461px]:gap-1.5 @[461px]:px-3.5 @[461px]:text-sm"
              :class="{
                'cursor-progress': phase === 'busy',
                'bg-ok-fill text-on-fill': phase === 'done',
                'bg-warn-fill text-on-fill': phase === 'warning',
                'bg-error-fill text-on-fill': phase === 'error',
              }"
              :title="downloaded ? 'Ctrl+Enter' : t.downloadHint" :aria-label="downloading ? t.downloading : label" :disabled="!editor" :aria-disabled="phase === 'busy'"
              @click="run($event.detail)" @keydown.enter="$event.repeat && $event.preventDefault()"
            >
              <span v-if="downloading" class="absolute inset-0 origin-left bg-accent" :style="{ transform: `scaleX(${progress})` }" aria-hidden="true" />
              <span class="relative icon-md" :class="runIcon" aria-hidden="true" />
              <!-- Wide enough for both "Compilar" and the percentage; until the download ends, for its longest label too -->
              <span class="relative min-w-[4.4em] inline-grid whitespace-nowrap text-center tabular-nums @[461px]:min-w-[4.9em] children:[grid-area:1/1]">
                <span v-if="editor && !downloaded" class="invisible" aria-hidden="true">{{ t.download }}</span>
                <span>{{ label }}</span>
              </span>
            </button>
          </div>
        </div>
      </div>
      <div class="relative border border-t-0 border-$line last:overflow-hidden last:rounded-b-md">
        <!-- iOS zooms a field whose text is under 16px on focus. Shorter under a finger, which needs page around it to scroll past -->
        <div ref="host" class="joguin-editor h-[clamp(180px,55svh,420px)] media-coarse:h-[clamp(180px,45svh,420px)] bg-$code text-[13px] media-coarse:text-[16px]" />
      </div>
      <div
        v-if="messages" class="max-h-40 overflow-auto whitespace-pre-wrap border border-t-0 border-$line rounded-b-md bg-$code px-3.5 py-3 text-xs font-mono"
        :class="phase === 'error' ? 'text-error' : phase === 'warning' ? 'text-warn' : 'text-$code-ink'"
      >
        {{ messages }}
      </div>
    </div>
    <div ref="popups" data-export="drop" class="absolute left-0 top-0" />
  </section>
</template>

<style scoped>
/* Only what utilities cannot say: the palette that src/joguin/editor.ts reads, the tab's foot, the pulse and CodeMirror */

/* The editor, as the code blocks of the post: vitesse-light here, One Dark below */
.joguin-embed {
  --bar: var(--secondary-hover);
  --line: #c9c9c3;
  --code: #fafafa;
  --code-ink: #393a34;
  --caret: #141414;
  --selection: #d5dfe8;
  --active-line: #0000000b;
  --match: #1e754f26;
  --c-keyword: #1e754f;
  --c-name: #393a34;
  --c-type: #28756b;
  --c-function: #4b7330;
  --c-constant: #a04f1f;
  --c-operator: #8a4a4a;
  --c-string: #a3503f;
  --c-comment: #6b756b;
}
html.dark .joguin-embed {
  --bar: #21252b;
  --line: #4b5263;
  --code: #282c34;
  --code-ink: #abb2bf;
  --caret: #528bff;
  --selection: #3e4451;
  --active-line: #6699ff0b;
  --match: #515a6b;
  --c-keyword: #c678dd;
  --c-name: #e06c75;
  --c-type: #e5c07b;
  --c-function: #61afef;
  --c-constant: #d19a66;
  --c-operator: #56b6c2;
  --c-string: #98c379;
  --c-comment: #8b93a1;
}
/* A new version just started: one pulse of light around the scene draws the eye to it */
.joguin-screen[data-fresh]::after {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 0 3px var(--pulse);
  opacity: 0;
  pointer-events: none;
  animation: joguin-fresh 0.9s ease-out;
}
.joguin-screen[data-fresh='ok'] {
  --pulse: var(--ok-fill);
}
.joguin-screen[data-fresh='warn'] {
  --pulse: var(--warn-fill);
}
.joguin-screen[data-fresh='error'] {
  --pulse: var(--error-fill);
}
@keyframes joguin-fresh {
  from {
    opacity: 1;
  }
}
/* A folder tab: one line runs up its left side, over the top, down the right and out along the editor.
   The first tab sits on the edge of the pane, so its left side has no foot and runs straight down. */
.joguin-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  align-self: flex-end;
  flex: 0 1 auto;
  min-width: 0;
  max-width: calc(100% - 11px);
  margin-right: auto;
  margin-bottom: -9px; /* Covers the line of the bar */
  border: 1px solid var(--line);
  border-bottom: 0;
  border-radius: 10px 10px 0 0;
  background: var(--code);
  white-space: nowrap;
}
/* The foot on the right: a hollow quarter circle with the line on its rim, from the tab's side to the bar's line */
.joguin-tab::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 100%;
  width: 11px;
  height: 11px;
  background: radial-gradient(circle at 100% 0, transparent 9.5px, var(--line) 10px 10.6px, var(--code) 11.1px);
}
.joguin-editor :deep(.cm-editor) {
  height: 100%;
  outline: none; /* The caret shows the focus, and the line would cut the tab from the editor */
}
.joguin-editor :deep(.cm-scroller) {
  font-family: 'DM Mono', monospace;
  line-height: 1.55;
}
.joguin-editor :deep(.cm-content) {
  padding: 10px 0;
}

@media (prefers-reduced-motion: reduce) {
  .joguin-screen[data-fresh]::after {
    animation: none;
  }
}

@media (forced-colors: active) {
  .joguin-screen[data-fresh]::after {
    box-shadow: inset 0 0 0 3px Highlight;
    opacity: 1;
    animation: none;
  }
}
</style>
