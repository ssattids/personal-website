import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { motion, useReducedMotion } from "motion/react"
import { Hand, Pause, Play } from "lucide-react"

import { Locator } from "@/components/locator"
import { cn } from "@/lib/utils"
import { useStepLoop } from "@/notes/attention"
import { Accordion, Bullets, Code, Figure, H2, H3, NoteLink, Section, Slider, SubBullets } from "@/notes/parts"

// numbers going into a normalization are pink and what comes out blue, as in the sigmoid note's normalize toggle;
// wherever the two are compared, batch norm is orange and layer norm green
const RAW = "oklch(0.72 0.17 350)"
const NORM = "oklch(0.75 0.12 235)"
const BATCH = "oklch(0.74 0.16 55)"
const LAYER = "oklch(0.74 0.15 150)"
// weights are yellow and a query purple, as in the attention notes
const WEIGHT = "oklch(0.85 0.16 95)"
const QUERY = "oklch(0.7 0.17 300)"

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

export function NetworkNormalizationNote() {
  return (
    <>
      <Section>
        <Locator name="background-title">
          <H2>Background</H2>
        </Locator>
        <Locator name="background">
          <Bullets
            items={[
              "A deep network passes numbers from layer to layer, and each layer learns from whatever the layer below hands it.",
              "Normalization rescales those numbers to a mean of 0 and a spread of 1 before a layer uses them, which makes training faster and steadier.",
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="how-normalization-works-title">
          <H2>How normalization works</H2>
        </Locator>
        <Locator name="how-calculated">
          <Bullets items={["How normalization outputs are calculated:"]} />
        </Locator>
        <Locator name="normalize-steps">
          <NormalizeSteps />
        </Locator>
        <Locator name="layer-norm-link">
          <Bullets
            items={[
              <>
                In a transformer, <NoteLink to="/notes/layer-norm">layer norm</NoteLink> does this to each token's vector,
                then applies a learned scale and shift.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="why-normalize-title">
          <H2>Why normalize?</H2>
        </Locator>
        <Locator name="healthy-gradients-title">
          <H3>It keeps gradients healthy across depth</H3>
        </Locator>
        <Locator name="healthy-gradients">
          <Bullets
            items={[
              <>
                Without normalization, activations get multiplied layer after layer and either blow up or shrink to zero,
                and the gradients follow.
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          <>
                            In a deep network, the forward pass multiplies the inputs by a weight matrix at every layer, one
                            stacked layer after another.
                            <SubBullets
                              items={[
                                "If the weights push the output's scale even slightly above the input's, the repeated multiplication makes the activations grow exponentially.",
                                "If the weights shrink the scale, the activations decay exponentially towards zero.",
                              ]}
                            />
                          </>,
                          <>
                            During backpropagation, the chain rule computes the gradients by multiplying by the same weight
                            matrices, transposed, and by the derivatives of the activation functions. So the gradients
                            compound in exactly the same way:
                            <SubBullets
                              items={[
                                "they explode, which causes numerical instability and NaN losses,",
                                "or they vanish, which stops the earlier layers from updating and learning.",
                              ]}
                            />
                          </>,
                          <>
                            Layer norm and batch norm step into this cycle directly.
                            <SubBullets
                              items={[
                                "At checkpoints between layers, they re-centre the activations to a mean of 0 and scale them to a variance of 1.",
                                "That breaks the exponential compounding before the signal reaches the next layer's weights.",
                              ]}
                            />
                          </>,
                        ]}
                      />
                    </Accordion>
                  </Locator>
                </div>
              </>,
              "Normalizing resets the scale at every layer, so very deep networks stay trainable.",
            ]}
          />
        </Locator>
        <Locator name="depth-figures">
          <DepthFigures />
        </Locator>
        <Locator name="smooth-landscape-title">
          <H3>It smooths the loss landscape, so you can use higher learning rates</H3>
        </Locator>
        <Locator name="smooth-landscape">
          <Bullets
            items={[
              "Normalized networks have a better-conditioned loss surface, with fewer sharp cliffs and narrow valleys.",
              "You can take bigger steps without diverging, so training converges faster.",
            ]}
          />
        </Locator>
        <Locator name="loss-valleys">
          <LossValleys />
        </Locator>
        <Locator name="balanced-features-title">
          <H3>It balances features against each other</H3>
        </Locator>
        <Locator name="balanced-features">
          <Bullets
            items={[
              "This is about features within a layer, not scale across depth.",
              'If "age" runs 0–100 and "income" runs 0–1,000,000, the gradient is dominated by income. Putting them on the same scale lets the model learn from both evenly.',
            ]}
          />
        </Locator>
        <Locator name="feature-scales">
          <FeatureScales />
        </Locator>
        <Locator name="saturated-neurons-title">
          <H3>It prevents saturated or dead neurons</H3>
        </Locator>
        <Locator name="saturated-neurons">
          <Bullets
            items={[
              <>
                <NoteLink to="/notes/activation-functions">Activation functions</NoteLink> carry forward the outputs of one
                layer as inputs into other layers.
              </>,
              <>
                Normalizing centres the inputs to these functions on 0 with a spread of 1, the range where they still have
                a slope, so the neurons keep learning.
                <SubBullets
                  items={[
                    <>
                      <NoteLink to="/notes/sigmoid">Sigmoid</NoteLink> and tanh go flat far from 0, where the neuron
                      stops learning: it's saturated. Centred on 0, most inputs stay on the steep part.
                    </>,
                    "ReLU is flat below 0, so a neuron whose inputs are all negative stops learning: it's dead. Centred on 0, about half the inputs are positive.",
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="dead-neurons">
          <DeadNeurons />
        </Locator>
        <Locator name="self-adjusting-rate-title">
          <H3>It makes the effective learning rate self-adjusting</H3>
        </Locator>
        <Locator name="self-adjusting-rate">
          <Bullets
            items={[
              "A normalized layer's output doesn't change if you rescale the weights feeding into it.",
              "As the weights grow, each update changes them proportionally less, so in effect the network lowers its own learning rate as it trains.",
            ]}
          />
        </Locator>
        <Locator name="shrinking-steps">
          <ShrinkingSteps />
        </Locator>
        <Locator name="scale-invariance-code">
          <Code>{SCALE_INVARIANCE}</Code>
        </Locator>
        <Locator name="low-precision-title">
          <H3>It keeps numbers safe in low precision</H3>
        </Locator>
        <Locator name="low-precision">
          <Bullets
            items={[
              "fp16, or half precision, stores each number in 16 bits instead of the usual 32 (fp32). That halves the memory and speeds up the maths on GPUs, which is why large models are trained in 16 bits wherever possible.",
              <>
                The catch is range. fp16 overflows past about 65,504: anything bigger becomes inf (infinity), and maths on
                inf soon gives NaN (not a number).
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          <>
                            fp16 splits its 16 bits three ways, and stores a number as ±1.f × 2ᵉ:
                            <SubBullets
                              items={[
                                "1 sign bit: + or −.",
                                "5 exponent bits: the power of 2, e, that scales the number, from 2⁻¹⁴ up to 2¹⁵.",
                                "10 fraction bits: the digits f, where the number sits between one power of 2 and the next.",
                              ]}
                            />
                          </>,
                          <>
                            The biggest number takes the biggest exponent and the biggest fraction:
                            <SubBullets
                              items={[
                                "2¹⁵ = 32,768, times 1.1111111111 in binary, just under 2, is 65,504.",
                                "Anything from 65,520 up rounds to inf; between 65,504 and 65,520 it rounds back down to 65,504.",
                                "The exponent's last value, all 5 bits set, is kept for inf and NaN.",
                              ]}
                            />
                          </>,
                          <>
                            10 fraction bits keep only about 3 significant digits:
                            <SubBullets
                              items={[
                                "between 2,048 and 4,096 fp16 can only hold even numbers, so 2,049 is stored as 2,048,",
                                "and between 32,768 and 65,504, only every 32nd number.",
                              ]}
                            />
                          </>,
                          <>
                            At the small end, the smallest number with all its digits is 2⁻¹⁴, about 0.00006.
                            <SubBullets
                              items={[
                                "Below it, fp16 gives up digits to reach about 0.00000006, and anything much smaller becomes 0.",
                              ]}
                            />
                          </>,
                          <>
                            For comparison:
                            <SubBullets
                              items={[
                                "fp32 has 8 exponent bits and 23 fraction bits: it reaches about 3.4 × 10³⁸, with about 7 significant digits.",
                                "bf16 keeps fp32's 8 exponent bits, and so its range, but only 7 fraction bits: about 2 to 3 significant digits.",
                              ]}
                            />
                          </>,
                        ]}
                      />
                    </Accordion>
                  </Locator>
                </div>
              </>,
              "Keeping activations near unit scale is a big part of why fp16/bf16 mixed-precision training works without NaNs.",
            ]}
          />
        </Locator>
        <Locator name="fp16-overflow">
          <Fp16Overflow />
        </Locator>
        <Locator name="stops-collapse-title">
          <H3>It stops attention from collapsing in transformers</H3>
        </Locator>
        <Locator name="stops-collapse">
          <Bullets
            items={[
              <>
                If query and key vectors grow large, <NoteLink to="/notes/softmax">softmax</NoteLink> turns nearly one-hot,
                attention locks onto a single token, and training becomes unstable.
              </>,
              "Normalizing Q and K before the dot product (QK-norm) prevents this.",
            ]}
          />
        </Locator>
        <Locator name="attention-collapse">
          <AttentionCollapse />
        </Locator>
      </Section>

      <Section>
        <Locator name="faq-title">
          <H2>FAQ</H2>
        </Locator>
        <Locator name="faq">
          <div className="mt-4 space-y-3">
            <Locator name="layer-vs-batch-norm">
              <Accordion title="Why do transformers use layer norm instead of batch norm?">
                <SubBullets
                  items={[
                    "With batch norm, the numbers an example comes out with depend on the other examples in its batch. Text makes this worse: batches are often small, sentences come in different lengths, and the averages jump around from batch to batch.",
                    "At test time batch norm swaps in averages saved during training, so it doesn't compute quite what it trained on. Layer norm does exactly the same thing in training and at test time, for a batch of any size, even 1.",
                  ]}
                />
                <Locator name="batch-mates">
                  <BatchMates />
                </Locator>
              </Accordion>
            </Locator>
            <Locator name="where-in-transformer">
              <Accordion title="Where does layer norm go in a transformer?">
                <SubBullets
                  items={[
                    <>
                      BERT and the original transformer apply it after every attention and feed-forward block, as "add &
                      norm" (see <NoteLink to="/notes/bert-parameters">BERT's parameters</NoteLink>).
                    </>,
                    "GPT-2 and most models since apply it before each block instead, which trains more stably.",
                    <>
                      More on both, and on layer norm's learned scale and shift, in{" "}
                      <NoteLink to="/notes/layer-norm">layer norm</NoteLink>.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="rmsnorm">
              <Accordion title="What's RMSNorm?">
                <SubBullets
                  items={["A cheaper layer norm that skips subtracting the mean. LLaMA and many newer models use it."]}
                />
              </Accordion>
            </Locator>
            <Locator name="conditional-normalization">
              <Accordion title="What is conditional normalization?">
                <SubBullets
                  items={[
                    "Layer norm and batch norm end by scaling each number by a learned γ and shifting it by a learned β, the same for every input.",
                    "Conditional normalization makes them depend on what you want instead: a small network reads a class label, a style or a timestep, and outputs the γ and β to use. A different label gives a different γ and β.",
                    'Right after normalizing, every feature is at the same scale, so γ and β work like volume knobs: a label can turn up the features it needs, like fur for "cat", and turn down the rest. Training learns each label\'s settings.',
                    "It's a specialized use, mostly in models that generate images: diffusion models (AdaLN), style transfer (AdaIN), GANs and FiLM layers steer a network this way. Language models and image classifiers keep γ and β fixed.",
                  ]}
                />
                <Locator name="condition-knob">
                  <ConditionKnob />
                </Locator>
              </Accordion>
            </Locator>
          </div>
        </Locator>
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

// the suggestion under an interactive figure: what to do, and what the reader will see
function Hint({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono">
      <Hand className="size-3.5" />
      {children}
    </span>
  )
}

// ---- why normalize, depth: each network step by step, activations through 3 layers and then gradients back ----

const DEPTH = 3 // layers in each network
// the weights multiply what passes through a layer by `gain`: too small, or too big. The activations start at 1 and the
// gradients start from the loss at 1, so every size is how much the layers have scaled it. `unit` is a bar's length
// for a size of 1, the same without normalization and with it, so each pair of figures compares like for like
type Weights = { gain: number; unit: number }
// its sizes are all 1 or less, so its bars can stand twice as tall as the other's, and 0.1 still shows
const TOO_SMALL: Weights = { gain: 0.1, unit: 40 }
// 2 keeps every bar but the last one whole: 4 fits under DG_CUT, and 8 is cut short
const TOO_BIG: Weights = { gain: 2, unit: 20 }
// a drawing for each network: either weights, without normalization or with it. Its captions go step by step under it
type Network = Weights & { normed: boolean; captions: string[] }
const TOO_SMALL_WITHOUT: Network = {
  ...TOO_SMALL,
  normed: false,
  captions: [
    "the activations start at 1, and every layer's weights are ×0.1, too small",
    "multiplied by the weights, they come out 10 times smaller",
    "the next layer shrinks them 10 times again",
    "and again: after just 3 layers, the activations have all but vanished",
    "the gradients flow back from the loss, through the same weights",
    "and shrink 10 times again through the layer before",
    "back at the input they're down to 0.001, so the early layers barely learn",
  ],
}
const TOO_SMALL_WITH: Network = {
  ...TOO_SMALL,
  normed: true,
  captions: [
    "the same network with a norm after every layer: the activations start at 1",
    "the layer gives 0.1, and the norm divides it by its spread, 0.1: back to 1",
    "the next layer and its norm do the same: back to 1 again",
    "and again: after 3 layers, the activations are still 1",
    "going back, the norm divides by the same spread, and the weights undo it",
    "so through every layer the gradients stay at 1",
    "back at the input they're still 1, so every layer keeps learning",
  ],
}
const TOO_BIG_WITHOUT: Network = {
  ...TOO_BIG,
  normed: false,
  captions: [
    "the activations start at 1, and every layer's weights are ×2, too big",
    "multiplied by the weights, they come out twice as big",
    "the next layer doubles them again",
    "and again: 8 after just 3 layers, and 30 layers would make it a billion",
    "the gradients flow back from the loss, through the same weights",
    "and double again through the layer before",
    "back at the input they're 8, and they double with every layer more",
  ],
}
const TOO_BIG_WITH: Network = {
  ...TOO_BIG,
  normed: true,
  captions: [
    "the same network with a norm after every layer: the activations start at 1",
    "the layer gives 2, and the norm divides it by its spread, 2: back to 1",
    "the next layer and its norm do the same: back to 1 again",
    "and again: after 3 layers, the activations are still 1",
    "going back, the norm divides by the same spread, and the weights undo it",
    "so through every layer the gradients stay at 1",
    "back at the input they're still 1, so every layer keeps learning",
  ],
}
// the figures, one for each weights: the network without normalization above the same one with it, under a title of
// their own, so the two read as one comparison
type DepthFigure = { name: string; title: string; summary: string; networks: Network[] }
const FIGURES: DepthFigure[] = [
  {
    name: "too-small",
    title: "Weights too small: ×0.1 a layer",
    summary:
      "Weights too small, ×0.1 a layer: without normalization the activations and gradients vanish; with it they stay around 1.",
    networks: [TOO_SMALL_WITHOUT, TOO_SMALL_WITH],
  },
  {
    name: "too-big",
    title: "Weights too big: ×2 a layer",
    summary:
      "Weights too big, ×2 a layer: without normalization the activations and gradients explode; with it they stay around 1.",
    networks: [TOO_BIG_WITHOUT, TOO_BIG_WITH],
  },
]

// every network opens on its input, with its weights lit, or its norms; then each layer has a step going forwards and
// one going back
const forwardAt = (k: number) => k // layer k's step going forwards
const backwardAt = (k: number) => 2 * DEPTH + 1 - k // and going back
const DG_TICKS = backwardAt(1)
// the networks step together, on a clock that counts beats. The opening step is short, so the first calculations start
// soon; a calculating step lasts long enough for its numbers to fly up and its result to land back down, and going
// forwards, for a norm to wrap the calculation first
const DG_BEAT = 0.7 // seconds
const DG_OPENING = 3 // beats
const DG_CALCULATING = 6 // beats
const DG_WRAPPING = 8 // beats, for the steps going forwards
// how many beats each step lasts, the beat each starts on, and the last before the finished figures hold
const DG_LENGTHS = Array.from({ length: DG_TICKS + 1 }, (_, t) =>
  t === 0 ? DG_OPENING : t <= forwardAt(DEPTH) ? DG_WRAPPING : DG_CALCULATING,
)
const DG_STOPS = DG_LENGTHS.map((_, t) => DG_LENGTHS.slice(0, t).reduce((sum, beats) => sum + beats, 0))
const DG_BEATS = DG_STOPS[DG_TICKS] + DG_LENGTHS[DG_TICKS] - 1
// the clock runs while any of the figures is on screen above its bottom quarter, wherever the reader is among them
const DG_SEEN = "0px 0px -25% 0px"
// a calculating step, in seconds. Whatever moves is first ringed where it is and grows a little, so it's clear which
// one is about to move, then flies. The numbers a calculation takes go up to it one after another; the size they give
// shows, then goes back down and lands in its place. When a norm wraps the calculation, the norm flies up once that
// size has had a moment on show, and the size the norm gives goes down instead
const DG_LIFT = 0.3 // being picked up
const DG_FLY = 0.5 // and flying
const DG_MOVE = DG_LIFT + DG_FLY
const DG_TERM_GAP = 0.4 // between one number setting off and the next
const DG_LIFT_SCALE = 1.3 // how much bigger a picked-up number grows
const resultAt = (terms: number) => (terms - 1) * DG_TERM_GAP + DG_MOVE + 0.1
const wrapAt = (terms: number) => resultAt(terms) + 0.9
const normedAt = (terms: number) => wrapAt(terms) + DG_MOVE + 0.1
const downAt = (terms: number, wraps: boolean) => (wraps ? normedAt(terms) : resultAt(terms)) + 0.4
const landAt = (terms: number, wraps: boolean) => downAt(terms, wraps) + DG_MOVE

// viewBox units: the network's layers along a line. On top its name, then the calculation for its steps. At the input
// and after every layer, the activations' size is a bar standing on the line, and the gradients' a bar hanging under it
const DG_W = 640
const DG_TOP = 4 // the network's name starts this far down
const DG_NAME_H = 9 // its name, centred on top
const DG_NAME_GAP = 30 // between the name and the calculation
const DG_CALC_H = 12 // the calculation's height
const DG_CALC_GAP = 12 // between the calculation and the highest number
const DG_HEAD = DG_NAME_H + DG_NAME_GAP + DG_CALC_H + DG_CALC_GAP // the name and calculation, over the numbers
const DG_CALC_CHAR = 7.2 // the width of a character of the calculation's 12px monospace font
const DG_RING_PAD = 5 // a moving number's ring reaches this far past its ends
const DG_RING_H = 18
// the bars' names sit level with the numbers of a size of 1: the activations' on the left, where they come in, and
// the gradients' on the right, where they come back from the loss
const DG_ROW_X = 88 // the activations' name ends here
const DG_ROW_GAP = 24 // and the gradients' starts this far past the last bars, clear of their numbers
const DG_POINT_X = 118 // the input's bars; the bars after each layer follow, DG_PITCH apart
const DG_PITCH = 140 // which leaves room on the right for the gradients' name
const DG_BAR_GAP = 3 // between the line and the bars on either side of it, so the two kinds stay apart
const DG_CUT = 5 // no bar runs longer than this size's: past it, it's cut short, with a break across it
const DG_BAR_W = 12
const DG_BREAK = 9 // how far in from a cut bar's end its break sits
const DG_BREAK_TILT = 2.5 // how far the break rises from one side of the bar to the other
const DG_BOX_W = 30 // a layer's box, and a norm's
const DG_BOX_H = 16
const DG_BOX_GAP = 3 // between a layer and its norm
const DG_VALUE_GAP = 5 // between a bar's end and its number
const DG_VALUE_H = 9 // a number's height
const DG_CAPTION_GAP = 22 // between the lowest number and the caption's baseline
const DG_BOTTOM = 10 // and between that and the bottom
const DG_HATCH = 4 // the gradients' bars are hatched, one stripe every this far, to tell them from the activations'
const DG_TITLE_H = 38 // a figure's title, over its networks, with room under it

const POINTS = Array.from({ length: DEPTH + 1 }, (_, k) => k) // the input, then the output of each layer
const dgx = (k: number) => DG_POINT_X + k * DG_PITCH
// a size's bar, `unit` long for a size of 1 and cut short past DG_CUT
const barLength = (size: number, unit: number) => Math.min(size, DG_CUT) * unit
// where a size's number sits: just past its bar's end. Over the line its baseline is there, and under it its top
const numberY = (line: number, size: number, up: boolean, unit: number) =>
  line + (up ? -1 : 1) * (DG_BAR_GAP + barLength(size, unit) + DG_VALUE_GAP)
// a number to two significant figures: 0.001, 1, 1,000
const sized = (v: number) => v.toLocaleString("en-US", { maximumSignificantDigits: 2 })
// the names inside the layers' and norms' boxes
const boxInk = (lit: boolean) =>
  cn("font-mono text-[10px] transition-colors duration-300", lit ? "fill-foreground" : "fill-muted-foreground")

type Spot = { x: number; y: number }

// the networks on one clock, so they all start at once and stay in step; every figure's controls drive it
function DepthFigures() {
  const ref = useRef<HTMLDivElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, DG_BEATS, DG_BEAT, { stops: DG_STOPS, margin: DG_SEEN })
  // the step on show; with reduced motion the finished figures, nothing lit
  const tick = reduce ? DG_TICKS : DG_STOPS.findLastIndex((beat) => beat <= shown)
  const live = !reduce && shown <= DG_BEATS
  return (
    <div ref={ref}>
      {FIGURES.map((figure) => (
        <Locator key={figure.name} name={figure.name}>
          <Figure caption={figure.summary} below>
            <svg viewBox={`0 0 ${DG_W} ${DG_TITLE_H}`} className="w-full select-none">
              <text
                x={DG_W / 2}
                y={DG_TITLE_H / 2 - 5}
                dy="0.35em"
                textAnchor="middle"
                className="fill-foreground font-mono text-[16px]"
              >
                {figure.title}
              </text>
            </svg>
            <div className="flex flex-col gap-6">
              {figure.networks.map((network) => (
                <DepthFlow key={String(network.normed)} {...network} tick={tick} live={live} />
              ))}
            </div>
            {controls}
          </Figure>
        </Locator>
      ))}
    </div>
  )
}

// one network's drawing, without its figure
function DepthFlow({
  gain,
  unit,
  normed,
  captions,
  tick,
  live,
}: Network & { tick: number; live: boolean }) {
  const now = (t: number) => live && tick === t
  const color = normed ? NORM : RAW
  // how far the bars and their numbers reach out from the line, either way: as far as the biggest size it shows,
  // which with normalization is 1
  const reach = DG_BAR_GAP + barLength(normed ? 1 : Math.max(gain ** DEPTH, 1), unit) + DG_VALUE_GAP + DG_VALUE_H
  // the line runs under the head, the name and calculation, and the highest number
  const line = DG_TOP + DG_HEAD + reach
  const caption = line + reach + DG_CAPTION_GAP
  // the bars' names, level with the numbers of a size of 1
  const row = DG_BAR_GAP + unit + DG_VALUE_GAP + DG_VALUE_H / 2
  // without normalization the sizes multiply at every layer they pass; with it, every norm sets them back to 1
  const activation = (k: number) => (normed ? 1 : gain ** k)
  const gradient = (k: number) => (normed ? 1 : gain ** (DEPTH - k))
  // the middle of a size's number, and of a layer's box and a norm's
  const numberAt = (k: number, size: number, up: boolean): Spot => ({
    x: dgx(k),
    y: numberY(line, size, up, unit) + ((up ? -1 : 1) * DG_VALUE_H) / 2,
  })
  const shift = normed ? (DG_BOX_W + DG_BOX_GAP) / 2 : 0
  const layerAt = (k: number): Spot => ({ x: dgx(k) - DG_PITCH / 2 - shift, y: line })
  const normAt = (k: number): Spot => ({ x: dgx(k) - DG_PITCH / 2 + shift, y: line })

  // the step's calculation, if it calculates: which layer, and whether forwards or back. Without normalization it
  // multiplies by the weights. With it, going forwards, the norm then wraps what the weights give, norm(…), taking it
  // back to 1; going back, it divides by the spread of what they gave before the weights multiply, which is what a
  // norm does to gradients: it doesn't normalize them
  const forwards = tick >= forwardAt(1) && tick <= forwardAt(DEPTH)
  const backwards = tick >= backwardAt(DEPTH) && tick <= backwardAt(1)
  const layer = forwards ? tick - forwardAt(1) + 1 : backwardAt(1) - tick + 1
  const coming = forwards ? activation(layer - 1) : gradient(layer)
  const going = forwards ? activation(layer) : gradient(layer - 1)
  const weights = { text: sized(gain), from: layerAt(layer) }
  // the spread a norm divides by is that of what its layer gives going forwards
  const spread = { text: sized(gain * activation(layer - 1)), from: normAt(layer) }
  const first = { text: sized(coming), from: numberAt(forwards ? layer - 1 : layer, coming, forwards) }
  const wraps = normed && forwards
  const terms = normed && backwards ? [first, spread, weights] : [first, weights]
  const ops = normed && backwards ? ["÷", "×"] : ["×"]

  // each size comes in its step, landing from the calculation, but for the input's activations, there from the start,
  // and the gradients from the loss, there from the first step back
  const activationAt = (k: number) => (k === 0 ? 0 : forwardAt(k))
  const gradientAt = (k: number) => backwardAt(Math.min(k + 1, DEPTH))
  const lands = landAt(terms.length, wraps)
  // a size is lit as it comes, and again as it goes into the next calculation
  const activationLit = (k: number) => now(activationAt(k)) || (k < DEPTH && now(forwardAt(k + 1)))
  const gradientLit = (k: number) => now(gradientAt(k)) || (k > 0 && now(backwardAt(k)))
  // the gradients' hatching; useId's punctuation isn't safe inside url(#…)
  const hatch = `dg-hatch-${useId().replace(/[^\w-]/g, "")}`

  return (
    <svg viewBox={`0 0 ${DG_W} ${caption + DG_BOTTOM}`} className="w-full select-none">
      <defs>
        <pattern
          id={hatch}
          width={DG_HATCH}
          height={DG_HATCH}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width={DG_HATCH} height={DG_HATCH} fill={color} fillOpacity={0.25} />
          <line x1={DG_HATCH / 4} x2={DG_HATCH / 4} y2={DG_HATCH} stroke={color} strokeWidth={DG_HATCH / 2} />
        </pattern>
      </defs>

      <text
        x={DG_W / 2}
        y={DG_TOP + DG_NAME_H / 2}
        dy="0.35em"
        textAnchor="middle"
        fill={color}
        className="font-mono text-[11px]"
      >
        {normed ? "with normalization" : "without normalization"}
      </text>
      <text x={DG_ROW_X} y={line - row} dy="0.35em" textAnchor="end" className={ink(live && !backwards)}>
        activations →
      </text>
      <text x={dgx(DEPTH) + DG_ROW_GAP} y={line + row} dy="0.35em" className={ink(live && backwards)}>
        ← gradients
      </text>
      <line x1={dgx(0)} x2={dgx(DEPTH)} y1={line} y2={line} className="stroke-foreground/25" />

      {/* each layer, with its norm beside it when there is one, centred between the bars on either side */}
      {POINTS.slice(1).map((k) => {
        // the layers light up as the network opens without normalization, and the norms as it opens with it; then
        // each in its steps forwards and back
        const used = now(forwardAt(k)) || now(backwardAt(k))
        return (
          <g key={k}>
            <FlowBox x={layerAt(k).x} line={line} name={`×${gain}`} lit={(!normed && now(0)) || used} />
            {normed && <FlowBox x={normAt(k).x} line={line} name="norm" lit={now(0) || used} />}
          </g>
        )
      })}

      {/* the activations flow forwards from the input, and the gradients back from the loss */}
      {POINTS.map((k) => (
        <g key={k}>
          <SizeBar
            x={dgx(k)}
            line={line}
            size={activation(k)}
            shown={tick >= activationAt(k)}
            up
            delay={k > 0 ? lands : 0}
            lands={k > 0}
            unit={unit}
            color={color}
            lit={activationLit(k)}
            live={live}
          />
          <SizeBar
            x={dgx(k)}
            line={line}
            size={gradient(k)}
            shown={tick >= gradientAt(k)}
            up={false}
            delay={k < DEPTH ? lands : 0}
            lands={k < DEPTH}
            unit={unit}
            color={color}
            texture={`url(#${hatch})`}
            lit={gradientLit(k)}
            live={live}
          />
        </g>
      ))}

      {/* over the diagram, so what's picked up out of it covers where it was */}
      {live && (forwards || backwards) && (
        <Calculation
          key={tick}
          y={DG_TOP + DG_NAME_H + DG_NAME_GAP + DG_CALC_H / 2}
          terms={terms}
          ops={ops}
          result={sized(wraps ? gain * coming : going)}
          norm={wraps ? { from: normAt(layer), result: sized(going) } : undefined}
          to={numberAt(forwards ? layer : layer - 1, going, forwards)}
        />
      )}

      <text x={DG_W / 2} y={caption} textAnchor="middle" className={CAPTION}>
        {captions[tick]}
      </text>
    </svg>
  )
}

// a calculating step's calculation, under the network's name: the numbers it takes fly up out of the diagram one after
// another, the size they give shows, and a copy of it flies back down to its place. With `norm`, the norm takes that
// size first: it flies up from its box as the calculation makes room, and wraps it, norm(…). The size the norm gives
// takes the first one's place, and it's the one that goes down
function Calculation({
  y,
  terms,
  ops,
  result,
  norm,
  to,
}: {
  y: number // the calculation's middle
  terms: { text: string; from: Spot }[] // the numbers it takes, each from the middle of where it is in the diagram
  ops: string[] // the signs between them
  result: string
  norm?: { from: Spot; result: string } // the middle of the norm's box, and the size the norm gives
  to: Spot // the middle of where the size it gives has its number
}) {
  const parts = [...terms.flatMap((t, i) => (i === 0 ? [t.text] : [ops[i - 1], t.text])), "=", result]
  const last = parts.length - 1
  const sum = parts.slice(0, last - 1).join(" ")
  // the line, 1 × 0.1 = 0.1, and the line it becomes with a norm, norm(1 × 0.1) = 1, each centred over the figure:
  // the x of a character along one, and where each part starts on the first, the parts a space apart
  const line = parts.join(" ")
  const wrapped = norm ? `norm(${sum}) = ${norm.result}` : line
  const x = (chars: number, along: string) => DG_W / 2 + (chars - along.length / 2) * DG_CALC_CHAR
  const middle = (chars: number, text: string, along: string): Spot => ({ x: x(chars + text.length / 2, along), y })
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((n, p) => n + p.length + 1, 0))
  // on the wrapped line the sum starts after "norm(", and = and the size after ")" as well
  const open = norm ? "norm(".length : 0
  const close = norm ? ")".length : 0
  const given = norm ? norm.result : result // the size that goes down
  const n = terms.length
  const write = (chars: number, along: string, text: string) => (
    <text x={x(chars, along)} y={y} dy="0.35em" className="fill-foreground font-mono text-[12px]">
      {text}
    </text>
  )
  // with a norm, the sum and = slide along to their places on the wrapped line as the norm flies up
  const slide = (was: number, becomes: number) => ({
    initial: { x: 0 },
    animate: { x: x(becomes, wrapped) - x(was, line) },
    transition: { duration: DG_FLY, ease: EASE, delay: wrapAt(n) + DG_LIFT },
  })
  return (
    <g>
      {/* = and the size they give show once the last number has landed; with a norm, that size fades as the norm
          lands */}
      <motion.g {...slide(starts[last - 1], starts[last - 1] + open + close)}>
        <motion.g
          initial={{ opacity: 0, y: RISE }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...FADE, delay: resultAt(n) }}
        >
          {write(starts[last - 1], line, "=")}
          <motion.g
            initial={{ opacity: 1 }}
            animate={{ opacity: norm ? 0 : 1 }}
            transition={{ ...FADE, delay: wrapAt(n) + DG_MOVE }}
          >
            {write(starts[last], line, result)}
          </motion.g>
        </motion.g>
      </motion.g>
      <motion.g {...slide(0, open)}>
        {/* each sign shows as the number after it sets off */}
        {ops.map((_, i) => (
          <motion.g
            key={i}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ ...FADE, delay: (i + 1) * DG_TERM_GAP }}
          >
            {write(starts[2 * i + 1], line, parts[2 * i + 1])}
          </motion.g>
        ))}
        {terms.map((t, i) => (
          <Flyer key={i} text={t.text} from={t.from} to={middle(starts[2 * i], t.text, line)} at={i * DG_TERM_GAP} />
        ))}
      </motion.g>
      {norm && (
        <>
          {/* as the norm lands, its brackets close round the sum, and the size it gives rises in */}
          <motion.g
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ ...FADE, delay: wrapAt(n) + DG_MOVE }}
          >
            {write(open - 1, wrapped, "(")}
            {write(open + sum.length, wrapped, ")")}
          </motion.g>
          <motion.g
            initial={{ opacity: 0, y: RISE }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...FADE, delay: normedAt(n) }}
          >
            {write(starts[last] + open + close, wrapped, norm.result)}
          </motion.g>
          <Flyer text="norm" from={norm.from} to={middle(0, "norm", wrapped)} at={wrapAt(n)} />
        </>
      )}
      {/* a copy of the size it gives goes back down, and fades as the number it lands on fades in */}
      <Flyer
        text={given}
        from={middle(starts[last] + open + close, given, wrapped)}
        to={to}
        at={downAt(n, norm !== undefined)}
        fades
      />
    </g>
  )
}

