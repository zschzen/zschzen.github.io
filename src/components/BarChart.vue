<script setup lang="ts">
// A horizontal bar chart for a post: one card per group, all groups on the same scale.
// The last bar of each group is the highlighted one, and a screen reader gets the same
// numbers as a table, which also shows if the chart fails to load.
//   <BarChart
//     title="Where the time went"
//     subtitle="Lower is better. Median of 20 runs."
//     axis="Time per entity (ns)"
//     unit=" ns"
//     :groups="{
//       Parse: { Lexer: 4, Parser: 11 },
//       '': { Total: 15 },
//     }"
//     :reference="{ value: 10, label: 'budget' }"
//   />
// Numbers follow the `lang` of the post.
import type { XYContainer } from '@unovis/ts/containers/xy-container'
import type { Lang } from '~/logics/i18n'
import { useLang } from '~/logics/i18n'

const { title, subtitle, axis, unit = '', groups, reference } = defineProps<{
  title: string
  /** Method note under the plot, e.g. 'Lower is better. Median of 20 runs.' */
  subtitle?: string
  /** X axis title with quantity and unit, drawn under the last group */
  axis?: string
  /** Appended right after the value, e.g. ' ms' or 'x' */
  unit?: string
  /** Group heading ('' for none) -> bar label -> value, in order, top to bottom */
  groups: Record<string, Record<string, number>>
  /** Dashed vertical marker across all groups, e.g. a tie at 1x */
  reference?: { value: number, label: string }
}>()

const ROW = 44
const LABEL_WIDTH = 130
// Bottom margin of the last container: tick (4) + padding (8) + tick text.
const AXIS_HEIGHT = 30
// Reserved strip above the first plot for the reference label.
const REF_LABEL_HEIGHT = 16

interface Bar {
  row: number
  label: string
  value: number
  last: boolean
}

const lang = useLang()
const figure: Record<Lang, string> = { en: 'Figure', pt: 'Figura' }
const root = useTemplateRef('root')
const plots = useTemplateRef<HTMLDivElement[]>('plots')
const near = useElementVisibility(root, { rootMargin: '100% 0px', once: true })
const reduced = usePreferredReducedMotion()
const failed = ref(false)
const ready = ref(false)
// Bars are only hidden on the client, after mount, so prerendered HTML and print show them full.
const armed = ref(false)
const seen = useElementVisibility(root, { threshold: 0.3, once: true })
const play = computed(() => armed.value && seen.value && ready.value)
onMounted(() => {
  armed.value = reduced.value !== 'reduce'
})

const lists = computed(() => Object.entries(groups).map(([heading, bars]) => {
  const entries = Object.entries(bars)
  return {
    heading,
    bars: entries.map(([label, value], row): Bar => ({ row, label, value, last: row === entries.length - 1 })),
  }
}))
const max = computed(() => Math.max(0, ...lists.value.flatMap(group => group.bars.map(bar => bar.value))))

// Only mark a reference that actually falls inside the shared domain, so the label
// never appears without its line (or vice versa).
const marker = computed(() => {
  const r = reference
  return r && Number.isFinite(r.value) && r.value >= 0 && r.value <= max.value ? r : undefined
})
const refFraction = computed(() => marker.value ? marker.value.value / (max.value || 1) : 0)

function format(value: number): string {
  return value.toLocaleString(lang, { maximumFractionDigits: 2 })
}

/** Round step (1, 2 or 5 times a power of ten) near the requested raw step. */
function niceStep(raw: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const n = raw / magnitude
  const nice = n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10
  return nice * magnitude
}

/** Round tick values from zero up to max, at most `count` ticks. */
function tickValues(limit: number, count: number): number[] {
  if (limit <= 0 || !Number.isFinite(limit))
    return [0]
  let step = 0
  for (let divisions = count - 1; divisions <= count * 2; divisions++) {
    step = niceStep(limit / divisions)
    if (step <= limit)
      break
  }
  const ticks: number[] = []
  for (let i = 0; i * step <= limit + step * 1e-9; i++)
    ticks.push(Number((i * step).toPrecision(12)))
  return ticks
}

// Shared plot geometry: every group must align, and the reference label mirrors it.
const frame = ref({ left: LABEL_WIDTH + 12, right: 64, titleLeft: LABEL_WIDTH + 12, titleRight: 64 })
const tickCount = ref(3)
const ticks = computed(() => tickValues(max.value, tickCount.value))

const charts: XYContainer<Bar>[] = []
let gone = false

