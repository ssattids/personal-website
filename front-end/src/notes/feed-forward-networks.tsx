import { useRef } from "react"
import { motion, useReducedMotion } from "motion/react"

import { Locator } from "@/components/locator"
import { cn } from "@/lib/utils"
import {
  Accordion,
  Bullets,
  Code,
  Components,
  Figure,
  Formula,
  H2,
  H3,
  M,
  NoteLink,
  Section,
  SubBullets,
  texColor,
  texNote,
} from "@/notes/parts"
import {
  Calc,
  CHAR_EM,
  Landing,
  OPENING,
  beatClock,
  bracketed,
  termsOf,
  useBeatSteps,
  type Piece,
  type Spot,
} from "@/notes/worked-calc"

// the attention note's colours, as the activation note uses them: what goes into the network is green; layer 1's
// weights and biases purple, like queries, and layer 2's blue, like values; what a layer's weights give, its weighted
// sums, pink, like scores, and so is the network's output; and what the activation function gives back yellow
const INPUT = "oklch(0.74 0.15 150)"
const W1 = "oklch(0.7 0.17 300)"
const W2 = "oklch(0.7 0.14 240)"
const SUM = "oklch(0.72 0.17 350)"
const ACT = "oklch(0.85 0.16 95)"

const EASE = [0.16, 1, 0.3, 1] as const
const RISE = 8 // how far below its place a new value starts before it rises in
const FADE = { duration: 0.4, ease: EASE }

// at most two decimals, with a true minus sign: 1, −0.5, 1.25
const fmt = (v: number) => String(Math.round(v * 100) / 100).replace("-", "−")
const relu = (z: number) => Math.max(z, 0)
const largest = (vs: number[]) => Math.max(...vs.map(Math.abs))

// ---- the running example: 2 numbers in, a layer of 4 neurons, a layer of 2, and 2 numbers out ----

const X = [2, 1] // the input
// layer 1: a row of 2 weights, and a bias, for each of its 4 neurons
const W1_ROWS = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [0, -1],
]
const B1 = [0, -1, 0, 0.5]
// layer 2: a row of 4 weights, and a bias, for each of its 2 neurons
const W2_ROWS = [
  [1, 0.5, -1, 1],
  [-1, 1, 0.5, 2],
]
const B2 = [0, 0.5]

// a layer's weights and biases: each row of weights times the input, added up, plus that row's bias
const linear = (rows: number[][], biases: number[], input: number[]) =>
  rows.map((row, j) => row.reduce((sum, w, i) => sum + w * input[i], biases[j]))
// the whole network: layer 1, ReLU, layer 2
function feedForward(x: number[]) {
  const z = linear(W1_ROWS, B1, x)
  const a = z.map(relu)
  return { z, a, u: linear(W2_ROWS, B2, a) }
}
const RUN = feedForward(X) // z 1, 2, −1, −0.5; a 1, 2, 0, 0; u 2, 1.5

// ---- cells and lines, drawn as the activation note draws them ----

const CELL_W = 38
const CELL_H = 22
const CELL_TEXT = 11 // the size of a cell's number
const CELL_PAD = 2 // the least room either side of it: a number too long for that is set smaller
const PITCH = 42 // from one column of cells to the next
const GAP = 8 // between a line and the boxes at its ends
const DASH = 5 // the dashes that stream along a line, and the gaps between them
const SPACE = 7
const DASH_SECONDS = 0.5 // for the dashes to move on by one dash and gap

const CAPTION = "fill-muted-foreground font-mono text-[12px]"
const NAME = "fill-muted-foreground font-mono text-[11px]"
const TICK = "fill-muted-foreground font-mono text-[10px]"
// a word centred on x, y
const wordAt = (x: number, y: number) => ({ x, y, dy: "0.35em", textAnchor: "middle" as const })
// an open arrowhead pointing right, its tip at x, y
const arrowhead = (x: number, y: number) => `M${x - 5},${y - 4} L${x},${y} L${x - 5},${y + 4}`
// the middle of the cell whose top left corner is at x, top
const cellAt = (x: number, top: number): Spot => ({ x: x + CELL_W / 2, y: top + CELL_H / 2 })
// a row of n cells, from the first's left edge to the last's right
const span = (n: number) => (n - 1) * PITCH + CELL_W

// a cell, as the attention note draws them: shaded by the size of its number against `scale`, with the number on it,
// set smaller if it's too long to fit. Under the shading it's solid, and a little bigger, so it covers the dashed
// outline of the cell it fills in
function Cell({ at, value, color, scale }: { at: Spot; value: number; color: string; scale: number }) {
  const shade = Math.min(Math.abs(value) / scale, 1)
  const box = { x: at.x - CELL_W / 2, y: at.y - CELL_H / 2, width: CELL_W, height: CELL_H, rx: 4 }
  const text = fmt(value)
  const size = Math.min(CELL_TEXT, (CELL_W - 2 * CELL_PAD) / (CHAR_EM * text.length))
  return (
    <g>
      <rect x={box.x - 1} y={box.y - 1} width={box.width + 2} height={box.height + 2} rx={box.rx + 1} className="fill-card" />
      <rect {...box} fill={color} fillOpacity={0.08 + shade * 0.7} />
      <text
        {...wordAt(at.x, at.y)}
        style={{ fontSize: size }}
        className={cn("font-mono", shade > 0.6 ? "fill-background" : "fill-foreground")}
      >
        {text}
      </text>
    </g>
  )
}

// a row of cells, starting at x
function CellRow({ x, top, values, color, scale }: { x: number; top: number; values: number[]; color: string; scale: number }) {
  return (
    <g>
      {values.map((v, i) => (
        <Cell key={i} at={cellAt(x + i * PITCH, top)} value={v} color={color} scale={scale} />
      ))}
    </g>
  )
}

// a cell still to be worked out, dashed
function EmptyCell({ at }: { at: Spot }) {
  return (
    <rect
      x={at.x - CELL_W / 2}
      y={at.y - CELL_H / 2}
      width={CELL_W}
      height={CELL_H}
      rx={4}
      fill="none"
      strokeDasharray="3 4"
      className="stroke-foreground/15"
    />
  )
}

// a straight line from one point to another, as thick as `width`; with `arrow` it ends in an arrowhead, and while it's
// `moving`, dashes stream along it
function Wire({
  from,
  to,
  color,
  width = 1.5,
  opacity = 0.35,
  arrow = false,
  moving = false,
}: {
  from: Spot
  to: Spot
  color: string
  width?: number
  opacity?: number
  arrow?: boolean
  moving?: boolean
}) {
  const d = `M${from.x},${from.y} L${to.x},${to.y}`
  return (
    <g>
      <path d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={width} />
      {moving && (
        <motion.path
          d={d}
          fill="none"
          stroke={color}
          strokeOpacity={Math.min(1, opacity + 0.35)}
          strokeWidth={Math.max(width, 1.5)}
          strokeDasharray={`${DASH} ${SPACE}`}
          initial={{ strokeDashoffset: 0 }}
          animate={{ strokeDashoffset: -(DASH + SPACE) }}
          transition={{ duration: DASH_SECONDS, repeat: Infinity, ease: "linear" }}
        />
      )}
      {arrow && <path d={arrowhead(to.x, to.y)} fill="none" stroke={color} strokeWidth={1.5} />}
    </g>
  )
}

// a weight's line: as thick, and as strong, as the weight is big, so a 0 weight all but vanishes
const weightWidth = (w: number, scale: number) => 0.5 + 2 * (Math.abs(w) / scale)
const weightOpacity = (w: number, scale: number) => 0.12 + 0.5 * (Math.abs(w) / scale)
const W1_SCALE = largest(W1_ROWS.flat())
const W2_SCALE = largest(W2_ROWS.flat())