// a number on the move. First it's ringed where it starts and grows a little, so it's clear it's the one about to
// move; then it flies to where it's going, settling back to its size, and its ring fades once it lands. With `fades`,
// the number fades too, as the one it lands on takes its place
function Flyer({
  text,
  from,
  to,
  at,
  fades = false,
}: {
  text: string
  from: { x: number; y: number } // the middle of where it starts
  to: { x: number; y: number } // and of where it lands
  at: number // seconds into the step it's picked up
  fades?: boolean
}) {
  const [dx, dy] = [from.x - to.x, from.y - to.y]
  // held while it's picked up, then flown
  const move = { duration: DG_MOVE, times: [0, DG_LIFT / DG_MOVE, 1], ease: EASE, delay: at }
  // there from the start, and gone a moment after landing
  const shown = {
    duration: DG_MOVE + FADE.duration,
    times: [0, 0.05, DG_MOVE / (DG_MOVE + FADE.duration), 1],
    delay: at,
  }
  const width = text.length * DG_CALC_CHAR + 2 * DG_RING_PAD
  return (
    <motion.g
      initial={{ x: dx, y: dy, scale: 1, opacity: 0 }}
      animate={{ x: [dx, dx, 0], y: [dy, dy, 0], scale: [1, DG_LIFT_SCALE, 1], opacity: fades ? [0, 1, 1, 0] : 1 }}
      transition={{ x: move, y: move, scale: move, opacity: fades ? shown : { duration: 0.1, delay: at } }}
    >
      <motion.rect
        x={to.x - width / 2}
        y={to.y - DG_RING_H / 2}
        width={width}
        height={DG_RING_H}
        rx={5}
        className="fill-card stroke-foreground"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={shown}
      />
      <text x={to.x} y={to.y} dy="0.35em" textAnchor="middle" className="fill-foreground font-mono text-[12px]">
        {text}
      </text>
    </motion.g>
  )
}