// Deep paths only: the '@unovis/ts' root drags in maps and 3D.
async function load() {
  try {
    const [
      { XYContainer },
      { StackedBar },
      { Plotline },
      { Axis },
      { XYLabels },
      { Direction },
      { AxisType },
    ] = await Promise.all([
      import('@unovis/ts/containers/xy-container'),
      import('@unovis/ts/components/stacked-bar'),
      import('@unovis/ts/components/plotline'),
      import('@unovis/ts/components/axis'),
      import('@unovis/ts/components/xy-labels'),
      import('@unovis/ts/types/direction'),
      import('@unovis/ts/components/axis/types'),
    ])
    if (gone)
      return
    const hosts = plots.value ?? []
    // One layout for every card width; narrow cards trade label width for plot width.
    const hostWidth = hosts[0]?.clientWidth ?? 0
    const narrow = hostWidth > 0 && hostWidth < 420
    const labelWidth = narrow ? 108 : LABEL_WIDTH
    const left = labelWidth + 12
    const right = 64
    // Narrow cards let the axis title use the full card width instead of the plot width.
    frame.value = { left, right, titleLeft: narrow ? 0 : left, titleRight: narrow ? 0 : right }
    tickCount.value = Math.max(2, Math.min(6, Math.floor(Math.max(0, hostWidth - left - right) / 42) + 1))
    const tickList = ticks.value
    lists.value.forEach((group, i) => {
      const host = hosts[i]
      const bars = group.bars
      if (!host || !bars.length)
        return
      const lastGroup = i === lists.value.length - 1
      const marginBottom = lastGroup ? AXIS_HEIGHT : 0
      // Unovis measures labels with this font, and `inherit` means nothing to a custom property
      host.style.setProperty('--vis-font-family', getComputedStyle(host).fontFamily)
      charts.push(new XYContainer<Bar>(host, {
        components: [
          new StackedBar<Bar>({
            x: d => d.row,
            y: d => d.value,
            orientation: 'horizontal',
            color: d => d.last ? 'var(--bar-highlight)' : 'var(--bar)',
            roundedCorners: 4,
            barMaxWidth: 22,
          }),
          // Vertical reference line (axis 'x' means value on the x scale, line vertical).
          // Its label is drawn as HTML above the first plot: Plotline's layout map only
          // places labels sensibly for horizontal lines.
          new Plotline<Bar>({
            axis: AxisType.X,
            value: marker.value?.value,
            color: 'var(--secondary-muted-foreground)',
            lineWidth: 1.5,
            lineStyle: [4, 3],
          }),
          new XYLabels<Bar>({
            x: d => d.value,
            y: d => d.row,
            label: d => format(d.value) + unit,
            color: 'var(--secondary-foreground)',
            backgroundColor: 'none',
            labelFontSize: 14,
            clustering: false,
          }),
        ],
        // X axis on every group: the gridlines come from the same scale as the ticks.
        // Only the last group shows tick labels, tick marks and the domain line.
        xAxis: new Axis<Bar>({
          type: 'x',
          tickValues: tickList,
          tickFormat: lastGroup ? value => format(Number(value)) : () => '',
          gridLine: true,
          domainLine: lastGroup,
          tickLine: lastGroup,
          tickSize: [4, 0],
          tickPadding: 8,
          tickTextFontSize: '12px',
          tickTextColor: 'var(--secondary-muted-foreground)',
        }),
        yAxis: new Axis<Bar>({
          type: 'y',
          tickValues: bars.map(bar => bar.row),
          tickFormat: (_, i) => bars[i].label,
          gridLine: false,
          tickLine: false,
          domainLine: false,
          tickTextWidth: labelWidth,
          // No tickTextAlign: with autoMargin off, _getYTickTextTranslate measures the
          // live axis and shifts left-aligned labels further left than the margin allows.
          tickTextFontSize: narrow ? '13px' : '14px',
        }),
        yDirection: Direction.South,
        xDomain: [0, max.value],
        yDomain: [-0.5, bars.length - 0.5],
        autoMargin: false,
        margin: { top: 0, bottom: marginBottom, left, right },
        height: bars.length * ROW + marginBottom,
        // The reveal is CSS, played when the chart is on screen, not while it loads off screen.
        duration: 0,
      }, bars))
    })
    ready.value = true
  }
  catch {
    failed.value = true
  }
}

// Load on first approach, not on mount, so the chart stays out of the initial page weight.
watch(near, (seen) => {
  if (seen)
    void load()
})

onBeforeUnmount(() => {
  gone = true
  charts.forEach(chart => chart.destroy())
})
</script>

