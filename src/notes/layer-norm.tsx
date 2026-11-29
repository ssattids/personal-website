import { useRef } from "react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"
import { useStepLoop } from "@/notes/attention"
import { Accordion, Bullets, Code, Figure, H2, H3, NoteLink, Section, SubBullets } from "@/notes/parts"

// numbers going into a normalization are pink and what comes out blue, as in the sigmoid note's normalize toggle;
// wherever the two are compared, batch norm is orange and layer norm green
const RAW = "oklch(0.72 0.17 350)"
const NORM = "oklch(0.75 0.12 235)"
const BATCH = "oklch(0.74 0.16 55)"
const LAYER = "oklch(0.74 0.15 150)"

const EASE = [0.16, 1, 0.3, 1] as const
const RISE = 8 // how far below its place a new value starts before it rises in
const MOVE = { duration: 0.8, ease: EASE } // values sliding to where the next step puts them
const FADE = { duration: 0.4, ease: EASE }

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
// the standard deviation, dividing by n as layer norm does
const spread = (xs: number[]) => {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}
const normalize = (xs: number[]) => {
  const [m, s] = [mean(xs), spread(xs)]
  return xs.map((x) => (x - m) / s)
}
const transpose = (rows: number[][]) => rows[0].map((_, c) => rows.map((r) => r[c]))
// at most one decimal, with a true minus sign: 1, −0.5
const fmt = (v: number) => String(Math.round(v * 10) / 10).replace("-", "−")

// what the current step uses is drawn in the foreground, the rest muted
const wire = (lit: boolean) => cn("transition-colors duration-300", lit ? "stroke-foreground" : "stroke-muted-foreground/40")
const ink = (lit: boolean) => cn("font-mono text-[11px] transition-colors duration-300", lit ? "fill-foreground" : "fill-muted-foreground")
const CAPTION = "fill-muted-foreground font-mono text-[12px]"