// a layer's box on the network's line, or a norm's
function FlowBox({ x, line, name, lit }: { x: number; line: number; name: string; lit: boolean }) {
  return (
    <g>
      <rect
        x={x - DG_BOX_W / 2}
        y={line - DG_BOX_H / 2}
        width={DG_BOX_W}
        height={DG_BOX_H}
        rx={4}
        className={cn(wire(lit), "fill-card")}
      />
      <text x={x} y={line} dy="0.35em" textAnchor="middle" className={boxInk(lit)}>
        {name}
      </text>
    </g>
  )
}

// the size of the activations or of the gradients at one point of the network: a bar out from its line, and its number
function SizeBar({
  x,
  line,
  size,
  shown,
  up,
  delay,
  lands,
  unit,
  color,
  texture,
  lit,
  live,
}: {
  x: number
  line: number
  size: number
  shown: boolean
  up: boolean // activations stand on the line, and gradients hang under it
  delay: number
  lands: boolean // its number lands from the calculation, so fades in where it is rather than rising in
  unit: number
  color: string
  texture?: string // a pattern to fill the bar with, outlined in its colour, in place of the plain colour
  lit: boolean
  live: boolean
}) {
  const away = up ? -1 : 1 // which way the bar runs from the line
  const cut = size > DG_CUT
  const length = shown ? barLength(size, unit) : 0
  const start = line + away * DG_BAR_GAP
  const end = start + away * length
  const gap = start + away * (DG_CUT * unit - DG_BREAK) // where a cut bar's break sits
  return (
    <g>
      <motion.rect
        x={x - DG_BAR_W / 2}
        width={DG_BAR_W}
        rx={2}
        fill={texture ?? color}
        stroke={texture && color}
        initial={false}
        animate={{ attrY: Math.min(start, end), height: length }}
        transition={{ ...MOVE, delay: shown ? delay : 0 }}
      />
      {shown && cut && (
        <motion.line
          x1={x - DG_BAR_W / 2 - 1}
          x2={x + DG_BAR_W / 2 + 1}
          y1={gap + DG_BREAK_TILT}
          y2={gap - DG_BREAK_TILT}
          strokeWidth={2.5}
          className="stroke-card"
          initial={live ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ ...FADE, delay: delay + MOVE.duration / 2 }}
        />
      )}
      {shown && (
        <motion.g
          initial={live ? { opacity: 0, y: lands ? 0 : RISE } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...FADE, delay }}
        >
          <text
            x={x}
            y={numberY(line, size, up, unit)}
            dy={up ? undefined : "0.75em"}
            textAnchor="middle"
            className={ink(lit)}
          >
            {sized(size)}
          </text>
        </motion.g>
      )}
    </g>
  )
}