<template>
  <figure
    ref="root"
    class="mb-3 mt-8 rounded-[16px] bg-secondary p-5 text-sm text-secondary-foreground"
    :class="{ 'is-armed': armed && !play, 'is-play': play }"
    :style="`--plot-left: ${frame.left}px; --plot-right: ${frame.right}px`"
  >
    <figcaption class="flex flex-col gap-1">
      <div class="text-base text-secondary-foreground font-medium leading-[1.3]">
        <span class="bar-chart-number" :data-label="figure[lang]" />{{ title }}
      </div>
    </figcaption>
    <div v-for="(group, gi) in lists" :key="group.heading">
      <div v-if="group.heading" class="mt-4 font-medium">
        {{ group.heading }}
      </div>
      <div class="relative mt-3" :style="marker && gi === 0 ? { paddingTop: `${REF_LABEL_HEIGHT}px` } : undefined">
        <span
          v-if="marker && gi === 0 && ready && !failed"
          class="bar-chart-ref"
          :class="{ 'bar-chart-ref-start': refFraction < 0.2, 'bar-chart-ref-end': refFraction > 0.8 }"
          :style="{ left: `calc(var(--plot-left) + (100% - var(--plot-left) - var(--plot-right)) * ${refFraction})` }"
        >{{ marker.label }}</span>
        <div
          v-show="!failed"
          ref="plots"
          aria-hidden="true"
          class="bar-chart relative"
          :style="{ height: `${group.bars.length * ROW + (gi === lists.length - 1 ? AXIS_HEIGHT : 0)}px` }"
        />
      </div>
      <div
        v-if="axis && gi === lists.length - 1 && !failed"
        class="bar-chart-axis mt-1 text-center text-[12px] leading-[1.35] text-secondary-muted-foreground"
        :style="{ paddingLeft: `${frame.titleLeft}px`, paddingRight: `${frame.titleRight}px` }"
      >
        {{ axis }}
      </div>
    </div>
    <div v-if="subtitle" class="bar-chart-note text-[12px] leading-[1.5] text-secondary-muted-foreground">
      {{ subtitle }}
    </div>
    <!-- A table grows to its content whatever its width, so .sr-only goes on a box around it -->
    <div :class="failed ? 'mt-4' : 'sr-only'">
      <table class="w-full text-left">
        <tbody>
          <template v-for="group in lists" :key="group.heading">
            <tr v-if="group.heading">
              <th colspan="2" scope="rowgroup" class="pb-1 pt-3 font-medium">
                {{ group.heading }}
              </th>
            </tr>
            <tr v-for="bar in group.bars" :key="bar.label">
              <th scope="row" class="py-1 pr-4 font-normal">
                {{ bar.label }}
              </th>
              <td class="py-1 text-right tabular-nums">
                {{ format(bar.value) + unit }}
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style scoped>
figure {
  counter-increment: figure;
}
:global(.prose) {
  counter-reset: figure;
}
.bar-chart-number::before {
  content: attr(data-label) ' ' counter(figure) '. ';
}
figure {
  --bar-chart-rule: color-mix(in srgb, var(--secondary-foreground) 26%, var(--secondary));
  --bar-chart-grid: color-mix(in srgb, var(--secondary-foreground) 8%, var(--secondary));
}
.bar-chart {
  --bar-highlight: var(--foreground);
  --bar: color-mix(in srgb, var(--muted-foreground) 55%, var(--secondary));
  --vis-axis-tick-label-color: var(--secondary-foreground);
  --vis-dark-axis-tick-label-color: var(--secondary-foreground);
  --vis-axis-tick-color: var(--bar-chart-rule);
  --vis-dark-axis-tick-color: var(--bar-chart-rule);
  --vis-axis-domain-color: var(--bar-chart-rule);
  --vis-dark-axis-domain-color: var(--bar-chart-rule);
  --vis-axis-grid-color: var(--bar-chart-grid);
  --vis-dark-axis-grid-color: var(--bar-chart-grid);
  --vis-axis-domain-line-width: 1px;
  --vis-axis-grid-line-width: 1px;
}
/* Only XYLabels' root group carries the xy-labels-component class, not the axis. */
.bar-chart :deep([class*='xy-labels-component'] text) {
  text-anchor: start !important;
  transform: translateX(8px);
}
/* Reveal once, the first time the chart is on screen: bars grow from the zero line and
   the value labels fade in with them. Axes, grid and layout never move. */
.is-armed .bar-chart :deep([class*='stacked-bar-component'] path) {
  transform: scaleX(0);
}
.is-armed .bar-chart :deep([class*='xy-labels-component']) {
  opacity: 0;
}
.is-play .bar-chart :deep([class*='stacked-bar-component'] path) {
  animation: bar-grow 600ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards;
}
.is-play .bar-chart :deep([class*='xy-labels-component']) {
  animation: bar-fade 600ms ease-out backwards;
}
.bar-chart :deep([class*='stacked-bar-component'] path) {
  transform-box: fill-box;
  transform-origin: 0 50%;
}
@keyframes bar-grow {
  from {
    transform: scaleX(0);
  }
}
@keyframes bar-fade {
  from {
    opacity: 0;
  }
}
@media print {
  .is-armed .bar-chart :deep([class*='stacked-bar-component'] path) {
    transform: none;
  }
  .is-armed .bar-chart :deep([class*='xy-labels-component']) {
    opacity: 1;
  }
}
/* Zero gridline is the baseline, stronger than the other gridlines. */
.bar-chart :deep(g[axis-type='x'] [class*='-grid'] > g.tick:first-of-type > line) {
  stroke: var(--bar-chart-rule);
}
.bar-chart-note {
  padding-top: 12px;
}
.bar-chart-ref {
  position: absolute;
  top: 0;
  padding: 0 4px;
  font-size: 11px;
  line-height: 16px;
  color: var(--secondary-muted-foreground);
  white-space: nowrap;
  transform: translateX(-50%);
}
.bar-chart-ref-start {
  transform: none;
}
.bar-chart-ref-end {
  transform: translateX(-100%);
}
</style>