// a bracket under a stretch of the figure, with its name under it in its colour
function Bracket({ from, to, y, name, color }: { from: number; to: number; y: number; name: string; color: string }) {
  return (
    <g>
      <path d={`M${from},${y} v5 H${to} v-5`} fill="none" stroke={color} strokeOpacity={0.5} />
      <text x={(from + to) / 2} y={y + 22} textAnchor="middle" fill={color} className="font-mono text-[11px]">
        {name}
      </text>
    </g>
  )
}

export function FeedForwardNetworksNote() {
  return (
    <>
      <Section>
        <Locator name="background-title">
          <H2>Background</H2>
        </Locator>
        <Locator name="background">
          <Bullets
            items={[
              "The feed-forward neural network is one of the most basic ideas in machine learning. If you've built a neural network, your first one was most likely a feed-forward one.",
              "They're everywhere: on their own for simple jobs like sorting things into classes, and as building blocks inside much bigger models.",
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="where-it-fits-title">
          <H2>Where feed-forward networks fit</H2>
        </Locator>
        <Locator name="where-it-fits">
          <Bullets
            items={[
              "A feed-forward network is one kind of neural network. Neural networks are one part of machine learning, and machine learning is one part of AI.",
            ]}
          />
        </Locator>
        <Locator name="umbrella">
          <Umbrella />
        </Locator>
      </Section>

      <Section>
        <Locator name="forward-title">
          <H2>Data flows only forward</H2>
        </Locator>
        <Locator name="forward">
          <Bullets
            items={[
              <>
                Data goes one way: in at the input, through each layer in turn, and out at the output. Nothing loops back,
                so there are no cycles.
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          "Training does send something backwards. Backpropagation passes the error back through the layers, to work out how to change each weight.",
                          "That's only for learning the weights. When the network is used, data only moves forward.",
                        ]}
                      />
                    </Accordion>
                  </Locator>
                </div>
              </>,
              "Picture a conveyor belt. Each layer does one simple thing to what arrives, then passes the result on to the next.",
            ]}
          />
        </Locator>
        <Locator name="conveyor">
          <Conveyor />
        </Locator>
        <Locator name="neurons">
          <Bullets
            items={[
              <>
                Each layer is a row of neurons. Every neuron takes in every number from the layer before, so the lines fan
                out from the input <M>{texColor(INPUT, "x")}</M> and back in to the output <M>{texColor(SUM, "u")}</M>.
              </>,
            ]}
          />
        </Locator>
        <Locator name="network">
          <Network />
        </Locator>
      </Section>

      <Section>
        <Locator name="matrix-title">
          <H2>Inside a layer: a matrix multiplication</H2>
        </Locator>
        <Locator name="matrix">
          <Bullets
            items={[
              "Each layer multiplies its input by a matrix of weights, adds a bias, and runs each result through an activation function.",
              "The network above has 2 layers, so it does this twice:",
            ]}
          />
        </Locator>
        <Locator name="formula">
          <Formula tex={FORMULA} animate />
        </Locator>
        <Locator name="components">
          <Components
            items={[
              <>
                <M>{texColor(INPUT, "x")}</M> = the input, 2 numbers
              </>,
              <>
                <M>{`${texColor(W1, "W_1")}, ${texColor(W1, "b_1")}`}</M> = layer 1's weights and biases: a row of weights,
                and a bias, for each of its 4 neurons
              </>,
              <>
                <M>{texColor(SUM, "z")}</M> = layer 1's weighted sums, one per neuron
              </>,
              <>
                <M>{texColor(ACT, "f")}</M> = the activation function, here ReLU, on each number on its own
              </>,
              <>
                <M>{texColor(ACT, "a")}</M> = the activations, what layer 1 hands on to layer 2
              </>,
              <>
                <M>{`${texColor(W2, "W_2")}, ${texColor(W2, "b_2")}`}</M> = layer 2's weights and biases, for each of its 2
                neurons
              </>,
              <>
                <M>{texColor(SUM, "u")}</M> = the network's output, 2 numbers
              </>,
            ]}
          />
        </Locator>
        <Locator name="layer-1-title">
          <H3>Layer 1</H3>
        </Locator>
        <Locator name="layer-1">
          <Bullets
            items={[
              <>
                <M>{texColor(W1, "W_1")}</M> has a row of weights for each neuron: 4 rows, each with 2 weights, one for each
                number of <M>{texColor(INPUT, "x")}</M>.
              </>,
              "Each row's weights times x, added up, plus its bias, gives that neuron's weighted sum. Then ReLU runs on each sum.",
            ]}
          />
        </Locator>
        <Locator name="layer-1-steps">
          <LayerSteps {...LAYER_1} />
        </Locator>
        <Locator name="relu">
          <Bullets
            items={[
              <>
                ReLU turns every negative number into 0 and leaves the rest as they are.
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          "ReLU is the simplest activation function. Others, like sigmoid and tanh, bend more smoothly.",
                          <>
                            For why a network needs one at all, see{" "}
                            <NoteLink to="/notes/activation-functions">Activation functions</NoteLink>.
                          </>,
                        ]}
                      />
                    </Accordion>
                  </Locator>
                </div>
              </>,
            ]}
          />
        </Locator>
        <Locator name="layer-2-title">
          <H3>Layer 2</H3>
        </Locator>
        <Locator name="layer-2">
          <Bullets
            items={[
              <>
                Layer 2 does the same with its own weights, taking <M>{texColor(ACT, "a")}</M> as its input.{" "}
                <M>{texColor(W2, "W_2")}</M> has 2 rows, one for each neuron, each with 4 weights, one for each activation.
              </>,
            ]}
          />
        </Locator>
        <Locator name="layer-2-steps">
          <LayerSteps {...LAYER_2} />
        </Locator>
        <Locator name="deeper">
          <Bullets
            items={[
              "A deeper network is more of the same: each layer hands its result on to the next.",
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="examples-title">
          <H2>Where they're used</H2>
        </Locator>
        <Locator name="classification-title">
          <H3>Simple classification</H3>
        </Locator>
        <Locator name="classification">
          <Bullets
            items={[
              <>
                To sort things into classes, give the output layer one neuron per class. Say the 2 inputs describe an animal,
                and the 2 outputs are scores for cat and dog.
                <SubBullets
                  items={[
                    <>
                      <NoteLink to="/notes/softmax">Softmax</NoteLink> turns the scores into probabilities that add up to 1,
                      and the biggest wins.
                    </>,
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="classify">
          <Classify />
        </Locator>
        <Locator name="curves-title">
          <H3>Learning curves, not just straight lines</H3>
        </Locator>
        <Locator name="curves">
          <Bullets
            items={[
              "Without an activation function, every layer only multiplies and adds. However many layers are stacked, the whole network can still only draw a straight line.",
              <>
                With ReLU between the layers, it can bend. Below is a tiny network, 1 input, 3 neurons and 1 output, with
                and without ReLU. See <NoteLink to="/notes/activation-functions">Activation functions</NoteLink>.
              </>,
            ]}
          />
        </Locator>
        <Locator name="bends">
          <Bends />
        </Locator>
        <Locator name="transformers-title">
          <H3>Inside transformers</H3>
        </Locator>
        <Locator name="transformers">
          <Bullets
            items={[
              <>
                A transformer layer has two parts. First attention, where the tokens of a sentence share information. Then a
                feed-forward network, which works on each token on its own.
                <SubBullets
                  items={[
                    <>
                      For attention, see <NoteLink to="/notes/attention">Attention, visually explained</NoteLink>.
                    </>,
                  ]}
                />
              </>,
              "Every token goes through the same feed-forward network, with the same weights, in its own lane. No token sees another.",
            ]}
          />
        </Locator>
        <Locator name="every-token">
          <EveryToken />
        </Locator>
      </Section>

      <Section>
        <Locator name="faq-title">
          <H2>FAQ</H2>
        </Locator>
        <Locator name="faq">
          <div className="mt-4 space-y-3">
            <Locator name="which-layer">
              <Accordion title="When should I use a feed-forward layer instead of attention, a CNN or an RNN?">
                <Locator name="structure">
                  <SubBullets
                    items={[
                      "Pick the layer by the structure of your data.",
                      "A feed-forward layer assumes no structure: every input number gets its own weight, and position means nothing special. That makes it the right default for fixed-size lists of numbers, like the rows of a table, or embeddings.",
                      "The other layers each build in an assumption about how the inputs relate to each other:",
                    ]}
                  />
                </Locator>
                <Locator name="layer-table">
                  <LayerTable />
                </Locator>
                <Locator name="examples">
                  <SubBullets
                    items={[
                      <>
                        Examples:
                        <SubBullets
                          items={[
                            "Predict a house's price from 20 columns: a feed-forward network. But try boosted trees, like XGBoost or LightGBM, first: they often win on tables.",
                            "Classify 5,000 images: a pretrained CNN, fine-tuned. A pretrained vision transformer works too.",
                            "Classify support tickets: a pretrained transformer. Or get embeddings, and put a small feed-forward network on top.",
                            "Spot anomalies on a live sensor with little memory: a GRU, or a small 1D CNN.",
                          ]}
                        />
                      </>,
                      <>
                        A quick rule:
                        <SubBullets
                          items={[
                            "Fixed-size features with no order: a feed-forward network.",
                            "A grid, or local patterns: a CNN.",
                            "A sequence, or links between far-apart elements: attention.",
                            "A sequence that streams in, or tight memory limits: an RNN.",
                            "After any of the last three: add feed-forward layers to transform the features and give the output.",
                          ]}
                        />
                      </>,
                    ]}
                  />
                </Locator>
              </Accordion>
            </Locator>
            <Locator name="why-not-everything">
              <Accordion title="Why not use a feed-forward layer for everything?">
                <SubBullets
                  items={[
                    <>
                      For a 224 × 224 colour image, a feed-forward layer needs a weight for every pixel's every colour, for
                      every neuron:
                      <Code>{IMAGE_CODE}</Code>
                    </>,
                    "It also has to learn the same edge again at every place in the image, while a CNN reuses one small filter everywhere.",
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="combine">
              <Accordion title="Do I have to choose just one?">
                <SubBullets
                  items={[
                    "Rarely. CNNs, RNNs and attention mix information across positions: pixels, time steps or tokens. Feed-forward layers then transform the features once they're gathered.",
                    <>
                      Most real models use both. A CNN classifier usually ends in a linear layer, and a transformer block is
                      attention followed by a feed-forward network, simplified:
                      <Code>{BLOCK_CODE}</Code>
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
          </div>
        </Locator>
      </Section>
    </>
  )
}

// ---- FAQ: which layer for which data ----

const LAYER_KINDS = [
  {
    layer: "Feed-forward",
    assumes: "Nothing; a fixed-size input",
    use: "Tables, embeddings, output layers",
    watch: "Parameters blow up on images or long sequences; can't take inputs of different lengths",
  },
  {
    layer: "CNN",
    assumes: "Nearby values matter, and a pattern can appear anywhere",
    use: "Images, audio, sensor signals",
    watch: "Needs many layers to see patterns that are far apart",
  },
  {
    layer: "RNN, LSTM, GRU",
    assumes: "Order matters; the past fits in a running state",
    use: "Streaming, small models, short time series",
    watch: "Slow to train, one step at a time; forgets over long ranges",
  },
  {
    layer: "Attention",
    assumes: "Any element may relate to any other",
    use: "Text, links between far-apart elements, sets, text with images",
    watch: "Cost grows with the square of the length; needs position information, and usually more data or pretraining",
  },
]

function LayerTable() {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[34rem] text-left text-xs">
        <thead className="font-mono text-muted-foreground">
          <tr>
            <th className="pb-3 font-normal">layer</th>
            <th className="pb-3 font-normal">assumes</th>
            <th className="pb-3 font-normal">use it for</th>
            <th className="pb-3 font-normal">watch out for</th>
          </tr>
        </thead>
        <tbody>
          {LAYER_KINDS.map((k) => (
            <tr key={k.layer} className="border-t align-top">
              <td className="py-3 pr-4 font-medium text-foreground">{k.layer}</td>
              <td className="py-3 pr-4">{k.assumes}</td>
              <td className="py-3 pr-4">{k.use}</td>
              <td className="py-3">{k.watch}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const IMAGE_CODE = `import torch.nn as nn

fc = nn.Linear(224 * 224 * 3, 512)
conv = nn.Conv2d(3, 64, kernel_size=3)

print(sum(p.numel() for p in fc.parameters()))    # 77,070,848
print(sum(p.numel() for p in conv.parameters()))  # 1,792`

const BLOCK_CODE = `x = x + attn(norm1(x))  # tokens share information
x = x + ffn(norm2(x))   # each token on its own`

// the two layers, and the activation function between them, one to a line, each named on its right
const FORMULA = [
  "\\begin{aligned}",
  `${texColor(SUM, "z")} &= ${texColor(W1, "W_1")} ${texColor(INPUT, "x")} + ${texColor(W1, "b_1")} && ${texNote("layer 1")} \\\\`,
  `${texColor(ACT, "a")} &= ${texColor(ACT, "f")}(${texColor(SUM, "z")}) && ${texNote("activation function")} \\\\`,
  `${texColor(SUM, "u")} &= ${texColor(W2, "W_2")} ${texColor(ACT, "a")} + ${texColor(W2, "b_2")} && ${texNote("layer 2")}`,
  "\\end{aligned}",
].join(" ")

// ---- where feed-forward networks fit: AI, then machine learning, then neural networks, one inside the other ----

// viewBox units: three rounded boxes, each inside the last, named at its top left with examples at its top right; inside
// the innermost, a box for each of three kinds of neural network, the feed-forward one picked out
const UM_W = 640
const UM_H = 262
const UM_TOP = 12 // the outer box's top
const UM_STEP_DOWN = 44 // each box's top is this far under the last's: room for its name
const UM_STEP_IN = 40 // and its sides this far in
const UM_STEP_UP = 12 // and its bottom this far up
const UM_LABEL = 22 // a box's name, this far under its top
const UM_LABEL_IN = 14 // and this far in from its side
const UM_KINDS_TOP = 146 // the kinds of neural network
const UM_KINDS_H = 72
const UM_KIND_W = 136
const UM_KIND_GAP = 12
const UM_RINGS = [
  { name: "artificial intelligence", examples: "rules, search, planning" },
  { name: "machine learning", examples: "decision trees, linear regression" },
  { name: "neural networks", examples: "layers of weights, learned from data" },
]
const UM_KINDS = [
  { name: "feed-forward", what: "data flows one way", picked: true },
  { name: "convolutional", what: "slides over images", picked: false },
  { name: "recurrent", what: "loops back in time", picked: false },
]

function Umbrella() {
  const kindsLeft = (UM_W - UM_KINDS.length * UM_KIND_W - (UM_KINDS.length - 1) * UM_KIND_GAP) / 2
  return (
    <Figure caption="A feed-forward network is the simplest kind of neural network: data goes straight through, with no loops.">
      <svg viewBox={`0 0 ${UM_W} ${UM_H}`} className="w-full select-none">
        {UM_RINGS.map(({ name, examples }, k) => {
          const [left, top] = [UM_TOP + k * UM_STEP_IN, UM_TOP + k * UM_STEP_DOWN]
          const [right, bottom] = [UM_W - left, UM_H - UM_TOP - k * UM_STEP_UP]
          return (
            <g key={name}>
              <rect x={left} y={top} width={right - left} height={bottom - top} rx={16} fill="none" className="stroke-foreground/20" />
              <text x={left + UM_LABEL_IN} y={top + UM_LABEL} className="fill-foreground font-mono text-[12px]">
                {name}
              </text>
              <text x={right - UM_LABEL_IN} y={top + UM_LABEL} textAnchor="end" className={NAME}>
                {examples}
              </text>
            </g>
          )
        })}
        {UM_KINDS.map(({ name, what, picked }, k) => {
          const left = kindsLeft + k * (UM_KIND_W + UM_KIND_GAP)
          const middle = left + UM_KIND_W / 2
          return (
            <g key={name}>
              <rect
                x={left}
                y={UM_KINDS_TOP}
                width={UM_KIND_W}
                height={UM_KINDS_H}
                rx={10}
                className={picked ? "fill-foreground/5 stroke-foreground" : "fill-none stroke-foreground/20"}
                strokeWidth={picked ? 1.5 : 1}
              />
              <text
                {...wordAt(middle, UM_KINDS_TOP + UM_KINDS_H / 2 - 9)}
                className={cn("font-mono text-[12px]", picked ? "fill-foreground" : "fill-muted-foreground")}
              >
                {name}
              </text>
              <text {...wordAt(middle, UM_KINDS_TOP + UM_KINDS_H / 2 + 11)} className={NAME}>
                {what}
              </text>
            </g>
          )
        })}
      </svg>
    </Figure>
  )
}

// ---- data flows only forward: the example's numbers riding a conveyor belt through the two layers ----

// viewBox units: a belt along the bottom, its dashes always moving right; on it, left to right, the input, layer 1,
// what layer 1 hands on, layer 2 and the output. Over it all, the loop that never happens, struck out
const CV_W = 640
const CV_H = 214
const CV_BELT_Y = 176 // the belt's top
const CV_BELT_H = 8
const CV_BELT_ENDS = [8, 632]
const CV_BELT_DASH = 10 // the dashes moving along the belt, and the gaps between them
const CV_BELT_SECONDS = 0.6 // for the dashes to move on by one dash and gap
const CV_ROLLER_R = 4 // the rollers under the belt
const CV_ROLLER_PITCH = 48
const CV_CELLS_TOP = CV_BELT_Y - 4 - CELL_H // the numbers ride on the belt
const CV_NAME_Y = CV_CELLS_TOP - 14 // and their names sit over them
const CV_STATION_TOP = 98 // the layers' boxes, standing on the belt
const CV_STATION_NAME = 22 // a layer's name, this far under its box's top
const CV_STATION_FIRST = 42 // what it does, from here
const CV_STATION_LINE = 15 // a line apart
const CV_LOOP_TOP = 18 // the struck-out loop's highest point
const CV_LOOP_ENDS = 88 // and where its ends come down to, over the input and the output
// left to right along the belt: the parts' left edges
const CV_X = 16
const CV_LAYER_1 = { left: 120, right: 218 }
const CV_A = 242
const CV_LAYER_2 = { left: 430, right: 528 }
const CV_U = 552
const CV_SCALE = largest([...X, ...RUN.a, ...RUN.u])

function Conveyor() {
  const moving = !useReducedMotion()
  const belt = (CV_BELT_Y + CV_BELT_Y + CV_BELT_H) / 2
  const loopFrom = CV_U + span(2) / 2
  const loopTo = CV_X + span(2) / 2
  const loopMiddle = (loopFrom + loopTo) / 2
  // as many rollers as fit under the belt, spread evenly from end to end
  const rollers = Math.floor((CV_BELT_ENDS[1] - CV_BELT_ENDS[0] - 2 * CV_BELT_H) / CV_ROLLER_PITCH) + 1
  const stations = [
    {
      ...CV_LAYER_1,
      name: "layer 1",
      lines: [
        [["W₁", W1], ["x", INPUT], [" + ", ""], ["b₁", W1]],
        [["then ", ""], ["ReLU", ACT]],
      ],
    },
    { ...CV_LAYER_2, name: "layer 2", lines: [[["W₂", W2], ["a", ACT], [" + ", ""], ["b₂", W2]]] },
  ]
  const packets = [
    { x: CV_X, values: X, name: "input", letter: "x", color: INPUT },
    { x: CV_A, values: RUN.a, name: "after layer 1", letter: "a", color: ACT },
    { x: CV_U, values: RUN.u, name: "output", letter: "u", color: SUM },
  ]
  return (
    <Figure caption="Like a conveyor belt: each layer does one simple thing to what arrives, then passes it on. Nothing goes back.">
      <svg viewBox={`0 0 ${CV_W} ${CV_H}`} className="w-full select-none">
        {/* the loop a feed-forward network never has, from the output back to the input, struck out */}
        <path
          d={`M${loopFrom},${CV_LOOP_ENDS} C${loopFrom},${CV_LOOP_TOP} ${loopTo},${CV_LOOP_TOP} ${loopTo},${CV_LOOP_ENDS}`}
          fill="none"
          strokeDasharray="4 5"
          className="stroke-muted-foreground/50"
        />
        <path
          d={`M${loopTo - 4},${CV_LOOP_ENDS - 6} L${loopTo},${CV_LOOP_ENDS} L${loopTo + 4},${CV_LOOP_ENDS - 6}`}
          fill="none"
          className="stroke-muted-foreground/50"
        />
        <text {...wordAt(loopMiddle, CV_LOOP_TOP + 22)} className="fill-muted-foreground font-mono text-[18px]">
          ✕
        </text>
        <text {...wordAt(loopMiddle, CV_LOOP_TOP + 42)} className={NAME}>
          no loops: nothing flows back
        </text>

        {/* the belt, its dashes moving right, on its rollers */}
        <rect
          x={CV_BELT_ENDS[0]}
          y={CV_BELT_Y}
          width={CV_BELT_ENDS[1] - CV_BELT_ENDS[0]}
          height={CV_BELT_H}
          rx={CV_BELT_H / 2}
          className="fill-foreground/10"
        />
        {moving && (
          <motion.path
            d={`M${CV_BELT_ENDS[0] + CV_BELT_H},${belt} H${CV_BELT_ENDS[1] - CV_BELT_H}`}
            strokeDasharray={`${CV_BELT_DASH} ${CV_BELT_DASH}`}
            className="stroke-foreground/25"
            strokeWidth={2}
            initial={{ strokeDashoffset: 0 }}
            animate={{ strokeDashoffset: -2 * CV_BELT_DASH }}
            transition={{ duration: CV_BELT_SECONDS, repeat: Infinity, ease: "linear" }}
          />
        )}
        {Array.from({ length: rollers }, (_, k) => (
          <circle
            key={k}
            cx={CV_BELT_ENDS[0] + CV_BELT_H + (k * (CV_BELT_ENDS[1] - CV_BELT_ENDS[0] - 2 * CV_BELT_H)) / (rollers - 1)}
            cy={CV_BELT_Y + CV_BELT_H + CV_ROLLER_R + 3}
            r={CV_ROLLER_R}
            fill="none"
            className="stroke-foreground/20"
          />
        ))}

        {/* the layers, standing on the belt: each one's name, and what it does */}
        {stations.map(({ left, right, name, lines }) => (
          <g key={name}>
            <rect x={left} y={CV_STATION_TOP} width={right - left} height={CV_BELT_Y - CV_STATION_TOP} rx={8} className="fill-card stroke-foreground/30" />
            <text {...wordAt((left + right) / 2, CV_STATION_TOP + CV_STATION_NAME)} className="fill-foreground font-mono text-[12px]">
              {name}
            </text>
            {lines.map((parts, l) => (
              <text
                key={l}
                {...wordAt((left + right) / 2, CV_STATION_TOP + CV_STATION_FIRST + l * CV_STATION_LINE)}
                className="fill-muted-foreground font-mono text-[11px]"
              >
                {parts.map(([text, color], k) => (
                  <tspan key={k} style={color ? { fill: color } : undefined}>
                    {text}
                  </tspan>
                ))}
              </text>
            ))}
          </g>
        ))}

        {/* the numbers riding the belt, each named over it */}
        {packets.map(({ x, values, name, letter, color }) => (
          <g key={letter}>
            <text x={x + span(values.length) / 2} y={CV_NAME_Y} textAnchor="middle" className={NAME}>
              {name} <tspan style={{ fill: color }}>{letter}</tspan>
            </text>
            <CellRow x={x} top={CV_CELLS_TOP} values={values} color={color} scale={CV_SCALE} />
          </g>
        ))}
      </svg>
    </Figure>
  )
}

// ---- each layer a row of neurons: every number feeding every neuron in the next layer ----

// viewBox units: a column of boxes for each of x, z, a and u, flowing right, each named over it; the weights' lines
// fan out from x to z and back in from a to u, and ReLU's run straight from z to a. Brackets along the bottom
const NW_W = 640
const NW_WORD_Y = 20 // each column's name, in words
const NW_LETTER_Y = 36 // and its letter, under the words
const NW_TOP = 56 // the first of layer 1's 4 boxes
const NW_ROW = 40 // between them: room for ReLU's name between two of its lines
const NW_SPREAD = 60 // between the 2 boxes at each end, centred on the middle ones
const NW_X = 54 // the columns' left edges: x, z, a and u
const NW_Z = 224
const NW_A = 378
const NW_U = 548
const NW_GROUP_GAP = 8 // each bracket stops this far short of the next
const NW_GROUP_Y = NW_TOP + 3 * NW_ROW + CELL_H + 22 // the brackets, under the boxes
const NW_H = NW_GROUP_Y + 34

const nwMiddle = NW_TOP + (3 * NW_ROW + CELL_H) / 2
const nwHidden = (j: number) => NW_TOP + j * NW_ROW + CELL_H / 2 // a middle row's height
const nwEnd = (i: number) => nwMiddle + (i - 0.5) * NW_SPREAD // and an end row's
const NW_SUM_SCALE = largest([...RUN.z, ...RUN.u])
// the names over the columns, and over the lines between them
const NW_NAMES = [
  { x: NW_X + CELL_W / 2, word: "input", letter: "x", color: INPUT },
  { x: (NW_X + CELL_W + NW_Z) / 2, word: "weights", letter: "W₁", color: W1 },
  { x: NW_Z + CELL_W / 2, word: "sums", letter: "z", color: SUM },
  { x: (NW_Z + CELL_W + NW_A) / 2, word: "function", letter: "ReLU", color: ACT },
  { x: NW_A + CELL_W / 2, word: "activations", letter: "a", color: ACT },
  { x: (NW_A + CELL_W + NW_U) / 2, word: "weights", letter: "W₂", color: W2 },
  { x: NW_U + CELL_W / 2, word: "output", letter: "u", color: SUM },
]
const NW_GROUPS = [
  { name: "layer 1: 4 neurons", from: NW_X, to: NW_Z + CELL_W, color: W1 },
  { name: "activation", from: NW_Z + CELL_W + NW_GROUP_GAP, to: NW_A + CELL_W, color: ACT },
  { name: "layer 2: 2 neurons", from: NW_A + CELL_W + NW_GROUP_GAP, to: NW_U + CELL_W, color: W2 },
]

function Network() {
  // with reduced motion the lines stay still
  const moving = !useReducedMotion()
  return (
    <Figure caption="Every number feeds every neuron in the next layer, and ReLU takes each sum on its own. A line is as thick as its weight is big.">
      <svg viewBox={`0 0 ${NW_W} ${NW_H}`} className="w-full select-none">
        {NW_NAMES.map(({ x, word, letter, color }) => (
          <g key={word + letter}>
            <text x={x} y={NW_WORD_Y} textAnchor="middle" className={NAME}>
              {word}
            </text>
            <text x={x} y={NW_LETTER_Y} textAnchor="middle" fill={color} className="font-mono text-[12px]">
              {letter}
            </text>
          </g>
        ))}

        {/* layer 1's weights, every number of x to every sum; ReLU, each sum to its own activation; and layer 2's
            weights, every activation to every number of u */}
        {W1_ROWS.map((row, j) =>
          row.map((w, i) => (
            <Wire
              key={`w1-${j}-${i}`}
              from={{ x: NW_X + CELL_W + GAP, y: nwEnd(i) }}
              to={{ x: NW_Z - GAP, y: nwHidden(j) }}
              color={W1}
              width={weightWidth(w, W1_SCALE)}
              opacity={weightOpacity(w, W1_SCALE)}
              moving={moving && w !== 0}
            />
          )),
        )}
        {RUN.z.map((_, j) => (
          <Wire
            key={`relu-${j}`}
            from={{ x: NW_Z + CELL_W + GAP, y: nwHidden(j) }}
            to={{ x: NW_A - GAP, y: nwHidden(j) }}
            color={ACT}
            arrow
            moving={moving}
          />
        ))}
        {W2_ROWS.map((row, k) =>
          row.map((w, j) => (
            <Wire
              key={`w2-${k}-${j}`}
              from={{ x: NW_A + CELL_W + GAP, y: nwHidden(j) }}
              to={{ x: NW_U - GAP, y: nwEnd(k) }}
              color={W2}
              width={weightWidth(w, W2_SCALE)}
              opacity={weightOpacity(w, W2_SCALE)}
              moving={moving && w !== 0}
            />
          )),
        )}

        {/* the boxes, each with its number from the example */}
        {X.map((v, i) => (
          <Cell key={`x-${i}`} at={{ x: NW_X + CELL_W / 2, y: nwEnd(i) }} value={v} color={INPUT} scale={largest(X)} />
        ))}
        {RUN.z.map((v, j) => (
          <Cell key={`z-${j}`} at={{ x: NW_Z + CELL_W / 2, y: nwHidden(j) }} value={v} color={SUM} scale={NW_SUM_SCALE} />
        ))}
        {RUN.a.map((v, j) => (
          <Cell key={`a-${j}`} at={{ x: NW_A + CELL_W / 2, y: nwHidden(j) }} value={v} color={ACT} scale={NW_SUM_SCALE} />
        ))}
        {RUN.u.map((v, k) => (
          <Cell key={`u-${k}`} at={{ x: NW_U + CELL_W / 2, y: nwEnd(k) }} value={v} color={SUM} scale={NW_SUM_SCALE} />
        ))}

        {NW_GROUPS.map((g) => (
          <Bracket key={g.name} {...g} y={NW_GROUP_Y} />
        ))}
      </svg>
    </Figure>
  )
}

// ---- inside a layer: its weights times its input plus its biases, worked out a row at a time, then ReLU if it follows ----

type LayerStepsProps = {
  inputs: number[]
  input: { name: string; letter: string; color: string }
  weights: number[][]
  biases: number[]
  weight: { letter: string; bias: string; color: string }
  output: { name: string; letter: string }
  // the activation function after the layer, and what it gives back
  activation?: { name: string; letter: string }
  // one for the opening, one for each row, and one for the activation function
  captions: string[]
  // how long a row's calculation lasts: more numbers take longer to fly up
  rowBeats: number
}

const LAYER_1: LayerStepsProps = {
  inputs: X,
  input: { name: "input", letter: "x", color: INPUT },
  weights: W1_ROWS,
  biases: B1,
  weight: { letter: "W₁", bias: "b₁", color: W1 },
  output: { name: "weighted sums", letter: "z" },
  activation: { name: "after ReLU", letter: "a" },
  captions: [
    "layer 1: 4 neurons, each with a row of weights in W₁ and a bias in b₁",
    "neuron 1: its 2 weights times x, added up, plus its bias",
    "neuron 2 the same, with its own weights and bias",
    "neuron 3: this one comes out negative",
    "neuron 4: negative too. Every neuron used all of x",
    "ReLU on each number on its own: negatives become 0, the rest pass through",
  ],
  rowBeats: 7,
}

const LAYER_2: LayerStepsProps = {
  inputs: RUN.a,
  input: { name: "activations", letter: "a", color: ACT },
  weights: W2_ROWS,
  biases: B2,
  weight: { letter: "W₂", bias: "b₂", color: W2 },
  output: { name: "output", letter: "u" },
  captions: [
    "layer 2: 2 neurons, each with 4 weights, one for each activation",
    "neuron 1: its 4 weights times a, added up, plus its bias",
    "neuron 2 the same: the network's 2 outputs",
  ],
  rowBeats: 9,
}

// viewBox units: the calculation along the top. Under it, flowing right along each row: its weights, the inputs (one
// row of them, level with the middle of the rows), its bias, its weighted sum, and ReLU and its activation
const LS_W = 640
const LS_CALC_Y = 24
const LS_NAME_Y = 66 // the parts' names, over them
const LS_TOP = 80 // the first row's cells
const LS_ROW = 32 // from one row to the next
const LS_SIGN = 48 // between two parts, holding the sign between them, and room for their names
const LS_EQUALS = 68 // the gap holding the =, wider: the weighted sums' name is the longest
const LS_RELU = 130 // the length of ReLU's lines, from the weighted sums to the activations
const LS_RING = 3 // how far the outline round what a step uses sits outside its cells
const LS_CAPTION = 34 // from the last row's bottom to the caption
const LS_BOTTOM = 14 // under the caption
const ACTIVATING = 4 // beats: ReLU's lines stream, then the activations rise in
const ACTIVATED_AT = 1 // seconds into that step

// where everything goes: the parts' left edges, left to right, with the whole lot centred
function layerLayout({ inputs, weights, activation }: LayerStepsProps) {
  const [ins, outs] = [inputs.length, weights.length]
  const x = span(ins) + LS_SIGN
  const b = x + span(ins) + LS_SIGN
  const z = b + CELL_W + LS_EQUALS
  const a = z + CELL_W + LS_RELU
  const left = (LS_W - (activation ? a + CELL_W : z + CELL_W)) / 2
  const at = { w: left, x: left + x, b: left + b, z: left + z, a: left + a }
  const top = (j: number) => LS_TOP + j * LS_ROW
  const bottom = top(outs - 1) + CELL_H
  const middle = (LS_TOP + bottom) / 2
  return {
    at,
    top,
    middle,
    xTop: middle - CELL_H / 2,
    weight: (j: number, i: number) => cellAt(at.w + i * PITCH, top(j)),
    input: (i: number) => cellAt(at.x + i * PITCH, middle - CELL_H / 2),
    bias: (j: number) => cellAt(at.b, top(j)),
    sum: (j: number) => cellAt(at.z, top(j)),
    act: (j: number) => cellAt(at.a, top(j)),
    height: bottom + LS_CAPTION + LS_BOTTOM,
    caption: bottom + LS_CAPTION,
  }
}

function LayerSteps(props: LayerStepsProps) {
  const { inputs, input, weights, biases, weight, output, activation, captions, rowBeats } = props
  const ref = useRef<SVGSVGElement>(null)
  const L = layerLayout(props)
  const [ins, outs] = [inputs.length, weights.length]
  const sums = linear(weights, biases, inputs)
  const acts = sums.map(relu)

  // it opens on the weights, biases and inputs; a step works out each row's weighted sum; then, if one follows, a step
  // runs them all through the activation function
  const clock = beatClock([OPENING, ...sums.map(() => rowBeats), ...(activation ? [ACTIVATING] : [])])
  const { tick, live, controls } = useBeatSteps(ref, clock)
  const now = (t: number) => live && tick === t
  const sumStep = (j: number) => 1 + j
  const actStep = 1 + outs
  const working = sums.findIndex((_, j) => now(sumStep(j)))
  const activating = !!activation && now(actStep)

  // each row's calculation: its weights fly up first, then the inputs they multiply, then its bias
  const calcs: Piece[][] = [
    [],
    ...weights.map((row, j): Piece[] => [
      ...row.flatMap((w, i): Piece[] => [
        ...(i > 0 ? [" + "] : []),
        ...bracketed(w, { text: fmt(w), from: L.weight(j, i), color: weight.color, rank: i }),
        " × ",
        ...bracketed(inputs[i], { text: fmt(inputs[i]), from: L.input(i), color: input.color, rank: ins + i }),
      ]),
      " + ",
      ...bracketed(biases[j], { text: fmt(biases[j]), from: L.bias(j), color: weight.color, rank: 2 * ins }),
      " = ",
      { text: fmt(sums[j]), to: L.sum(j), color: SUM },
    ]),
  ]

  // the names over the parts, each with its letter in its colour, and the signs between them
  const names = [
    { x: L.at.w + span(ins) / 2, name: "weights", letter: weight.letter, color: weight.color },
    { x: L.at.x + span(ins) / 2, name: input.name, letter: input.letter, color: input.color },
    { x: L.bias(0).x, name: "biases", letter: weight.bias, color: weight.color },
    { x: L.sum(0).x, name: output.name, letter: output.letter, color: SUM },
    ...(activation ? [{ x: L.act(0).x, name: activation.name, letter: activation.letter, color: ACT }] : []),
  ]
  const signs = [
    { sign: "×", x: (L.at.w + span(ins) + L.at.x) / 2 },
    { sign: "+", x: (L.at.x + span(ins) + L.at.b) / 2 },
    { sign: "=", x: (L.at.b + CELL_W + L.at.z) / 2 },
  ]
  const weightScale = largest(weights.flat())
  const sumScale = largest(sums)
  const reluSpot = { x: (L.at.z + CELL_W + L.at.a) / 2, y: L.middle }

  // an outline round what a step uses, in the colour of what it holds, gliding from row to row
  const ring = (x: number, top: number, width: number, height: number, shown: boolean, color: string) => (
    <rect
      width={width + 2 * LS_RING}
      height={height + 2 * LS_RING}
      rx={6}
      fill="none"
      strokeWidth={1.5}
      stroke={color}
      className="pointer-events-none"
      style={{
        transform: `translate(${x - LS_RING}px, ${top - LS_RING}px)`,
        opacity: shown ? 1 : 0,
        transition: "transform 300ms ease-out, opacity 300ms",
      }}
    />
  )
  const row = Math.max(working, 0)
  const column = L.top(outs - 1) + CELL_H - L.top(0) // the height of a column of all the rows

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${LS_W} ${L.height}`} className="w-full select-none">
        {names.map(({ x, name, letter, color }) => (
          <text key={letter} x={x} y={LS_NAME_Y} textAnchor="middle" className={NAME}>
            {name} <tspan style={{ fill: color }}>{letter}</tspan>
          </text>
        ))}
        {signs.map(({ sign, x }) => (
          <text key={sign} {...wordAt(x, L.middle)} className="fill-muted-foreground font-mono text-[16px]">
            {sign}
          </text>
        ))}

        {/* each row, flowing right: its weights and bias, then its weighted sum and activation as they're worked out */}
        {weights.map((ws, j) => (
          <g key={j}>
            {ws.map((w, i) => (
              <Cell key={i} at={L.weight(j, i)} value={w} color={weight.color} scale={weightScale} />
            ))}
            <Cell at={L.bias(j)} value={biases[j]} color={weight.color} scale={weightScale} />
            <EmptyCell at={L.sum(j)} />
            {tick >= sumStep(j) && (
              <Landing landing={now(sumStep(j))} terms={termsOf(calcs[sumStep(j)])}>
                <Cell at={L.sum(j)} value={sums[j]} color={SUM} scale={sumScale} />
              </Landing>
            )}
            {activation && (
              <>
                {/* its ReLU line streams only while the sums are going through ReLU */}
                <Wire
                  from={{ x: L.at.z + CELL_W + GAP, y: L.sum(j).y }}
                  to={{ x: L.at.a - GAP, y: L.sum(j).y }}
                  color={ACT}
                  arrow
                  moving={activating}
                />
                <EmptyCell at={L.act(j)} />
                {tick >= actStep && (
                  <motion.g
                    key={String(activating)}
                    initial={activating ? { opacity: 0, y: RISE } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...FADE, delay: ACTIVATED_AT }}
                  >
                    <Cell at={L.act(j)} value={acts[j]} color={ACT} scale={sumScale} />
                  </motion.g>
                )}
              </>
            )}
          </g>
        ))}
        {inputs.map((v, i) => (
          <Cell key={i} at={L.input(i)} value={v} color={input.color} scale={largest(inputs)} />
        ))}
        {activation && (
          <text {...wordAt(reluSpot.x, reluSpot.y)} fill={ACT} className="font-mono text-[11px]">
            ReLU
          </text>
        )}

        {/* a row's weights, the inputs, its bias and the sum they make; or every sum, and the activations ReLU makes */}
        {ring(L.at.w, L.top(row), span(ins), CELL_H, working >= 0, weight.color)}
        {ring(L.at.x, L.xTop, span(ins), CELL_H, working >= 0, input.color)}
        {ring(L.at.b, L.top(row), CELL_W, CELL_H, working >= 0, weight.color)}
        {ring(L.at.z, L.top(row), CELL_W, CELL_H, working >= 0, SUM)}
        {activation && ring(L.at.z, L.top(0), CELL_W, column, activating, SUM)}
        {activation && ring(L.at.a, L.top(0), CELL_W, column, activating, ACT)}

        {/* over the diagram, so what's picked up out of it covers where it was */}
        {working >= 0 && <Calc key={`calc-${tick}`} x={LS_W / 2} y={LS_CALC_Y} pieces={calcs[tick]} />}

        <text x={LS_W / 2} y={L.caption} textAnchor="middle" className={CAPTION}>
          {captions[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- simple classification: the example's 2 outputs read as scores for cat and dog, through softmax ----

const CLASSES = ["cat", "dog"]
const softmax = (vs: number[]) => {
  const e = vs.map((v) => Math.exp(v - Math.max(...vs)))
  const total = e.reduce((s, v) => s + v, 0)
  return e.map((v) => v / total)
}
const PROBS = softmax(RUN.u) // 0.62, 0.38
const WINNER = PROBS.indexOf(Math.max(...PROBS))

// viewBox units: a row for each class, flowing right: its name, its score, softmax's line, and its probability as a bar
const CL_W = 640
const CL_NAME_Y = 22 // the parts' names, over them
const CL_TOP = 44 // the first class's row
const CL_ROW = 44 // from one row to the next
const CL_CLASS_X = 150 // the classes' names' right edges
const CL_U = 164 // the scores
const CL_BAR_X = 340 // the bars' left ends
const CL_BAR_MAX = 230 // a probability of 1's length
const CL_PERCENT_GAP = 10 // between a bar's end and its percentage
const CL_H = CL_TOP + CL_ROW + CELL_H + 18

function Classify() {
  const rowMiddle = (k: number) => CL_TOP + k * CL_ROW + CELL_H / 2
  const softmaxX = (CL_U + CELL_W + CL_BAR_X) / 2
  return (
    <Figure caption="The 2 outputs as scores for 2 classes. Softmax turns them into probabilities, and the biggest wins.">
      <svg viewBox={`0 0 ${CL_W} ${CL_H}`} className="w-full select-none">
        <text x={CL_U + CELL_W / 2} y={CL_NAME_Y} textAnchor="middle" className={NAME}>
          scores <tspan fill={SUM}>u</tspan>
        </text>
        <text x={softmaxX} y={CL_NAME_Y} textAnchor="middle" className={NAME}>
          softmax
        </text>
        <text x={CL_BAR_X + CL_BAR_MAX / 2} y={CL_NAME_Y} textAnchor="middle" className={NAME}>
          probabilities
        </text>
        {RUN.u.map((score, k) => {
          const won = k === WINNER
          const y = rowMiddle(k)
          return (
            <g key={CLASSES[k]}>
              <text
                x={CL_CLASS_X}
                y={y}
                dy="0.35em"
                textAnchor="end"
                className={cn("font-mono text-[12px]", won ? "fill-foreground" : "fill-muted-foreground")}
              >
                {CLASSES[k]}
              </text>
              <Cell at={{ x: CL_U + CELL_W / 2, y }} value={score} color={SUM} scale={largest(RUN.u)} />
              <Wire from={{ x: CL_U + CELL_W + GAP, y }} to={{ x: CL_BAR_X - GAP, y }} color={ACT} arrow />
              <rect
                x={CL_BAR_X}
                y={y - CELL_H / 2}
                width={PROBS[k] * CL_BAR_MAX}
                height={CELL_H}
                rx={4}
                fill={ACT}
                fillOpacity={won ? 0.8 : 0.3}
              />
              <text
                x={CL_BAR_X + PROBS[k] * CL_BAR_MAX + CL_PERCENT_GAP}
                y={y}
                dy="0.35em"
                className={cn("font-mono text-[12px]", won ? "fill-foreground" : "fill-muted-foreground")}
              >
                {Math.round(PROBS[k] * 100)}%{won && ` ← ${CLASSES[k]}`}
              </text>
            </g>
          )
        })}
      </svg>
    </Figure>
  )
}

// ---- learning curves: a tiny network, 1 input, 3 neurons and 1 output, with and without ReLU between its layers ----

// layer 1's weights and biases, one of each per neuron, and layer 2's, which add the neurons up
const BEND_W1 = [1, 1, 1]
const BEND_B1 = [1, 0, -1]
const BEND_W2 = [1, -2, 1.5]
const BEND_B2 = 0
// the network's output for one input: with ReLU between the layers, or with nothing
const bendOut = (x: number, bent: boolean) =>
  BEND_W1.reduce((sum, w, j) => {
    const z = w * x + BEND_B1[j]
    return sum + BEND_W2[j] * (bent ? relu(z) : z)
  }, BEND_B2)

// viewBox units: two plots side by side, each with its title over it
const BD_W = 640
const BD_H = 210
const BD_PANEL_W = 290 // each plot's width, axes' names included
const BD_PANEL_GAP = 60
const BD_TITLE_Y = 18
const BD_TOP = 40 // the plots' top
const BD_PLOT_H = 140
const BD_X_RANGE = [-2, 3] // the inputs plotted
const BD_Y_RANGE = [-1.6, 1.6] // and the outputs
const BD_PAD = 18 // room inside each plot's left edge for the up axis's name
const BD_X_PAST = 10 // the across axis runs this far past the plot, for its name
const BD_Y_PAST = 6 // and the up axis this far over it
const BD_SAMPLES = 100 // points along each line
const BD_PANELS = [
  { title: "no activation function", bent: false },
  { title: "ReLU between the layers", bent: true },
]

function Bends() {
  return (
    <Figure caption="The same weights, with and without ReLU between the layers. Without it, the network can only draw a straight line.">
      <svg viewBox={`0 0 ${BD_W} ${BD_H}`} className="w-full select-none">
        {BD_PANELS.map(({ title, bent }, k) => {
          const left = k * (BD_PANEL_W + BD_PANEL_GAP) + BD_PAD
          const right = k * (BD_PANEL_W + BD_PANEL_GAP) + BD_PANEL_W - BD_X_PAST
          const sx = (x: number) => left + ((x - BD_X_RANGE[0]) / (BD_X_RANGE[1] - BD_X_RANGE[0])) * (right - left)
          const sy = (y: number) => BD_TOP + ((BD_Y_RANGE[1] - y) / (BD_Y_RANGE[1] - BD_Y_RANGE[0])) * BD_PLOT_H
          const points = Array.from({ length: BD_SAMPLES + 1 }, (_, i) => {
            const x = BD_X_RANGE[0] + (i / BD_SAMPLES) * (BD_X_RANGE[1] - BD_X_RANGE[0])
            return `${sx(x)},${sy(bendOut(x, bent))}`
          })
          return (
            <g key={title}>
              <text x={(left + right) / 2} y={BD_TITLE_Y} textAnchor="middle" className="fill-foreground font-mono text-[12px]">
                {title}
              </text>
              {/* the axes: the lines through 0, each run a little past the plot and named at its far end */}
              <line x1={left} x2={right + BD_X_PAST} y1={sy(0)} y2={sy(0)} className="stroke-foreground/25" />
              <line x1={sx(0)} x2={sx(0)} y1={BD_TOP - BD_Y_PAST} y2={BD_TOP + BD_PLOT_H} className="stroke-foreground/25" />
              <text x={right + BD_X_PAST} y={sy(0) + 14} textAnchor="end" className={TICK}>
                input
              </text>
              <text x={sx(0) - 4} y={BD_TOP - BD_Y_PAST} dy="0.7em" textAnchor="end" className={TICK}>
                output
              </text>
              <polyline points={points.join(" ")} fill="none" stroke={SUM} strokeWidth={2.5} strokeLinejoin="round" />
            </g>
          )
        })}
      </svg>
    </Figure>
  )
}

// ---- inside transformers: a sentence's tokens, each through the same network in its own lane ----

const TOKENS = [
  { word: "my", x: X },
  { word: "dog", x: [-1, 2] },
  { word: "is", x: [1, 2] },
  { word: "great", x: [1, -1] },
].map((t) => ({ ...t, ...feedForward(t.x) }))

// viewBox units: a lane for each token, flowing right: its word, its 2 numbers, the network, and the 2 numbers out. The
// network is one box across every lane, with the same small drawing of it in each
const ET_W = 640
const ET_NAME_Y = 24 // the parts' names, over them
const ET_TOP = 50 // the first lane's cells
const ET_LANE = 58 // from one lane to the next
const ET_WORD_X = 64 // the words' right edges
const ET_X = 78 // the first input cell
const ET_BOX = { left: 236, right: 430 } // the network's box
const ET_BOX_PAD = 16 // the box reaches this far above the first lane and below the last
const ET_NET = { in: 34, mid: 97, out: 160 } // the small drawing's columns, from the box's left edge
const ET_NODE_R = 3.5
const ET_MID_GAP = 10 // between the drawing's middle nodes
const ET_END_GAP = 16 // and between its end nodes
const ET_U = 486 // the first output cell
const ET_H = ET_TOP + 3 * ET_LANE + CELL_H + ET_BOX_PAD + 12

const etLane = (k: number) => ET_TOP + k * ET_LANE + CELL_H / 2 // the middle of token k's lane
const etMid = (k: number, j: number) => etLane(k) + (j - 1.5) * ET_MID_GAP
const etEnd = (k: number, i: number) => etLane(k) + (i - 0.5) * ET_END_GAP
const ET_ACT_SCALE = largest(TOKENS.flatMap((t) => t.a))
const ET_U_SCALE = largest(TOKENS.flatMap((t) => t.u))
const ET_X_SCALE = largest(TOKENS.flatMap((t) => t.x))

function EveryToken() {
  const moving = !useReducedMotion()
  const net = (k: number) => {
    const [cin, cmid, cout] = [ET_BOX.left + ET_NET.in, ET_BOX.left + ET_NET.mid, ET_BOX.left + ET_NET.out]
    const t = TOKENS[k]
    return (
      <g>
        {W1_ROWS.map((row, j) =>
          row.map((w, i) => (
            <line
              key={`w1-${j}-${i}`}
              x1={cin}
              y1={etEnd(k, i)}
              x2={cmid}
              y2={etMid(k, j)}
              stroke={W1}
              strokeOpacity={weightOpacity(w, W1_SCALE)}
              strokeWidth={weightWidth(w, W1_SCALE) / 1.5}
            />
          )),
        )}
        {W2_ROWS.map((row, o) =>
          row.map((w, j) => (
            <line
              key={`w2-${o}-${j}`}
              x1={cmid}
              y1={etMid(k, j)}
              x2={cout}
              y2={etEnd(k, o)}
              stroke={W2}
              strokeOpacity={weightOpacity(w, W2_SCALE)}
              strokeWidth={weightWidth(w, W2_SCALE) / 1.5}
            />
          )),
        )}
        {/* its middle nodes lit as brightly as this token's activations: the same wiring, different ones light up */}
        {t.a.map((a, j) => (
          <circle
            key={j}
            cx={cmid}
            cy={etMid(k, j)}
            r={ET_NODE_R}
            fill={ACT}
            fillOpacity={0.1 + 0.9 * (a / ET_ACT_SCALE)}
            stroke={ACT}
            strokeOpacity={0.6}
          />
        ))}
        {[0, 1].map((i) => (
          <g key={i}>
            <circle cx={cin} cy={etEnd(k, i)} r={ET_NODE_R} fill={INPUT} />
            <circle cx={cout} cy={etEnd(k, i)} r={ET_NODE_R} fill={SUM} />
          </g>
        ))}
      </g>
    )
  }

  return (
    <Figure caption="Every token goes through the same weights, in its own lane. Which middle numbers light up depends on the token.">
      <svg viewBox={`0 0 ${ET_W} ${ET_H}`} className="w-full select-none">
        <text x={ET_X + span(2) / 2} y={ET_NAME_Y} textAnchor="middle" className={NAME}>
          token in <tspan fill={INPUT}>x</tspan>
        </text>
        <text x={(ET_BOX.left + ET_BOX.right) / 2} y={ET_NAME_Y} textAnchor="middle" className={NAME}>
          the same <tspan fill={W1}>W₁</tspan>, <tspan fill={ACT}>ReLU</tspan>, <tspan fill={W2}>W₂</tspan> for each
        </text>
        <text x={ET_U + span(2) / 2} y={ET_NAME_Y} textAnchor="middle" className={NAME}>
          token out <tspan fill={SUM}>u</tspan>
        </text>

        {/* the network: one box across every lane, split into lanes */}
        <rect
          x={ET_BOX.left}
          y={ET_TOP - ET_BOX_PAD}
          width={ET_BOX.right - ET_BOX.left}
          height={3 * ET_LANE + CELL_H + 2 * ET_BOX_PAD}
          rx={12}
          fill="none"
          className="stroke-foreground/20"
        />
        {TOKENS.slice(1).map((_, k) => (
          <line
            key={k}
            x1={ET_BOX.left}
            x2={ET_BOX.right}
            y1={(etLane(k) + etLane(k + 1)) / 2}
            y2={(etLane(k) + etLane(k + 1)) / 2}
            strokeDasharray="3 4"
            className="stroke-foreground/15"
          />
        ))}

        {TOKENS.map((t, k) => (
          <g key={t.word}>
            <text x={ET_WORD_X} y={etLane(k)} dy="0.35em" textAnchor="end" className="fill-foreground font-mono text-[12px]">
              {t.word}
            </text>
            <CellRow x={ET_X} top={etLane(k) - CELL_H / 2} values={t.x} color={INPUT} scale={ET_X_SCALE} />
            <Wire
              from={{ x: ET_X + span(2) + GAP, y: etLane(k) }}
              to={{ x: ET_BOX.left - GAP, y: etLane(k) }}
              color={INPUT}
              arrow
              moving={moving}
            />
            {net(k)}
            <Wire
              from={{ x: ET_BOX.right + GAP, y: etLane(k) }}
              to={{ x: ET_U - GAP, y: etLane(k) }}
              color={SUM}
              arrow
              moving={moving}
            />
            <CellRow x={ET_U} top={etLane(k) - CELL_H / 2} values={t.u} color={SUM} scale={ET_U_SCALE} />
          </g>
        ))}
      </svg>
    </Figure>
  )
}