// ---- why normalize, the loss landscape: gradient descent down a narrow valley, and down a rounder bowl ----

// each landscape is the bowl ½(a·u² + b·v²), where a and b are how sharply it curves along u and along v
type Land = { a: number; b: number }
const VALLEY: Land = { a: 0.25, b: 4 } // 16 times sharper across the valley than along it
const BOWL: Land = { a: 0.6, b: 1.5 } // only 2.5 times
const LANDS = [
  { land: VALLEY, name: "without normalization: a narrow valley", color: RAW },
  { land: BOWL, name: "with normalization: a rounder bowl", color: NORM },
]
const LV_START = { u: -4.2, v: 0.6 } // where both descents begin
const LV_STEPS = 40 // the most steps either takes
const LV_THERE = 0.1 // this close to the bottom counts as there
const LV_GONE = 12 // this far from it, the descent has diverged
const LV_CONTOURS = [1.1, 2.2, 3.3, 4.4] // half the width of each contour line, along u
// viewBox units: the two landscapes side by side, at the same scale along u and along v
const LV_W = 640
const LV_PANEL_W = 296
const LV_PANEL_H = 170
const LV_PANELS = [16, 328] // each panel's left edge
const LV_TOP = 22 // the panels' top edge; their names sit just above it
const LV_UNIT = 27 // viewBox units per unit of u or v
const LV_RESULT = LV_TOP + LV_PANEL_H + 20 // what each descent did, under its panel
const LV_CAPTION = LV_RESULT + 26 // what the rings mean, under both
const LV_H = LV_CAPTION + 10
const LV_TICK = 0.15 // seconds between one step of the descents and the next, once played
const LV_DOT = 2.2
const LV_CROSS = 4 // half the size of the cross marking each bottom

// gradient descent from LV_START, a point per step, until it reaches the bottom, flies off or runs out of steps
function descend({ a, b }: Land, rate: number) {
  const points = [LV_START]
  for (let step = 1; step <= LV_STEPS; step++) {
    const { u, v } = points[step - 1]
    // the gradient of ½(a·u² + b·v²) is (a·u, b·v)
    points.push({ u: u - rate * a * u, v: v - rate * b * v })
    const off = Math.hypot(points[step].u, points[step].v)
    if (off < LV_THERE) return { points, result: `reaches the bottom in ${step} steps` }
    if (off > LV_GONE) return { points, result: "diverges: every step overshoots further" }
  }
  const { u, v } = points[LV_STEPS]
  return { points, result: `still ${Math.hypot(u, v).toFixed(1)} from the bottom after ${LV_STEPS} steps` }
}

function LossValleys() {
  // ids for the panels' clip paths; useId's punctuation isn't safe inside url(#…)
  const uid = useId().replace(/[^\w-]/g, "")
  const reduce = useReducedMotion()
  const [rate, setRate] = useState(0.49)
  // how many steps of the descents show: all of them until played, then from none, one more every LV_TICK. Dragging
  // the learning rate shows them whole again, and with reduced motion they always are
  const [drawn, setDrawn] = useState(LV_STEPS)
  const [playing, setPlaying] = useState(false)
  const descents = LANDS.map(({ land }) => descend(land, rate))
  const longest = Math.max(...descents.map(({ points }) => points.length - 1))
  const steps = reduce ? longest : Math.min(drawn, longest)
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setDrawn((n) => n + 1), LV_TICK * 1000)
    return () => clearInterval(id)
  }, [playing])
  // once both have finished, stop
  useEffect(() => {
    if (playing && drawn >= longest) setPlaying(false)
  }, [playing, drawn, longest])
  // replay from the start, unless paused partway; pause if playing
  const toggle = () => {
    if (!playing && drawn >= longest) setDrawn(0)
    setPlaying(!playing)
  }

  return (
    <Figure
      caption={<Hint>drag the learning rate or press play: past 0.5 the valley diverges, but the bowl doesn't</Hint>}
    >
      <svg viewBox={`0 0 ${LV_W} ${LV_H}`} className="w-full select-none">
        {LANDS.map(({ name, color, land }, i) => {
          const left = LV_PANELS[i]
          const [cx, cy] = [left + LV_PANEL_W / 2, LV_TOP + LV_PANEL_H / 2]
          const { points, result } = descents[i]
          const xy = points.slice(0, steps + 1).map(({ u, v }) => [cx + u * LV_UNIT, cy - v * LV_UNIT])
          const frame = { x: left, y: LV_TOP, width: LV_PANEL_W, height: LV_PANEL_H, rx: 8 }
          return (
            <g key={name}>
              <text x={cx} y={LV_TOP - 8} textAnchor="middle" fill={color} className="font-mono text-[11px]">
                {name}
              </text>
              <clipPath id={`${uid}-${i}`}>
                <rect {...frame} />
              </clipPath>
              <rect {...frame} fill="none" className="stroke-foreground/10" />
              {/* the contour lines, and the path down them, cut off where a diverging path leaves the panel */}
              <g clipPath={`url(#${uid}-${i})`}>
                {LV_CONTOURS.map((w) => (
                  <ellipse
                    key={w}
                    cx={cx}
                    cy={cy}
                    rx={w * LV_UNIT}
                    ry={w * Math.sqrt(land.a / land.b) * LV_UNIT}
                    fill="none"
                    className="stroke-foreground/15"
                  />
                ))}
                <polyline points={xy.join(" ")} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
                {xy.map(([x, y], k) => (
                  <circle key={k} cx={x} cy={y} r={LV_DOT} fill={color} />
                ))}
              </g>
              <path
                d={`M${cx - LV_CROSS},${cy} H${cx + LV_CROSS} M${cx},${cy - LV_CROSS} V${cy + LV_CROSS}`}
                strokeWidth={1.5}
                className="stroke-foreground"
              />
              {/* what the descent did, once it's done */}
              {steps >= points.length - 1 && (
                <text x={cx} y={LV_RESULT} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
                  {result}
                </text>
              )}
            </g>
          )
        })}
        <text x={LV_W / 2} y={LV_CAPTION} textAnchor="middle" className={CAPTION}>
          each ring is a level of loss: the bigger the ring, the higher the loss
        </text>
      </svg>
      {!reduce && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "pause" : "play"}
            className="flex size-8 items-center justify-center rounded-full border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </button>
        </div>
      )}
      <Slider
        value={rate}
        onChange={(v) => {
          setRate(v)
          setPlaying(false)
          setDrawn(LV_STEPS)
        }}
        label="learning rate"
        min={0.05}
        max={1.2}
        step={0.01}
        format={(v) => v.toFixed(2)}
        color="var(--foreground)"
      />
    </Figure>
  )
}

// ---- why normalize, features: age and income without and with normalization, and each one's gradient share ----

// six people's ages and incomes
const AGES = [24, 31, 38, 45, 53, 62]
const INCOMES = [140_000, 260_000, 330_000, 470_000, 520_000, 690_000]
const FEATURES = [
  { name: "age", raw: AGES, norm: normalize(AGES) },
  { name: "income", raw: INCOMES, norm: normalize(INCOMES) },
]
// what a model learns to predict from them, which here depends on both equally; its mean, 0, is the model's first guess
const TARGET = AGES.map((_, i) => (FEATURES[0].norm[i] + FEATURES[1].norm[i]) / 2)
// each weight's share of the first gradient step: the gradient on a weight is the error times its feature, averaged
const gradientShares = (columns: number[][]) => {
  const pulls = columns.map((xs) => Math.abs(mean(xs.map((x, i) => x * TARGET[i]))))
  return pulls.map((p) => p / (pulls[0] + pulls[1]))
}
// a share as a percentage: 0.007%, 99.99%, 50%
const percent = (share: number) =>
  `${share < 0.01 ? (share * 100).toPrecision(1) : Math.round(share * 10_000) / 100}%`