export function LayerNormNote() {
  return (
    <>
      <Section>
        <H2>Background</H2>
        <Bullets
          items={[
            "A deep network passes numbers from layer to layer, and each layer learns from whatever the layer below hands it.",
            "Normalization rescales those numbers to a mean of 0 and a spread of 1 before a layer uses them, which makes training faster and steadier.",
          ]}
        />
      </Section>

      <Section>
        <H2>How normalization works</H2>
        <Bullets items={["How normalization outputs are calculated:"]} />
        <NormalizeSteps />
      </Section>

      <Section>
        <H2>Why normalize?</H2>
        <H3>It keeps gradients healthy across depth</H3>
        <Bullets
          items={[
            "Without normalization, activations get multiplied layer after layer and either blow up or shrink to zero, and the gradients follow.",
            "Normalizing resets the scale at every layer, so very deep networks stay trainable.",
          ]}
        />
        <H3>It smooths the loss landscape, so you can use higher learning rates</H3>
        <Bullets
          items={[
            "Normalized networks have a better-conditioned loss surface, with fewer sharp cliffs and narrow valleys.",
            "You can take bigger steps without diverging, so training converges faster.",
          ]}
        />
        <H3>It balances features against each other</H3>
        <Bullets
          items={[
            "This is about features within a layer, not scale across depth.",
            'If "age" runs 0–100 and "income" runs 0–1,000,000, the gradient is dominated by income. Putting them on the same scale lets the model learn from both evenly.',
          ]}
        />
        <Code>{FEATURE_SCALING}</Code>
        <H3>It prevents saturated or dead neurons</H3>
        <Bullets
          items={[
            <>
              <NoteLink to="/notes/sigmoid">Sigmoid</NoteLink> and tanh flatten out for large inputs, and ReLU outputs zero for
              every negative input.
            </>,
            "Keeping pre-activations centred near zero keeps neurons in the range where they still respond and learn.",
          ]}
        />
        <H3>It makes the effective learning rate self-adjusting</H3>
        <Bullets
          items={[
            "A normalized layer's output doesn't change if you rescale the weights feeding into it.",
            "As the weights grow, each update changes them proportionally less, so the network effectively anneals its own learning rate.",
          ]}
        />
        <Code>{SCALE_INVARIANCE}</Code>
        <H3>It keeps numbers safe in low precision</H3>
        <Bullets
          items={[
            "fp16 overflows past about 65,504.",
            "Keeping activations near unit scale is a big part of why fp16/bf16 mixed-precision training works without NaNs.",
          ]}
        />
        <H3>It stops attention from collapsing in transformers</H3>
        <Bullets
          items={[
            <>
              If query and key vectors grow large, <NoteLink to="/notes/softmax">softmax</NoteLink> turns nearly one-hot,
              attention locks onto a single token, and training becomes unstable.
            </>,
            "Normalizing Q and K before the dot product (QK-norm) prevents this.",
          ]}
        />
        <H3>It gives you a control knob</H3>
        <Bullets
          items={[
            "Normalization layers end with a learnable scale (γ) and shift (β). These can be produced by another network instead of being fixed.",
            'This "conditional normalization" is how style transfer (AdaIN), FiLM layers and diffusion models (AdaLN) inject a style, a class label or a timestep into the network.',
          ]}
        />
      </Section>

      <Section>
        <H2>FAQ</H2>
        <div className="mt-4 space-y-3">
          <Accordion title="Why do transformers use layer norm instead of batch norm?">
            <SubBullets
              items={[
                "With batch norm, the numbers an example comes out with depend on the other examples in its batch. Text makes this worse: batches are often small, sentences come in different lengths, and the averages jump around from batch to batch.",
                "At test time batch norm swaps in averages saved during training, so it doesn't compute quite what it trained on. Layer norm does exactly the same thing in training and at test time, for a batch of any size, even 1.",
              ]}
            />
            <BatchMates />
          </Accordion>
          <Accordion title="Where does layer norm go in a transformer?">
            <SubBullets
              items={[
                <>
                  BERT and the original transformer apply it after every attention and feed-forward block, as "add &
                  norm" (see <NoteLink to="/notes/bert-parameters">BERT's parameters</NoteLink>).
                </>,
                "GPT-2 and most models since apply it before each block instead, which trains more stably.",
              ]}
            />
          </Accordion>
          <Accordion title="What's RMSNorm?">
            <SubBullets
              items={["A cheaper layer norm that skips subtracting the mean. LLaMA and many newer models use it."]}
            />
          </Accordion>
        </div>
      </Section>
    </>
  )
}

// ---- layer norm step by step: one example's 8 numbers, centred on 0 and then scaled to a spread of 1 ----

const EXAMPLE = [1, 6, 3, 7, 2, 6, 4, 3]
const EX_MEAN = mean(EXAMPLE) // 4
const EX_SPREAD = spread(EXAMPLE) // 2
const CENTRED = EXAMPLE.map((x) => x - EX_MEAN)
// each tick: the bars, the mean line's height (null until it's found) and the spread band's half-height (null until
// it's measured); `done` once the numbers are normalized, which turns them blue
type NormStep = { bars: number[]; mean: number | null; band: number | null; done: boolean }
const NORM_STEPS: NormStep[] = [
  { bars: EXAMPLE, mean: null, band: null, done: false },
  { bars: EXAMPLE, mean: EX_MEAN, band: null, done: false },
  { bars: CENTRED, mean: 0, band: null, done: false },
  { bars: CENTRED, mean: 0, band: EX_SPREAD, done: false },
  { bars: normalize(EXAMPLE), mean: 0, band: 1, done: true },
]
const NORM_TICKS = NORM_STEPS.length - 1
const NORM_STEP = 2
const NORM_CAPTIONS = [
  "one example's 8 numbers, as the layer below hands them over",
  `first find their mean: ${EX_MEAN}`,
  "subtract it from every number, so they centre on 0",
  `then measure their spread, the standard deviation: ${EX_SPREAD}`,
  "divide every number by it, so their spread becomes 1",
]