// the two columns, each with one axis for both features, and the ticks that show its dots and then its shares
type Scale = {
  name: string
  color: string
  pick: "raw" | "norm"
  lo: number
  hi: number
  ticks: number[]
  label: (v: number) => string
  dots: number
  bars: number
}
const SCALES: Scale[] = [
  {
    name: "without normalization",
    color: RAW,
    pick: "raw",
    lo: 0,
    hi: 1_000_000,
    ticks: [0, 500_000, 1_000_000],
    label: (v) => v.toLocaleString("en-US"),
    dots: 0,
    bars: 1,
  },
  {
    name: "with normalization",
    color: NORM,
    pick: "norm",
    lo: -2,
    hi: 2,
    ticks: [-2, 0, 2],
    label: fmt,
    dots: 2,
    bars: 3,
  },
]
const SHARES = SCALES.map((s) => gradientShares(FEATURES.map((f) => f[s.pick])))
const FS_TICKS = 3
const FS_STEP = 2.4
const FS_CAPTIONS = [
  "age runs 0–100 and income 0–1,000,000: on the same scale, all six ages sit at 0",
  "so income gets almost all of the gradient, and age's weight barely learns",
  "with normalization, each feature is centred on 0 with a spread of 1",
  "now age and income get an even share of the gradient",
]

// viewBox units: the features' names on the left, then a column without normalization and one with it
const FS_W = 640
const FS_H = 220
const FS_NAME_X = 84 // the rows' names end here
const FS_COLS = [100, 400] // each column's left edge
const FS_COL_W = 220
const FS_HEAD = 14 // the columns' names
const FS_DOTS = [40, 66] // age's row of dots, then income's
const FS_DOT_R = 4.5
const FS_AXIS = 88 // the numbers along each column's axis
const FS_ZERO = [30, 76] // each column's line at 0 runs from over age's row down to over the axis's numbers
const FS_SHARE_HEAD = 120 // "share of the gradient", over each column's bars
const FS_BARS = [132, 156] // the top of age's bar, then income's
const FS_BAR_H = 14
const FS_BAR_MAX = 170 // the length of a 100% share
const FS_SHARE_GAP = 8 // between a bar's end and its share
const FS_CAPTION = 206
const FS_LAG = 0.06 // seconds between one dot setting off for its normalized place and the next
const FS_ROW_LAG = 0.15 // and between the two features' rows

// where a value sits along a column's axis
const fsx = (c: number, v: number) => FS_COLS[c] + ((v - SCALES[c].lo) / (SCALES[c].hi - SCALES[c].lo)) * FS_COL_W

function FeatureScales() {
  const ref = useRef<SVGSVGElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, FS_TICKS, FS_STEP)
  // the tick on show; with reduced motion the finished figure, nothing lit
  const tick = reduce ? FS_TICKS : Math.min(shown, FS_TICKS)
  const live = !reduce && shown <= FS_TICKS
  const rise = (on: boolean) => ({ opacity: on ? 1 : 0, y: on ? 0 : RISE })

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${FS_W} ${FS_H}`} className="w-full select-none">
        {/* the features' names, once for the dots and once for the shares */}
        {FEATURES.map((f, r) => (
          <g key={f.name} className="fill-muted-foreground font-mono text-[11px]">
            <text x={FS_NAME_X} y={FS_DOTS[r]} dy="0.35em" textAnchor="end">
              {f.name}
            </text>
            <text x={FS_NAME_X} y={FS_BARS[r] + FS_BAR_H / 2} dy="0.35em" textAnchor="end">
              {f.name}
            </text>
          </g>
        ))}

        {SCALES.map((s, c) => {
          const left = FS_COLS[c]
          const at = (v: number) => left + ((v - s.lo) / (s.hi - s.lo)) * FS_COL_W
          return (
            <g key={s.name}>
              <text x={left + FS_COL_W / 2} y={FS_HEAD} textAnchor="middle" fill={s.color} className="font-mono text-[11px]">
                {s.name}
              </text>
              <line x1={at(0)} x2={at(0)} y1={FS_ZERO[0]} y2={FS_ZERO[1]} className="stroke-foreground/25" />
              {/* both features along the column's one axis; with normalization, each dot moves over from where it sat
                  without it */}
              {FEATURES.map((f, r) => (
                <g key={f.name}>
                  <line x1={left} x2={left + FS_COL_W} y1={FS_DOTS[r]} y2={FS_DOTS[r]} className={wire(live && tick === s.dots)} />
                  {f[s.pick].map((v, i) => {
                    const on = tick >= s.dots
                    const delay = on && c > 0 ? r * FS_ROW_LAG + i * FS_LAG : 0
                    return (
                      <motion.circle
                        key={i}
                        cy={FS_DOTS[r]}
                        r={FS_DOT_R}
                        fill={s.color}
                        fillOpacity={0.85}
                        strokeWidth={1.5}
                        className="stroke-background"
                        initial={false}
                        animate={{
                          cx: on || c === 0 ? at(v) : fsx(0, f.raw[i]),
                          y: on || c > 0 ? 0 : RISE,
                          opacity: on ? 1 : 0,
                        }}
                        transition={{ ...(c > 0 ? MOVE : FADE), delay, opacity: { duration: FADE.duration / 2, delay } }}
                      />
                    )
                  })}
                </g>
              ))}
              {s.ticks.map((v) => (
                <text key={v} x={at(v)} y={FS_AXIS} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                  {s.label(v)}
                </text>
              ))}

              <text x={left} y={FS_SHARE_HEAD} className="fill-muted-foreground font-mono text-[11px]">
                share of the gradient
              </text>
              {/* with normalization, each bar slides over from its share without it, taking its new length */}
              {SHARES[c].map((share, r) => {
                const on = tick >= s.bars
                const from = c > 0 ? { attrX: FS_COLS[0], width: SHARES[0][r] * FS_BAR_MAX } : { attrX: left, width: 0 }
                return (
                <g key={r}>
                  <motion.rect
                    y={FS_BARS[r]}
                    height={FS_BAR_H}
                    rx={3}
                    initial={false}
                    animate={on ? { attrX: left, width: share * FS_BAR_MAX, opacity: 1 } : { ...from, opacity: c > 0 ? 0 : 1 }}
                    transition={{ ...MOVE, opacity: { duration: FADE.duration / 2 } }}
                    fill={s.color}
                    fillOpacity={0.85}
                  />
                  <motion.g
                    initial={false}
                    animate={rise(on)}
                    transition={{ ...FADE, delay: on && c > 0 ? MOVE.duration : 0 }}
                  >
                    <text
                      x={left + share * FS_BAR_MAX + FS_SHARE_GAP}
                      y={FS_BARS[r] + FS_BAR_H / 2}
                      dy="0.35em"
                      className={ink(live && tick === s.bars)}
                    >
                      {percent(share)}
                    </text>
                  </motion.g>
                </g>
                )
              })}
            </g>
          )
        })}

        <text x={FS_W / 2} y={FS_CAPTION} textAnchor="middle" className={CAPTION}>
          {FS_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- why normalize, saturation: inputs to 8 neurons, through sigmoid and through ReLU, raw and then normalized ----

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
// one example's inputs to 8 neurons, all far below 0
const PRE = [-7.4, -6.9, -6.5, -6.1, -5.8, -5.2, -4.9, -4.4]
const PRE_NORM = normalize(PRE)
// each function: how tall its plot is, the most its slope can be, and where it's flat. Past |x| = 4 sigmoid's slope is
// under 0.02, as in the sigmoid note
const FUNCTIONS = [
  {
    name: "sigmoid",
    f: sigmoid,
    slope: (x: number) => sigmoid(x) * (1 - sigmoid(x)),
    top: 1,
    best: 0.25,
    flat: [
      [-8, -4],
      [4, 8],
    ],
    flatName: "flat",
  },
  {
    name: "ReLU",
    f: (x: number) => Math.max(x, 0),
    slope: (x: number) => (x > 0 ? 1 : 0),
    top: 8,
    best: 1,
    flat: [[-8, 0]],
    flatName: "outputs 0",
  },
]
const DN_TICKS = 2
const DN_STEP = 2.4
const DN_CAPTIONS = [
  "inputs to 8 neurons, far below 0: sigmoid is flat there, and ReLU outputs 0",
  "their slopes are about 0, so almost no gradient flows back and they stop learning",
  "normalized, the inputs centre on 0, where the slopes are big enough to learn",
]

// viewBox units: whether the inputs are normalized yet, over the two functions side by side, each plotted from −DN_X
// to DN_X, with each input's slope under it
const DN_W = 640
const DN_H = 302
const DN_TITLE = 12 // the middle of "without normalization", or "with normalization"
const DN_PLOTS = [40, 350] // each plot's left edge
const DN_PLOT_W = 250
const DN_TOP = 56 // the plots' top edge; their names sit above it
const DN_BOTTOM = 182
const DN_X = 8
const DN_X_TICKS = [-8, -4, 0, 4, 8]
const DN_SAMPLES = 160 // the curves are drawn through this many steps
const DN_DOT = 4.5
const DN_TICK_Y = DN_BOTTOM + 14 // the inputs' numbers
// each input's slope is a bar under it, standing on this line and DN_SLOPE_H tall at the most it can be; behind the
// bars, the function's slope at every input, which falls to about 0 out where the function is flat
const DN_SLOPE_BASE = 242
const DN_SLOPE_H = 28
const DN_SLOPE_W = 4 // thin enough that the bars of neighbouring inputs don't overlap
const DN_SLOPE_Y = 260 // each plot's average slope, under its bars
const DN_CAPTION = 292

function DeadNeurons() {
  const ref = useRef<SVGSVGElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, DN_TICKS, DN_STEP)
  // the tick on show; with reduced motion the finished figure, nothing lit
  const tick = reduce ? DN_TICKS : Math.min(shown, DN_TICKS)
  const live = !reduce && shown <= DN_TICKS
  const done = tick === DN_TICKS
  const sloped = tick >= 1
  const xs = done ? PRE_NORM : PRE

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${DN_W} ${DN_H}`} className="w-full select-none">
        {/* pink without normalization, rising in again blue with it once the inputs are normalized */}
        <motion.g
          key={done ? "with" : "without"}
          initial={live ? { opacity: 0, y: RISE } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={FADE}
        >
          <text
            x={DN_W / 2}
            y={DN_TITLE}
            dy="0.35em"
            textAnchor="middle"
            fill={done ? NORM : RAW}
            className="font-mono text-[11px]"
          >
            {done ? "with normalization" : "without normalization"}
          </text>
        </motion.g>
        {FUNCTIONS.map((fn, p) => {
          const left = DN_PLOTS[p]
          const kx = DN_PLOT_W / (2 * DN_X) // viewBox units per unit of input
          const ky = (DN_BOTTOM - DN_TOP) / fn.top // and per unit of output
          const px = (x: number) => left + (x + DN_X) * kx
          const py = (y: number) => DN_BOTTOM - y * ky
          // how tall a slope's bar is
          const sy = (x: number) => (fn.slope(x) / fn.best) * DN_SLOPE_H
          const samples = Array.from({ length: DN_SAMPLES + 1 }, (_, i) => -DN_X + (i * 2 * DN_X) / DN_SAMPLES)
          const curve = samples.map((x, i) => `${i ? "L" : "M"}${px(x)},${py(fn.f(x))}`).join("")
          const slopes = samples.map((x, i) => `${i ? "L" : "M"}${px(x)},${DN_SLOPE_BASE - sy(x)}`).join("")
          return (
            <g key={fn.name}>
              <text x={left + DN_PLOT_W / 2} y={DN_TOP - 12} textAnchor="middle" className="fill-foreground font-mono text-[12px]">
                {fn.name}
              </text>
              {fn.flat.map(([a, b]) => (
                <g key={a}>
                  <rect x={px(a)} y={DN_TOP} width={px(b) - px(a)} height={DN_BOTTOM - DN_TOP} className="fill-foreground/5" />
                  <text
                    x={(px(a) + px(b)) / 2}
                    y={DN_TOP + 14}
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono text-[10px]"
                  >
                    {fn.flatName}
                  </text>
                </g>
              ))}
              <line x1={left} x2={left + DN_PLOT_W} y1={py(0)} y2={py(0)} className="stroke-white/15" />
              <line x1={px(0)} x2={px(0)} y1={DN_TOP} y2={DN_BOTTOM} className="stroke-white/15" />
              {DN_X_TICKS.map((x) => (
                <text key={x} x={px(x)} y={DN_TICK_Y} textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                  {fmt(x)}
                </text>
              ))}
              <path d={curve} fill="none" strokeWidth={2} className="stroke-foreground" />
              <motion.path
                d={slopes}
                fill="none"
                strokeWidth={1.5}
                className="stroke-foreground/25"
                initial={false}
                animate={{ opacity: sloped ? 1 : 0 }}
                transition={FADE}
              />

              {xs.map((x, i) => {
                const [cx, cy] = [px(x), py(fn.f(x))]
                // under the plot, a bar for the slope at this input, right under it, empty until the slopes are shown
                const h = sloped ? sy(x) : 0
                return (
                  <g key={i}>
                    <motion.line
                      y1={py(0)}
                      initial={false}
                      animate={{ x1: cx, x2: cx, y2: cy }}
                      transition={MOVE}
                      strokeDasharray="3 4"
                      strokeOpacity={0.6}
                      style={{ stroke: done ? NORM : RAW }}
                      className="transition-[stroke] duration-500"
                    />
                    <motion.circle
                      r={DN_DOT}
                      initial={false}
                      animate={{ cx, cy }}
                      transition={MOVE}
                      strokeWidth={2}
                      style={{ fill: done ? NORM : RAW }}
                      className="stroke-background transition-[fill] duration-500"
                    />
                    <motion.rect
                      width={DN_SLOPE_W}
                      rx={1}
                      initial={false}
                      animate={{ attrX: cx - DN_SLOPE_W / 2, attrY: DN_SLOPE_BASE - h, height: h }}
                      transition={MOVE}
                      className={cn(
                        "transition-colors duration-300",
                        live && sloped ? "fill-foreground/80" : "fill-muted-foreground/60",
                      )}
                    />
                  </g>
                )
              })}
              <line x1={left} x2={left + DN_PLOT_W} y1={DN_SLOPE_BASE} y2={DN_SLOPE_BASE} className="stroke-foreground/25" />

              {/* the average slope, rising in again once the inputs are normalized */}
              <motion.g
                key={done ? "normalized" : "raw"}
                initial={live ? { opacity: 0, y: RISE } : false}
                animate={{ opacity: sloped ? 1 : 0, y: sloped ? 0 : RISE }}
                transition={FADE}
              >
                <text x={left + DN_PLOT_W / 2} y={DN_SLOPE_Y} textAnchor="middle" className={ink(live && sloped)}>
                  average slope {sized(mean(xs.map(fn.slope)))}, at most {fn.best}
                </text>
              </motion.g>
            </g>
          )
        })}

        <text x={DN_W / 2} y={DN_CAPTION} textAnchor="middle" className={CAPTION}>
          {DN_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- why normalize, the effective learning rate: a normalized layer's weights w, through steps of gradient descent ----

// each step pushes w at right angles to itself, by 1/|w|: the gradient shrinks as w grows
const SS_STEPS = 6
const SS_START = (15 * Math.PI) / 180 // the first w's direction
// w's tip after each step, in units of weight, and how many degrees that step turned it
type Tip = { x: number; y: number; turn: number }
const TIPS = Array.from({ length: SS_STEPS }).reduce<Tip[]>(
  (tips) => {
    const { x, y } = tips.at(-1)!
    const r = Math.hypot(x, y)
    const push = 1 / r
    // anticlockwise, at right angles to w
    return [...tips, { x: x - (y / r) * push, y: y + (x / r) * push, turn: (Math.atan(push / r) * 180) / Math.PI }]
  },
  [{ x: Math.cos(SS_START), y: Math.sin(SS_START), turn: 0 }],
)
const deg = (t: number) => `${Math.round(t)}°`
// w alone, then its first push, then a tick per step, which shows that step's turn and the next push
const SS_TICKS = SS_STEPS + 1
const SS_STEP = 1.6
const SS_CAPTIONS = [
  "only the direction of w matters to a normalized layer: 2w gives the same output",
  "so a gradient step always pushes w sideways, at right angles to it",
  `that turns w by ${deg(TIPS[1].turn)}, and makes it longer too`,
  `a longer w gets a shorter push, and turns less for it: ${deg(TIPS[2].turn)}`,
  ...TIPS.slice(3, SS_STEPS).map((t) => `the learning rate is the same, but this step turns w only ${deg(t.turn)}`),
  `same learning rate throughout, yet the turns shrank from ${deg(TIPS[1].turn)} to ${deg(TIPS[SS_STEPS].turn)}`,
]

// viewBox units: w's plane on the left, and a bar per step on the right
const SS_W = 640
const SS_H = 282
const SS_UNIT = 72 // viewBox units per unit of weight
const SS_OX = 164 // where every w starts
const SS_OY = 220
const SS_ORIGIN_R = 3
const SS_HEAD = 7 // the length of an arrowhead's sides
const SS_LABEL = 13 // how far past w's tip its name sits
const SS_TWICE_GAP = 22 // the dashed line out to 2w starts this far past w's tip, clear of its name
const SS_TWICE_R = 3.5
const SS_TWICE_LABEL = 12 // how far above 2w its label sits
const SS_BARS_X = 372 // the first bar's left edge
const SS_BAR_W = 26
const SS_BAR_GAP = 14
const SS_BARS_END = SS_BARS_X + SS_STEPS * (SS_BAR_W + SS_BAR_GAP) - SS_BAR_GAP
const SS_BASE_OVER = 6 // how far the bars' baselines run past the first and last bars
const SS_RATE_NAME = 40 // the learning rate's row: its name, then bars all SS_RATE_H tall, standing on SS_RATE_BASE
const SS_RATE_BASE = 70
const SS_RATE_H = 14
const SS_TURN_NAME = 110 // the turns' row: its name, then bars SS_DEG tall per degree, standing on SS_TURN_BASE
const SS_TURN_BASE = 232
const SS_DEG = 2
const SS_CAPTION = 270

const ssx = (x: number) => SS_OX + x * SS_UNIT
const ssy = (y: number) => SS_OY - y * SS_UNIT
// an arrow with an open head, drawn as one path so that motion can morph one arrow into the next
const arrowPath = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1)
  const side = (s: number) => `${x2 - SS_HEAD * Math.cos(a + s)},${y2 - SS_HEAD * Math.sin(a + s)}`
  return `M${x1},${y1} L${x2},${y2} M${side(-0.5)} L${x2},${y2} L${side(0.5)}`
}

function ShrinkingSteps() {
  const ref = useRef<SVGSVGElement>(null)
  const { shown, reduce, controls } = useStepLoop(ref, SS_TICKS, SS_STEP)
  // the tick on show; with reduced motion the finished figure, nothing lit
  const tick = reduce ? SS_TICKS : Math.min(shown, SS_TICKS)
  const live = !reduce && shown <= SS_TICKS
  // the steps taken so far, and w where they leave it
  const taken = Math.max(tick - 1, 0)
  const w = TIPS[taken]
  // the next push shows from the second tick until the last step is taken
  const next = tick >= 1 && taken < SS_STEPS ? TIPS[taken + 1] : null
  // w's name sits just past its tip, along the same line
  const beyond = 1 + SS_LABEL / (Math.hypot(w.x, w.y) * SS_UNIT)
  const first = TIPS[0]
  const gap = 1 + SS_TWICE_GAP / SS_UNIT

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${SS_W} ${SS_H}`} className="w-full select-none">
        {/* the steps already taken: each earlier w, and the push that moved it on, faint */}
        {TIPS.slice(0, taken).map((t, j) => (
          <g key={j} className="stroke-muted-foreground/40">
            <line x1={ssx(0)} y1={ssy(0)} x2={ssx(t.x)} y2={ssy(t.y)} strokeWidth={1.25} />
            <line x1={ssx(t.x)} y1={ssy(t.y)} x2={ssx(TIPS[j + 1].x)} y2={ssy(TIPS[j + 1].y)} strokeDasharray="3 3" />
          </g>
        ))}

        {/* at first: twice w, along the same line, gives the same output */}
        <motion.g initial={false} animate={{ opacity: tick === 0 ? 1 : 0 }} transition={FADE}>
          <line
            x1={ssx(first.x * gap)}
            y1={ssy(first.y * gap)}
            x2={ssx(2 * first.x)}
            y2={ssy(2 * first.y)}
            strokeDasharray="3 4"
            className="stroke-muted-foreground"
          />
          <circle cx={ssx(2 * first.x)} cy={ssy(2 * first.y)} r={SS_TWICE_R} fill={WEIGHT} />
          <text
            x={ssx(2 * first.x)}
            y={ssy(2 * first.y) - SS_TWICE_LABEL}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[11px]"
          >
            2w, same output
          </text>
        </motion.g>

        {/* the next push, a gradient step at right angles to w, rising in once w has arrived */}
        {next && (
          <motion.path
            key={taken}
            d={arrowPath(ssx(w.x), ssy(w.y), ssx(next.x), ssy(next.y))}
            initial={live ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ ...FADE, delay: tick > 1 ? MOVE.duration : 0 }}
            fill="none"
            strokeWidth={1.75}
            strokeLinecap="round"
            className={wire(live)}
          />
        )}

        {/* w itself, from the origin */}
        <motion.path
          initial={false}
          animate={{ d: arrowPath(ssx(0), ssy(0), ssx(w.x), ssy(w.y)) }}
          transition={MOVE}
          fill="none"
          stroke={WEIGHT}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={ssx(0)} cy={ssy(0)} r={SS_ORIGIN_R} className="fill-foreground" />
        <motion.text
          initial={false}
          animate={{ attrX: ssx(w.x * beyond), attrY: ssy(w.y * beyond) }}
          transition={MOVE}
          dy="0.35em"
          textAnchor="middle"
          fill={WEIGHT}
          className="font-mono text-[12px]"
        >
          w
        </motion.text>

        {/* per step: the learning rate, the same every time, and how far the step turned w */}
        <text x={SS_BARS_X} y={SS_RATE_NAME} className="fill-muted-foreground font-mono text-[11px]">
          learning rate, the same every step
        </text>
        <text x={SS_BARS_X} y={SS_TURN_NAME} className="fill-muted-foreground font-mono text-[11px]">
          how far each step turns w
        </text>
        {[SS_RATE_BASE, SS_TURN_BASE].map((y) => (
          <line key={y} x1={SS_BARS_X - SS_BASE_OVER} x2={SS_BARS_END + SS_BASE_OVER} y1={y} y2={y} className="stroke-foreground/25" />
        ))}
        {TIPS.slice(1).map((t, j) => {
          const on = j < taken
          const lit = live && j === taken - 1
          const x = SS_BARS_X + j * (SS_BAR_W + SS_BAR_GAP)
          const h = t.turn * SS_DEG
          return (
            <g key={j}>
              <motion.rect
                x={x}
                width={SS_BAR_W}
                rx={BAR_R}
                initial={false}
                animate={{ attrY: on ? SS_RATE_BASE - SS_RATE_H : SS_RATE_BASE, height: on ? SS_RATE_H : 0 }}
                transition={MOVE}
                className="fill-muted-foreground/50"
              />
              <motion.rect
                x={x}
                width={SS_BAR_W}
                rx={BAR_R}
                initial={false}
                animate={{ attrY: on ? SS_TURN_BASE - h : SS_TURN_BASE, height: on ? h : 0 }}
                transition={MOVE}
                fill={WEIGHT}
                fillOpacity={lit ? 0.9 : 0.45}
                className="transition-[fill-opacity] duration-300"
              />
              <motion.g initial={false} animate={{ opacity: on ? 1 : 0, y: on ? 0 : RISE }} transition={FADE}>
                <text x={x + SS_BAR_W / 2} y={SS_TURN_BASE - h - VALUE_GAP} textAnchor="middle" className={ink(lit)}>
                  {deg(t.turn)}
                </text>
              </motion.g>
            </g>
          )
        })}

        <text x={SS_W / 2} y={SS_CAPTION} textAnchor="middle" className={CAPTION}>
          {SS_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- why normalize, low precision: one example's numbers growing 4 times at every layer, held in fp16 ----

const FP16_MAX = 65_504 // the most fp16 can hold; anything bigger becomes inf
const GROWTH = 4 // without normalization, each layer here makes the numbers this many times bigger
const FP_LAYERS = 8 // the 8th layer takes the biggest numbers past FP16_MAX
const FP_SHOWN = 2 // the first of the example's numbers, on show under each dot; dots under them say the rest carry on
// the input: the example's 8 numbers from the top of the note, normalized
const FP_INPUT = normalize(EXAMPLE)
// fp16 holds a number past its most as inf
const fp16 = (x: number) => (Math.abs(x) > FP16_MAX ? Math.sign(x) * Infinity : x)
// without normalization, the numbers after each layer, until the biggest become inf
const FP_RAW = Array.from({ length: FP_LAYERS + 1 }, (_, k) => FP_INPUT.map((x) => fp16(x * GROWTH ** k)))
const FP_BIGGEST = Math.max(...FP_INPUT.map(Math.abs)) // the number lines follow the biggest of them
// a number as fp16 holds it, with a true minus sign: 24,576, −1.5, −inf
const fpText = (v: number) => (v < 0 ? "−" : "") + (Number.isFinite(v) ? Math.abs(v).toLocaleString("en-US") : "inf")

// viewBox units: a number line for each network, on a log scale so that every ×4 is the same hop, ending at the most
// fp16 can hold
const FP_W = 640
const FP_H = 276
const FP_START = 30 // where the input's biggest number sits on each line
const FP_HOP = 54 // one ×4 along the line
const FP_HEAD = 12 // the limit's label, and the zone's past it
const FP_HEAD_GAP = 8 // between the limit and the labels either side of it
const FP_ZONE = [24, 246] // the shaded zone past the limit runs between these
const FP_LINES = [90, 208] // each network's line: without normalization, then with it
const FP_NAME = 50 // a network's name sits this far above its line
const FP_ARC = 14 // how far a hop's arc rises above the line, or dips under it
const FP_ARC_LABEL = 7 // between an arc and its label
const FP_HEAD_SIZE = 6 // an arc's arrowhead
const FP_DOT = 5
const FP_VALUE = 18 // a dot's first number sits this far under the line
const FP_ROW = 15 // between the numbers under a dot
const FP_MORE = 7 // the dots that say the numbers carry on start this far under the last of them
const FP_MORE_GAP = 3.5 // between those dots
const FP_NOTE_GAP = 12 // between a dot and the note beside it
const FP_NOTE_PAD = 6 // a line stops this far either side of a note sitting on it
const FP_CHAR = 6.6 // the width of a character of the 11px monospace font, as in the attention variants note
const FP_CAPTION = 266

const fpx = (v: number) => FP_START + (Math.log(v / FP_BIGGEST) / Math.log(GROWTH)) * FP_HOP
const FP_LIMIT_X = fpx(FP16_MAX)
// an arc from x1 to x2 along the line at y, rising `rise` above it at its middle, or dipping under it when negative
const arc = (x1: number, x2: number, y: number, rise: number) => `M${x1},${y} Q${(x1 + x2) / 2},${y - 2 * rise} ${x2},${y}`
const FP_LABEL = "fill-muted-foreground font-mono text-[11px]"
const FP_SMALL = "fill-muted-foreground font-mono text-[10px]"
const FP_NOTE = `back to ${FP_INPUT.slice(0, FP_SHOWN).map(fpText).join(" and ")} after every layer`
// the note on the normalized line, which breaks around it
const FP_NOTE_X = fpx(FP_BIGGEST * GROWTH) + FP_DOT + FP_NOTE_GAP
const FP_NOTE_END = FP_NOTE_X + FP_NOTE.length * FP_CHAR

function Fp16Overflow() {
  // the arcs' arrowheads stop at the edge of the dot they land on
  const head = `fp-head-${useId().replace(/[^\w-]/g, "")}`
  const [raw, normed] = FP_LINES
  const hopTo = (x1: number, x2: number, y: number, rise: number) => (
    <path d={arc(x1, x2, y, rise)} fill="none" markerEnd={`url(#${head})`} className="stroke-muted-foreground/60" />
  )

  return (
    <Figure>
      <svg viewBox={`0 0 ${FP_W} ${FP_H}`} className="w-full select-none">
        <defs>
          <marker
            id={head}
            viewBox={`0 0 ${FP_HEAD_SIZE} ${FP_HEAD_SIZE}`}
            refX={FP_HEAD_SIZE + FP_DOT}
            refY={FP_HEAD_SIZE / 2}
            markerWidth={FP_HEAD_SIZE}
            markerHeight={FP_HEAD_SIZE}
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d={`M0,0 L${FP_HEAD_SIZE},${FP_HEAD_SIZE / 2} L0,${FP_HEAD_SIZE} Z`} className="fill-muted-foreground/60" />
          </marker>
        </defs>

        {/* past the most fp16 can hold, every number becomes inf */}
        <rect
          x={FP_LIMIT_X}
          y={FP_ZONE[0]}
          width={FP_W - FP_LIMIT_X}
          height={FP_ZONE[1] - FP_ZONE[0]}
          className="fill-foreground/5"
        />
        <line x1={FP_LIMIT_X} x2={FP_LIMIT_X} y1={FP_ZONE[0]} y2={FP_ZONE[1]} strokeDasharray="3 3" className="stroke-foreground/40" />
        <text x={FP_LIMIT_X - FP_HEAD_GAP} y={FP_HEAD} dy="0.35em" textAnchor="end" className={FP_LABEL}>
          the most fp16 can hold: {FP16_MAX.toLocaleString("en-US")}
        </text>
        <text x={FP_LIMIT_X + FP_HEAD_GAP} y={FP_HEAD} dy="0.35em" className={FP_LABEL}>
          past it: inf
        </text>

        {/* without normalization, 4 times bigger at every layer, until the 8th takes the biggest numbers past the limit */}
        <text x={0} y={raw - FP_NAME} dy="0.35em" fill={RAW} className="font-mono text-[11px]">
          without normalization
        </text>
        <line x1={FP_START} x2={FP_LIMIT_X} y1={raw} y2={raw} className="stroke-foreground/25" />
        {FP_RAW.slice(1).map((_, k) => {
          const [x1, x2] = [fpx(FP_BIGGEST * GROWTH ** k), fpx(FP_BIGGEST * GROWTH ** (k + 1))]
          return (
            <g key={k}>
              {hopTo(x1, x2, raw, FP_ARC)}
              <text x={(x1 + x2) / 2} y={raw - FP_ARC - FP_ARC_LABEL} textAnchor="middle" className={FP_SMALL}>
                ×{GROWTH}
              </text>
            </g>
          )
        })}
        {FP_RAW.map((numbers, k) => {
          const x = fpx(FP_BIGGEST * GROWTH ** k)
          // past the limit, the numbers start just inside the zone, as its label does
          const past = x > FP_LIMIT_X
          return (
            <g key={k}>
              {past ? (
                <circle cx={x} cy={raw} r={FP_DOT} stroke={RAW} strokeWidth={2} className="fill-card" />
              ) : (
                <circle cx={x} cy={raw} r={FP_DOT} fill={RAW} />
              )}
              {numbers.slice(0, FP_SHOWN).map((v, r) => (
                <text
                  key={r}
                  x={past ? FP_LIMIT_X + FP_HEAD_GAP : x}
                  y={raw + FP_VALUE + r * FP_ROW}
                  textAnchor={past ? "start" : "middle"}
                  className={Number.isFinite(v) ? FP_LABEL : "fill-foreground font-mono text-[11px]"}
                >
                  {fpText(v)}
                </text>
              ))}
              {[0, 1, 2].map((d) => (
                <circle
                  key={d}
                  cx={x}
                  cy={raw + FP_VALUE + (FP_SHOWN - 1) * FP_ROW + FP_MORE + d * FP_MORE_GAP}
                  r={1}
                  className="fill-muted-foreground"
                />
              ))}
            </g>
          )
        })}
        <text
          x={fpx(FP_BIGGEST * GROWTH ** FP_LAYERS) + FP_DOT + FP_NOTE_GAP}
          y={raw}
          dy="0.35em"
          className="fill-foreground font-mono text-[11px]"
        >
          next layer: NaN
        </text>

        {/* with it, the norm after every layer undoes the layer's ×4 */}
        <text x={0} y={normed - FP_NAME} dy="0.35em" fill={NORM} className="font-mono text-[11px]">
          with normalization
        </text>
        <line x1={FP_START} x2={FP_NOTE_X - FP_NOTE_PAD} y1={normed} y2={normed} className="stroke-foreground/25" />
        <line x1={FP_NOTE_END + FP_NOTE_PAD} x2={FP_LIMIT_X} y1={normed} y2={normed} className="stroke-foreground/25" />
        {hopTo(fpx(FP_BIGGEST), fpx(FP_BIGGEST * GROWTH), normed, FP_ARC)}
        <text
          x={fpx(FP_BIGGEST * Math.sqrt(GROWTH))}
          y={normed - FP_ARC - FP_ARC_LABEL}
          textAnchor="middle"
          className={FP_SMALL}
        >
          ×{GROWTH}
        </text>
        {hopTo(fpx(FP_BIGGEST * GROWTH), fpx(FP_BIGGEST), normed, -FP_ARC)}
        <text
          x={fpx(FP_BIGGEST * Math.sqrt(GROWTH))}
          y={normed + FP_ARC + FP_ARC_LABEL}
          dy="0.75em"
          textAnchor="middle"
          className={FP_SMALL}
        >
          norm
        </text>
        <circle cx={fpx(FP_BIGGEST * GROWTH)} cy={normed} r={FP_DOT} stroke={RAW} strokeWidth={2} className="fill-card" />
        <circle cx={fpx(FP_BIGGEST)} cy={normed} r={FP_DOT} fill={NORM} />
        <text x={FP_NOTE_X} y={normed} dy="0.35em" className={FP_LABEL}>
          {FP_NOTE}
        </text>

        <text x={FP_W / 2} y={FP_CAPTION} textAnchor="middle" className={CAPTION}>
          inf − inf is NaN, and a NaN spreads to the loss and on to every weight
        </text>
      </svg>
    </Figure>
  )
}