// viewBox units: a value axis on the left, the bars, then the mean's and spread's labels on the right
const NS_W = 600
const NS_H = 318
const V_MIN = -3.5 // the value axis runs from V_MIN at NS_BOTTOM up to V_MAX at NS_TOP
const V_MAX = 7.5
const NS_TOP = 18
const NS_BOTTOM = 238
const V_TICKS = [-2, 0, 2, 4, 6]
const GRID_X = 52 // the axis's numbers end just left of here; its lines, the mean line and the band start here
const AXIS_GAP = 6
const BAR_W = 38
const BAR_GAP = 16
const BAR_R = 3
const BARS_X = 66 // the first bar's left edge
const BARS_END = BARS_X + EXAMPLE.length * (BAR_W + BAR_GAP) - BAR_GAP
const GRID_END = BARS_END + 12 // the axis's lines, the mean line and the band stop here
const BRACKET_X = GRID_END + 8 // the spread's bracket
const BRACKET_TICK = 5 // its ends, reaching back towards the bars
const NOTE_X = BRACKET_X + 8 // the mean's and spread's labels
const VALUE_GAP = 6 // between a bar's end and its number
const VALUE_BELOW = 15 // a negative bar's number hangs this far under its end
const NAME_BRACKET = 254 // the bracket under the bars; their name sits under it
const NAME_Y = NAME_BRACKET + 20
const NS_CAPTION = 306

const vy = (v: number) => NS_TOP + ((V_MAX - v) / (V_MAX - V_MIN)) * (NS_BOTTOM - NS_TOP)
// a bracket from the spread above the mean to the spread below it, its ends pointing back at the bars
const spreadBracket = (band: number) =>
  `M${BRACKET_X - BRACKET_TICK},${vy(band)} H${BRACKET_X} V${vy(-band)} H${BRACKET_X - BRACKET_TICK}`