// ---- why normalize, attention collapse: "bank" attending to four words as the query and keys grow ----

const AC_WORDS = ["I", "went", "bank", "money"]
// bank's query dotted with each word's key before they grow, as in the softmax note
const AC_SCORES = [0, 1, 1.5, 3]
const softmax = (xs: number[]) => {
  // subtract the biggest first, so exp never overflows
  const top = Math.max(...xs)
  const e = xs.map((x) => Math.exp(x - top))
  const total = e.reduce((s, x) => s + x, 0)
  return e.map((x) => x / total)
}

// viewBox units: the scores and weights without QK-norm on the left, and with it on the right
const AC_W = 640
const AC_H = 196
const AC_HALVES = [0, 324] // each half's left edge
const AC_HALF_W = 316
const AC_HEAD = 14 // the halves' names
const AC_COLUMNS = 38 // the names of their columns
const AC_TOP = 50 // the top of the first word's row
const AC_ROW = 30
const AC_WORD_X = 60 // the words end here
const AC_SCORE_X = 112 // the scores end here
const AC_BAR_X = 128 // the weights' bars start here
const AC_BAR_LEN = 130 // the length of a weight of 1
const AC_BAR_H = 16
const AC_PCT_X = 304 // the weights' numbers end here
const AC_CAPTION = 186 // what the slider has done, under both halves

function AttentionCollapse() {
  // how many times longer the query and keys have grown
  const [size, setSize] = useState(2)
  const halves = [
    { name: "without QK-norm", color: RAW, scores: AC_SCORES.map((s) => s * size * size) },
    // normalizing q and k first leaves only their directions, so the scores keep their size
    { name: "with QK-norm", color: NORM, scores: AC_SCORES },
  ]

  return (
    <Figure caption={<Hint>drag to make q and k longer: without QK-norm, the attention piles onto one word</Hint>}>
      <svg viewBox={`0 0 ${AC_W} ${AC_H}`} className="w-full select-none font-mono">
        {halves.map(({ name, color, scores }, h) => {
          const left = AC_HALVES[h]
          const weights = softmax(scores)
          return (
            <g key={name}>
              <text x={left + AC_HALF_W / 2} y={AC_HEAD} textAnchor="middle" fill={color} className="text-[11px]">
                {name}
              </text>
              <text x={left + AC_SCORE_X} y={AC_COLUMNS} textAnchor="end" className="fill-muted-foreground text-[10px]">
                q · k
              </text>
              <text x={left + AC_BAR_X} y={AC_COLUMNS} className="fill-muted-foreground text-[10px]">
                attention from <tspan fill={QUERY}>bank</tspan>
              </text>
              {AC_WORDS.map((word, i) => {
                const y = AC_TOP + i * AC_ROW
                const mid = y + AC_BAR_H / 2
                return (
                  <g key={word}>
                    <text x={left + AC_WORD_X} y={mid} dy="0.35em" textAnchor="end" className="fill-foreground text-[12px]">
                      {word}
                    </text>
                    <text x={left + AC_SCORE_X} y={mid} dy="0.35em" textAnchor="end" className="fill-muted-foreground text-[11px]">
                      {scores[i].toFixed(1)}
                    </text>
                    <rect x={left + AC_BAR_X} y={y} width={AC_BAR_LEN} height={AC_BAR_H} rx={BAR_R} className="fill-foreground/5" />
                    <rect
                      x={left + AC_BAR_X}
                      y={y}
                      width={weights[i] * AC_BAR_LEN}
                      height={AC_BAR_H}
                      rx={BAR_R}
                      fill={WEIGHT}
                      fillOpacity={0.85}
                    />
                    <text x={left + AC_PCT_X} y={mid} dy="0.35em" textAnchor="end" className="fill-muted-foreground text-[11px]">
                      {Math.round(weights[i] * 100)}%
                    </text>
                  </g>
                )
              })}
            </g>
          )
        })}
        {/* the slider stretches bank's query and every key alike, so each dot product grows with the square */}
        <text x={AC_W / 2} y={AC_CAPTION} textAnchor="middle" className={CAPTION}>
          q and k {size.toFixed(1)}× as long: the scores are {(size * size).toFixed(1)}× bigger without QK-norm, the
          same with it
        </text>
      </svg>
      <Slider
        value={size}
        onChange={setSize}
        label="q, k length"
        min={1}
        max={3}
        step={0.05}
        format={(v) => `×${v.toFixed(2)}`}
        color={RAW}
      />
    </Figure>
  )
}

// ---- why normalize, the control knob: the same normalized numbers, scaled and shifted by what a class label picks ----

// each class label's scale γ and shift β, as a small network trained along with the layer might make them
const CLASSES = [
  { name: "cat", gamma: 1.5, beta: 1 },
  { name: "dog", gamma: 0.6, beta: -1.5 },
  { name: "car", gamma: 2, beta: 0.5 },
]
const NORMED = normalize(EXAMPLE) // the numbers from "How normalization works", once normalized

// viewBox units: the class labels, the small network and the γ and β it makes along the top, then the layer's output,
// with its bars where they are in "How normalization works"
const CK_H = 312
const CK_STRIP = 14 // the top of the class labels, the network's box and its output
const CK_STRIP_H = 26
const CK_CHIP_W = 52
const CK_CHIP_GAP = 10
const CK_ARROW_GAP = 8 // between an arrow and the boxes either side of it
const CK_NET_X = 290 // the network's box
const CK_NET_W = 120
const CK_OUT_X = 460 // the γ and β it makes
const CK_TOP = 72 // the plot's top and bottom edges
const CK_BOTTOM = 262
const CK_V_MIN = -3 // the value axis runs from CK_V_MIN at CK_BOTTOM up to CK_V_MAX at CK_TOP
const CK_V_MAX = 4
const CK_V_TICKS = [-2, 0, 2, 4]
const CK_DASH = "3 3" // each number's outline, before γ and β
const CK_KEY_Y = 290 // the key to the bars, under the plot
const CK_SWATCH = 12
const CK_KEY_GAP = 140 // between the key's two entries

const ckvy = (v: number) => CK_TOP + ((CK_V_MAX - v) / (CK_V_MAX - CK_V_MIN)) * (CK_BOTTOM - CK_TOP)
const chipX = (i: number) => BARS_X + i * (CK_CHIP_W + CK_CHIP_GAP)
const CK_MID = CK_STRIP + CK_STRIP_H / 2 // the strip's middle, where its arrows run
const stripArrow = (x1: number, x2: number) => `M${x1},${CK_MID} H${x2} m-5,-4 l5,4 l-5,4`
// a bracket from γ above the shift to γ below it, its ends pointing back at the bars
const scaleBracket = (beta: number, gamma: number) =>
  `M${BRACKET_X - BRACKET_TICK},${ckvy(beta + gamma)} H${BRACKET_X} V${ckvy(beta - gamma)} H${BRACKET_X - BRACKET_TICK}`

function ConditionKnob() {
  const [pick, setPick] = useState(0)
  const { gamma, beta } = CLASSES[pick]
  const chipsEnd = chipX(CLASSES.length) - CK_CHIP_GAP

  return (
    <Figure caption={<Hint>click a class label to see the γ and β it gets</Hint>}>
      <svg viewBox={`0 0 ${NS_W} ${CK_H}`} className="w-full select-none">
        {/* the class labels, the small network that reads them, and the γ and β it makes */}
        {CLASSES.map((c, i) => (
          <g key={c.name} onClick={() => setPick(i)} className="cursor-pointer">
            <rect
              x={chipX(i)}
              y={CK_STRIP}
              width={CK_CHIP_W}
              height={CK_STRIP_H}
              rx={4}
              className={cn(wire(i === pick), i === pick ? "fill-muted" : "fill-card")}
            />
            <text
              x={chipX(i) + CK_CHIP_W / 2}
              y={CK_MID}
              dy="0.35em"
              textAnchor="middle"
              className={cn(
                "font-mono text-[12px] transition-colors duration-300",
                i === pick ? "fill-foreground" : "fill-muted-foreground",
              )}
            >
              {c.name}
            </text>
          </g>
        ))}
        <path d={stripArrow(chipsEnd + CK_ARROW_GAP, CK_NET_X - CK_ARROW_GAP)} fill="none" strokeWidth={1.25} className="stroke-muted-foreground" />
        <rect x={CK_NET_X} y={CK_STRIP} width={CK_NET_W} height={CK_STRIP_H} rx={6} className="fill-card stroke-muted-foreground/40" />
        <text x={CK_NET_X + CK_NET_W / 2} y={CK_MID} dy="0.35em" textAnchor="middle" className="fill-foreground font-mono text-[12px]">
          small network
        </text>
        <path
          d={stripArrow(CK_NET_X + CK_NET_W + CK_ARROW_GAP, CK_OUT_X - CK_ARROW_GAP)}
          fill="none"
          strokeWidth={1.25}
          className="stroke-muted-foreground"
        />
        <motion.g key={pick} initial={{ opacity: 0, y: RISE }} animate={{ opacity: 1, y: 0 }} transition={FADE}>
          <text x={CK_OUT_X} y={CK_MID} dy="0.35em" className="fill-foreground font-mono text-[12px]">
            γ = {fmt(gamma)}, β = {fmt(beta)}
          </text>
        </motion.g>

        {/* the value axis, as in "How normalization works" */}
        {CK_V_TICKS.map((v) => (
          <g key={v}>
            <line
              x1={GRID_X}
              x2={GRID_END}
              y1={ckvy(v)}
              y2={ckvy(v)}
              className={v === 0 ? "stroke-foreground/25" : "stroke-foreground/5"}
            />
            <text
              x={GRID_X - AXIS_GAP}
              y={ckvy(v)}
              dy="0.35em"
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[10px]"
            >
              {fmt(v)}
            </text>
          </g>
        ))}

        {/* the scale: a band γ either side of the shift, behind the bars */}
        <motion.rect
          x={GRID_X}
          width={GRID_END - GRID_X}
          initial={false}
          animate={{ attrY: ckvy(beta + gamma), height: ckvy(beta - gamma) - ckvy(beta + gamma) }}
          transition={MOVE}
          className="fill-foreground/5"
        />
        {/* each number scaled and shifted, with its outline from before on top */}
        {NORMED.map((n, i) => {
          const x = BARS_X + i * (BAR_W + BAR_GAP)
          const v = gamma * n + beta
          return (
            <g key={i}>
              <motion.rect
                x={x}
                width={BAR_W}
                rx={BAR_R}
                initial={false}
                animate={{ attrY: ckvy(Math.max(v, 0)), height: Math.abs(ckvy(v) - ckvy(0)) }}
                transition={MOVE}
                fill={NORM}
                fillOpacity={0.85}
              />
              <rect
                x={x}
                y={ckvy(Math.max(n, 0))}
                width={BAR_W}
                height={Math.abs(ckvy(n) - ckvy(0))}
                rx={BAR_R}
                fill="none"
                strokeDasharray={CK_DASH}
                className="stroke-foreground/40"
              />
            </g>
          )
        })}

        {/* the shift β, dashed across the bars, and the scale γ, bracketed right of them */}
        <motion.g initial={false} animate={{ y: ckvy(beta) - ckvy(0) }} transition={MOVE}>
          <line x1={GRID_X} x2={GRID_END} y1={ckvy(0)} y2={ckvy(0)} strokeDasharray="5 4" strokeWidth={1.5} className="stroke-foreground" />
          <text x={NOTE_X} y={ckvy(0)} dy="0.35em" className="fill-foreground font-mono text-[11px]">
            shift β
          </text>
        </motion.g>
        <motion.path
          initial={false}
          animate={{ d: scaleBracket(beta, gamma) }}
          transition={MOVE}
          fill="none"
          strokeWidth={1.25}
          className="stroke-foreground"
        />
        <motion.text
          x={NOTE_X}
          initial={false}
          animate={{ attrY: ckvy(beta + gamma) }}
          transition={MOVE}
          dy="0.35em"
          className="fill-foreground font-mono text-[11px]"
        >
          scale γ
        </motion.text>

        {/* the key: outlined before γ and β, filled after */}
        <rect
          x={BARS_X}
          y={CK_KEY_Y - CK_SWATCH / 2}
          width={CK_SWATCH}
          height={CK_SWATCH}
          rx={2}
          fill="none"
          strokeDasharray={CK_DASH}
          className="stroke-foreground/40"
        />
        <text x={BARS_X + CK_SWATCH + AXIS_GAP} y={CK_KEY_Y} dy="0.35em" className="fill-muted-foreground font-mono text-[11px]">
          normalized
        </text>
        <rect
          x={BARS_X + CK_KEY_GAP}
          y={CK_KEY_Y - CK_SWATCH / 2}
          width={CK_SWATCH}
          height={CK_SWATCH}
          rx={2}
          fill={NORM}
          fillOpacity={0.85}
        />
        <text
          x={BARS_X + CK_KEY_GAP + CK_SWATCH + AXIS_GAP}
          y={CK_KEY_Y}
          dy="0.35em"
          className="fill-muted-foreground font-mono text-[11px]"
        >
          then scaled by γ and shifted by β
        </text>
      </svg>
    </Figure>
  )
}


const SCALE_INVARIANCE = `ln = nn.LayerNorm(128)
W = torch.randn(128, 64); x = torch.randn(8, 64)
torch.allclose(ln(x @ W.T), ln(x @ (10 * W).T), atol=1e-5)  # True`