function NormalizeSteps() {
  const ref = useRef<SVGSVGElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, NORM_TICKS, NORM_STEP)
  // the tick on show; with reduced motion the finished figure, nothing lit
  const tick = reduce ? NORM_TICKS : Math.min(shown, NORM_TICKS)
  const live = !reduce && shown <= NORM_TICKS
  const step = NORM_STEPS[tick]
  const meanLit = live && (tick === 1 || tick === 2)
  const spreadLit = live && (tick === 3 || tick === 4)
  // while hidden, the mean line and the band wait where they'll first show
  const meanAt = step.mean ?? EX_MEAN
  const band = step.band ?? EX_SPREAD

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${NS_W} ${NS_H}`} className="w-full select-none">
        {/* the value axis: a faint line at each labelled value, a stronger one at 0 */}
        {V_TICKS.map((v) => (
          <g key={v}>
            <line
              x1={GRID_X}
              x2={GRID_END}
              y1={vy(v)}
              y2={vy(v)}
              className={v === 0 ? "stroke-foreground/25" : "stroke-foreground/5"}
            />
            <text
              x={GRID_X - AXIS_GAP}
              y={vy(v)}
              dy="0.35em"
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[10px]"
            >
              {fmt(v)}
            </text>
          </g>
        ))}

        {/* the spread: a band one standard deviation either side of the mean, behind the bars */}
        <motion.rect
          x={GRID_X}
          width={GRID_END - GRID_X}
          initial={false}
          animate={{ attrY: vy(band), height: vy(-band) - vy(band), opacity: step.band === null ? 0 : 1 }}
          transition={MOVE}
          className={cn("transition-colors duration-300", spreadLit ? "fill-foreground/10" : "fill-foreground/5")}
        />

        {step.bars.map((v, i) => {
          const x = BARS_X + i * (BAR_W + BAR_GAP)
          return (
            <g key={i}>
              <motion.rect
                x={x}
                width={BAR_W}
                rx={BAR_R}
                initial={false}
                animate={{ attrY: vy(Math.max(v, 0)), height: Math.abs(vy(v) - vy(0)) }}
                transition={MOVE}
                fillOpacity={0.85}
                style={{ fill: step.done ? NORM : RAW }}
                className="transition-[fill] duration-500"
              />
              <motion.text
                x={x + BAR_W / 2}
                initial={false}
                animate={{ attrY: v < 0 ? vy(v) + VALUE_BELOW : vy(v) - VALUE_GAP }}
                transition={MOVE}
                textAnchor="middle"
                className="fill-foreground font-mono text-[11px]"
              >
                {fmt(v)}
              </motion.text>
            </g>
          )
        })}

        {/* the mean, dashed across the bars; it rises in where it's found, then follows them down to 0 */}
        <motion.g
          initial={false}
          animate={{ y: vy(meanAt) - vy(0) + (step.mean === null ? RISE : 0), opacity: step.mean === null ? 0 : 1 }}
          transition={{ y: MOVE, opacity: FADE }}
        >
          <line
            x1={GRID_X}
            x2={GRID_END}
            y1={vy(0)}
            y2={vy(0)}
            strokeDasharray="5 4"
            strokeWidth={1.5}
            className={wire(meanLit)}
          />
          <text x={NOTE_X} y={vy(0)} dy="0.35em" className={ink(meanLit)}>
            mean {fmt(meanAt)}
          </text>
        </motion.g>

        {/* the spread's bracket and size, right of the bars */}
        <motion.g initial={false} animate={{ opacity: step.band === null ? 0 : 1 }} transition={FADE}>
          <motion.path
            initial={false}
            animate={{ d: spreadBracket(band) }}
            transition={MOVE}
            fill="none"
            strokeWidth={1.25}
            className={wire(spreadLit)}
          />
          <motion.text
            x={NOTE_X}
            initial={false}
            animate={{ attrY: vy(band) }}
            transition={MOVE}
            dy="0.35em"
            className={ink(spreadLit)}
          >
            spread {fmt(band)}
          </motion.text>
        </motion.g>

        {/* the numbers, bracketed and named in the colour of what they feed */}
        <path d={`M${BARS_X},${NAME_BRACKET} v5 H${BARS_END} v-5`} fill="none" stroke={LAYER} strokeOpacity={0.5} />
        <text x={(BARS_X + BARS_END) / 2} y={NAME_Y} textAnchor="middle" fill={LAYER} className="font-mono text-[11px]">
          one example's numbers
        </text>

        <text x={NS_W / 2} y={NS_CAPTION} textAnchor="middle" className={CAPTION}>
          {NORM_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- why transformers use layer norm: one example's output, as its batch-mates change ----

// the first training batch: your example on top, then its 3 batch-mates, each with 4 numbers
const BATCH_ROWS = [
  [2, 9, 4, 1],
  [6, 3, 8, 7],
  [1, 5, 2, 4],
  [7, 7, 6, 2],
]
const N = BATCH_ROWS.length // the batch is square, so N counts both its rows and its columns

// viewBox units for the cells
const CELL_W = 44
const CELL_H = 30
const CELL_GAP = 8
const CELL_R = 4
const OUTLINE = 2.5 // how far a row's outline sits outside its cells
const OUTLINE_R = 6
const GRID_W = N * CELL_W + (N - 1) * CELL_GAP
const GRID_H = N * CELL_H + (N - 1) * CELL_GAP
const STAGGER = 0.07 // seconds between one cell of a row and the next
const cellX = (x0: number, c: number) => x0 + c * (CELL_W + CELL_GAP)
const cellY = (y0: number, r: number) => y0 + r * (CELL_H + CELL_GAP)
// the outline round row r of a grid whose top-left corner is (x0, y0)
const rowBox = (x0: number, y0: number, r: number) => ({
  x: x0 - OUTLINE,
  y: cellY(y0, r) - OUTLINE,
  width: GRID_W + 2 * OUTLINE,
  height: CELL_H + 2 * OUTLINE,
})

// one number in a grid, tinted pink while raw and blue once normalized. A new number rises in after `delay` seconds;
// a new `version` makes it rise in even when the number is the same
function Cell({
  x,
  y,
  value,
  done,
  rise,
  delay = 0,
  version = 0,
}: {
  x: number
  y: number
  value: number
  done: boolean
  rise: boolean
  delay?: number
  version?: number
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={CELL_W}
        height={CELL_H}
        rx={CELL_R}
        fillOpacity={0.3}
        style={{ fill: done ? NORM : RAW, transitionDelay: `${delay}s` }}
        className="transition-[fill] duration-500"
      />
      <motion.g
        key={`${version}:${fmt(value)}`}
        initial={rise ? { opacity: 0, y: RISE } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...FADE, delay }}
      >
        <text
          x={x + CELL_W / 2}
          y={y + CELL_H / 2}
          dy="0.35em"
          textAnchor="middle"
          className="fill-foreground font-mono text-[12px]"
        >
          {fmt(value)}
        </text>
      </motion.g>
    </g>
  )
}

const YOURS = BATCH_ROWS[0]
// three training batches' batch-mates: the rest of the first batch, then bigger numbers, then smaller
const MATES = [
  BATCH_ROWS.slice(1),
  [
    [8, 9, 7, 9],
    [9, 6, 9, 6],
    [7, 9, 8, 8],
  ],
  [
    [1, 2, 1, 0],
    [0, 4, 2, 1],
    [1, 1, 0, 2],
  ],
]
// batch norm's output for your example: each of its numbers against the same feature across the batch
const batchNormOf = (rows: number[][]) => transpose(rows).map((col) => (col[0] - mean(col)) / spread(col))
// at test time, each feature's mean and spread saved during training, here over every example it saw
const SEEN = transpose([YOURS, ...MATES.flat()])
const AT_TEST = YOURS.map((x, c) => (x - mean(SEEN[c])) / spread(SEEN[c]))
const BN_OUT = [...MATES.map((m) => batchNormOf([YOURS, ...m])), AT_TEST]
const LN_OUT = normalize(YOURS)
// ticks 0 to 2 are the training batches, the last is test time
const MATES_TICKS = MATES.length
const MATES_STEP = 2.4
const MATES_CAPTIONS = [
  "your example in a training batch, with 3 others",
  "new batch-mates: batch norm gives your example different numbers",
  "new batch-mates again: batch norm's numbers change again, layer norm's don't",
  "at test time batch norm uses averages saved in training: new numbers once more",
]

const BM_W = 640
const BM_H = 226
const BM_GRID_X = 120 // the batch's left edge; its rows' names end just left of it
const OUT_X = 424 // the two outputs' left edge; their names end just left of them
const NAME_GAP = 12 // between a row's name and its first cell
const BM_HEAD = 18 // the heading over the outputs
const BM_TOP = 34 // the batch's top edge, and layer norm's output, level with your example
const BN_OUT_Y = BM_TOP + (GRID_H - CELL_H) / 2 // batch norm's output, level with the middle of the batch
const GROUP_PAD = 8 // batch norm's outline round the whole batch, outside layer norm's round your example
const SAVED_W = 196 // the box naming the saved averages, over the faded batch-mates
const SAVED_H = 22
const MATE_STAGGER = 0.05 // seconds between one new batch-mate's number and the next
const BM_CAPTION = 214

function BatchMates() {
  const ref = useRef<SVGSVGElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, MATES_TICKS, MATES_STEP)
  // the tick on show; with reduced motion the finished figure, nothing lit
  const tick = reduce ? MATES_TICKS : Math.min(shown, MATES_TICKS)
  const live = !reduce && shown <= MATES_TICKS
  const testing = tick === MATES_TICKS
  // at test time the last batch-mates stay on show, faded, since nothing uses them
  const batch = Math.min(tick, MATES.length - 1)
  const bnLit = live && (tick === 1 || tick === MATES_TICKS)
  const lnLit = live && tick === 2
  const strength = (on: boolean) => (on ? 1 : 0.4)
  const savedY = cellY(BM_TOP, 2) + CELL_H / 2 // the middle batch-mate's centre

  // a row of normalized numbers, outlined and named in its method's colour
  const output = (y: number, name: string, color: string, values: number[], on: boolean, version: number) => (
    <g>
      <text x={OUT_X - NAME_GAP} y={y + CELL_H / 2} dy="0.35em" textAnchor="end" fill={color} className="font-mono text-[11px]">
        {name}
      </text>
      {values.map((v, c) => (
        <Cell key={c} x={cellX(OUT_X, c)} y={y} value={v} done rise={live} delay={live ? c * STAGGER : 0} version={version} />
      ))}
      <motion.rect
        {...rowBox(OUT_X, y, 0)}
        rx={OUTLINE_R}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        initial={false}
        animate={{ opacity: strength(on) }}
        transition={{ duration: 0.3 }}
      />
    </g>
  )

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${BM_W} ${BM_H}`} className="w-full select-none">
        {/* the batch: your example on top, its batch-mates under it, swapped for new ones each training tick */}
        {[YOURS, ...MATES[batch]].map((row, r) => (
          <motion.g key={r} initial={false} animate={{ opacity: testing && r > 0 ? 0.2 : 1 }} transition={FADE}>
            <text
              x={BM_GRID_X - NAME_GAP}
              y={cellY(BM_TOP, r) + CELL_H / 2}
              dy="0.35em"
              textAnchor="end"
              className={cn("font-mono text-[11px]", r === 0 ? "fill-foreground" : "fill-muted-foreground")}
            >
              {r === 0 ? "your example" : "batch-mate"}
            </text>
            {row.map((x, c) => (
              <Cell
                key={c}
                x={cellX(BM_GRID_X, c)}
                y={cellY(BM_TOP, r)}
                value={x}
                done={false}
                rise={live}
                delay={live ? ((r - 1) * N + c) * MATE_STAGGER : 0}
                version={r === 0 ? 0 : batch}
              />
            ))}
          </motion.g>
        ))}

        {/* what each method looks at: batch norm the whole batch, layer norm your example alone */}
        <motion.rect
          x={BM_GRID_X - GROUP_PAD}
          y={BM_TOP - GROUP_PAD}
          width={GRID_W + 2 * GROUP_PAD}
          height={GRID_H + 2 * GROUP_PAD}
          rx={OUTLINE_R + GROUP_PAD - OUTLINE}
          fill="none"
          stroke={BATCH}
          strokeWidth={1.75}
          initial={false}
          animate={{ opacity: testing ? 0 : strength(live && tick === 1) }}
          transition={{ duration: 0.3 }}
        />
        <motion.rect
          {...rowBox(BM_GRID_X, BM_TOP, 0)}
          rx={OUTLINE_R}
          fill="none"
          stroke={LAYER}
          strokeWidth={1.75}
          initial={false}
          animate={{ opacity: strength(lnLit) }}
          transition={{ duration: 0.3 }}
        />

        {/* at test time, batch norm's saved averages stand in for the batch */}
        <motion.g
          initial={false}
          animate={{ opacity: testing ? 1 : 0, y: testing ? 0 : RISE }}
          transition={FADE}
        >
          <rect
            x={BM_GRID_X + GRID_W / 2 - SAVED_W / 2}
            y={savedY - SAVED_H / 2}
            width={SAVED_W}
            height={SAVED_H}
            rx={OUTLINE_R}
            stroke={BATCH}
            strokeOpacity={0.6}
            className="fill-card"
          />
          <text x={BM_GRID_X + GRID_W / 2} y={savedY} dy="0.35em" textAnchor="middle" fill={BATCH} className="font-mono text-[11px]">
            averages saved in training
          </text>
        </motion.g>

        <text x={OUT_X + GRID_W / 2} y={BM_HEAD} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
          your example, normalized
        </text>
        {output(BM_TOP, "layer norm", LAYER, LN_OUT, lnLit, 0)}
        {output(BN_OUT_Y, "batch norm", BATCH, BN_OUT[tick], bnLit, tick)}

        <text x={BM_W / 2} y={BM_CAPTION} textAnchor="middle" className={CAPTION}>
          {MATES_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

const FEATURE_SCALING = `mean, std = X_train.mean(axis=0), X_train.std(axis=0)
X_train = (X_train - mean) / std
X_test = (X_test - mean) / std   # reuse the training stats`

const SCALE_INVARIANCE = `ln = nn.LayerNorm(128)
W = torch.randn(128, 64); x = torch.randn(8, 64)
torch.allclose(ln(x @ W.T), ln(x @ (10 * W).T), atol=1e-5)  # True`
