import { useRef, type ReactNode, type RefObject } from "react"
import { motion, useInView, useReducedMotion } from "motion/react"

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
import { useStepLoop } from "@/notes/attention"
import {
  Calc,
  CHAR_EM,
  Landing,
  OPENING,
  landAt,
  TERM_GAP,
  TRAVEL,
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
// `moving`, dashes stream along it. With `grow` it draws in from one end to the other over that many seconds when it
// first shows, and its arrowhead shows once the line reaches it
function Wire({
  from,
  to,
  color,
  width = 1.5,
  opacity = 0.35,
  arrow = false,
  moving = false,
  grow,
}: {
  from: Spot
  to: Spot
  color: string
  width?: number
  opacity?: number
  arrow?: boolean
  moving?: boolean
  grow?: number
}) {
  const d = `M${from.x},${from.y} L${to.x},${to.y}`
  const line = { d, fill: "none", stroke: color, strokeOpacity: opacity, strokeWidth: width }
  const head = { d: arrowhead(to.x, to.y), fill: "none", stroke: color, strokeWidth: 1.5 }
  return (
    <g>
      {grow ? (
        <motion.path {...line} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: grow, ease: "easeInOut" }} />
      ) : (
        <path {...line} />
      )}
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
      {arrow &&
        (grow ? (
          <motion.path {...head} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: grow }} />
        ) : (
          <path {...head} />
        ))}
    </g>
  )
}

// a weight's line: as thick, and as strong, as the weight is big, so a 0 weight all but vanishes
const weightWidth = (w: number, scale: number) => 0.5 + 2 * (Math.abs(w) / scale)
const weightOpacity = (w: number, scale: number) => 0.12 + 0.5 * (Math.abs(w) / scale)
const W1_SCALE = largest(W1_ROWS.flat())
const W2_SCALE = largest(W2_ROWS.flat())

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
        <Locator name="fits-a-line">
          <FitsALine />
        </Locator>
      </Section>

      <Section>
        <Locator name="assumes-little-title">
          <H2>A feed-forward network assumes very little about your data</H2>
        </Locator>
        <Locator name="assumes-little">
          <Bullets
            items={[
              "It assumes very little about the order or position of your data, unlike other networks (e.g. CNNs, RNNs, attention).",
              <>
                Best for:
                <SubBullets
                  items={["Table-style data, like house size, age and price.", "Building blocks inside much bigger models."]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="best-for">
          <BestFor />
        </Locator>
        <Locator name="every-input">
          <Bullets
            items={[
              "Since there is no assumption about the order or position of your data, every input gets its own weight and we let the network learn how to combine them.",
            ]}
          />
        </Locator>
        <Locator name="own-weights">
          <OwnWeights />
        </Locator>
      </Section>

      <Section>
        <Locator name="matrix-title">
          <H2>Details inside</H2>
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
        <Locator name="activation-title">
          <H3>Activation visualization</H3>
        </Locator>
        <Locator name="activation">
          <Bullets
            items={[
              <>
                As a network, every number of <M>{texColor(INPUT, "x")}</M> has a line to every neuron, and each line carries
                one weight. A neuron multiplies each number of <M>{texColor(INPUT, "x")}</M> by its line's weight, adds them
                up with its bias, and ReLU turns that sum into its activation.
              </>,
            ]}
          />
        </Locator>
        <Locator name="layer-as-network">
          <LayerAsNetwork />
        </Locator>
        <Locator name="multiplication-title">
          <H3>Matrix multiplication visualization</H3>
        </Locator>
        <Locator name="multiplication">
          <Bullets
            items={[
              <>
                As a matrix multiplication, each neuron's weights are one row of <M>{texColor(W1, "W_1")}</M>, so{" "}
                <M>{`${texColor(W1, "W_1")}${texColor(INPUT, "x")} + ${texColor(W1, "b_1")}`}</M> works out every neuron's
                weighted sum at once. ReLU then runs on each sum on its own.
              </>,
            ]}
          />
        </Locator>
        <Locator name="layer-as-matrix">
          <LayerAsMatrix />
        </Locator>
      </Section>

      <Section>
        <Locator name="activations-title">
          <H2>Activations functions are critical to learn from data more effectively</H2>
        </Locator>
        <Locator name="activations">
          <Bullets
            items={[
              "Activations functions introduce non-linearity - this lets a network learn non linear decision boundaries and far more complicated patterns in the data.",
              <>
                Learn more in this article: <NoteLink to="/notes/activation-functions">Activation functions</NoteLink>.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="faq-title">
          <H2>FAQ</H2>
        </Locator>
        <Locator name="faq">
          <div className="mt-4 space-y-3">
            <Locator name="where-used">
              <Accordion title="Where are feed-forward networks used?">
                <Locator name="classification">
                  <SubBullets
                    items={[
                      <>
                        <strong className="text-foreground">For simple classification.</strong> To sort things into classes, give the output layer
                        one neuron per class. Say the 2 inputs describe an animal, and the 2 outputs are scores for cat
                        and dog.
                        <SubBullets
                          items={[
                            <>
                              <NoteLink to="/notes/softmax">Softmax</NoteLink> turns the scores into probabilities that
                              add up to 1, and the biggest wins.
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
                <Locator name="curves">
                  <SubBullets
                    items={[
                      <>
                        <strong className="text-foreground">For learning curves, not just straight lines.</strong> Without an activation
                        function, every layer only multiplies and adds. However many layers are stacked, the whole network
                        can still only draw a straight line.
                      </>,
                      <>
                        With ReLU between the layers, it can bend. Below is a tiny network, 1 input, 3 neurons and 1
                        output, with and without ReLU. See{" "}
                        <NoteLink to="/notes/activation-functions">Activation functions</NoteLink>.
                      </>,
                    ]}
                  />
                </Locator>
                <Locator name="bends">
                  <Bends />
                </Locator>
                <Locator name="transformers">
                  <SubBullets
                    items={[
                      <>
                        <strong className="text-foreground">Inside transformers.</strong> A transformer layer has two parts. First attention,
                        where the tokens of a sentence share information. Then a feed-forward network, which works on each
                        token on its own.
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
              </Accordion>
            </Locator>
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

// ---- assumes very little: a network with no numbers, every input to every neuron and every neuron to the output,
// whose output for every input makes a straight line through the data, plotted on its right. It plays left to right:
// x, its lines, the activations, their lines, y, the arrow into the plot, and the line through the data ----

// viewBox units: on the left the network flowing right, input x, a column of activations and output y, each named over
// it, with the weights' lines between them named under them. An arrow carries y into the plot on the right
const AL_W = 640
const AL_NAME_Y = 24 // the boxes' names, over them
const AL_TOP = 40 // the first activation's box
const AL_ROW = 38 // from one activation's box to the next
const AL_NEURONS = 4
const AL_END = AL_TOP + (AL_NEURONS - 1) * AL_ROW + CELL_H // the last activation's bottom
const AL_MIDDLE = (AL_TOP + AL_END) / 2 // where x and y sit
const AL_LINES = 84 // between one column of boxes and the next, holding the weights' lines
const AL_X_X = 16 // the columns' left edges: x, the activations and y
const AL_A_X = AL_X_X + CELL_W + AL_LINES
const AL_Y_X = AL_A_X + CELL_W + AL_LINES
const AL_WEIGHTS_Y = AL_END + 22 // the weights' names, under their lines
const AL_H = AL_WEIGHTS_Y + 10
// each line's weight, only for how thick it's drawn: every line has its own
const AL_W1 = [1, 0.4, 0.8, 0.2]
const AL_W2 = [0.6, 1, 0.3, 0.7]
const alActivation = (j: number) => AL_TOP + j * AL_ROW + CELL_H / 2 // an activation's row's height

// the plot, its edges lined up with the activations' column. Its axes are its left and bottom edges, each run a little
// past it to hold its name. No numbers on either: only the shape matters
const PL_LEFT = 384
const PL_RIGHT = 586
const PL_TOP = AL_TOP
const PL_BOTTOM = AL_END
const PL_X_PAST = 48 // how far the across axis runs past the plot, to hold its name under that end
const PL_Y_PAST = 16 // and the up axis past its top, to hold its name beside that end
const PL_NAME_GAP = 6 // between an axis and its name
const PL_DOT = 4
const PL_LINE_GAP = 8 // between the line's end and its name
// the data, across and up the plot from 0 to 1: scattered either side of a straight line, which the network's output
// follows
const PL_FIT = (t: number) => 0.15 + 0.7 * t
const PL_DATA = [
  [0.06, 0.06],
  [0.15, -0.05],
  [0.24, 0.03],
  [0.33, -0.07],
  [0.42, 0.05],
  [0.51, -0.02],
  [0.6, 0.06],
  [0.69, -0.04],
  [0.78, 0.02],
  [0.9, -0.05],
].map(([t, off]) => ({ t, v: PL_FIT(t) + off }))
const plx = (t: number) => PL_LEFT + t * (PL_RIGHT - PL_LEFT)
const ply = (v: number) => PL_BOTTOM - v * (PL_BOTTOM - PL_TOP)

// the progression, one stage a tick: each part lights up in turn, left to right, and stays lit; the line through the
// data is the last
const FL_X = 1
const FL_W1 = 2
const FL_A = 3
const FL_W2 = 4
const FL_Y = 5
const FL_ARROW = 6
const FL_LINE = 7
const FL_TICK = 0.3 // seconds per stage, and for a line to draw in
const FL_LINE_OVER = 0.6 // and for the line through the data

// an empty box, outlined and tinted in the colour of what it would hold: faint until the progression reaches it, bright
// as it does, then lit
function Blank({ x, middle, color, at, stage }: { x: number; middle: number; color: string; at: number; stage: number }) {
  const [fill, stroke] = stage < at ? [0.03, 0.25] : stage === at ? [0.4, 1] : [0.12, 0.75]
  return (
    <rect
      x={x}
      y={middle - CELL_H / 2}
      width={CELL_W}
      height={CELL_H}
      rx={4}
      fill={color}
      stroke={color}
      strokeWidth={1.25}
      style={{ fillOpacity: fill, strokeOpacity: stroke, transition: "fill-opacity 300ms, stroke-opacity 300ms" }}
    />
  )
}

function FitsALine() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, shown, reduce } = useStepLoop(ref, FL_LINE, FL_TICK) // it plays on its own, with no controls
  // with reduced motion it's simply finished, nothing bright
  const stage = reduce ? FL_LINE + 1 : shown
  const grow = reduce ? undefined : FL_TICK
  const names = [
    { x: AL_X_X + CELL_W / 2, y: AL_NAME_Y, name: "input", letter: "x", color: INPUT },
    { x: AL_A_X + CELL_W / 2, y: AL_NAME_Y, name: "activations", letter: "a", color: ACT },
    { x: AL_Y_X + CELL_W / 2, y: AL_NAME_Y, name: "output", letter: "y", color: SUM },
    { x: (AL_X_X + CELL_W + AL_A_X) / 2, y: AL_WEIGHTS_Y, name: "weights", letter: "W₁", color: W1 },
    { x: (AL_A_X + CELL_W + AL_Y_X) / 2, y: AL_WEIGHTS_Y, name: "weights", letter: "W₂", color: W2 },
  ]
  // x to every activation, every activation to y, each line as thick as its own weight, and y into the plot. Each is
  // faint until its stage, draws in on it, and streams after
  const lines = [
    ...AL_W1.map((w, j) => ({
      from: { x: AL_X_X + CELL_W + GAP, y: AL_MIDDLE },
      to: { x: AL_A_X - GAP, y: alActivation(j) },
      color: W1,
      w,
      at: FL_W1,
    })),
    ...AL_W2.map((w, j) => ({
      from: { x: AL_A_X + CELL_W + GAP, y: alActivation(j) },
      to: { x: AL_Y_X - GAP, y: AL_MIDDLE },
      color: W2,
      w,
      at: FL_W2,
    })),
  ]
  const arrow = { from: { x: AL_Y_X + CELL_W + GAP, y: AL_MIDDLE }, to: { x: PL_LEFT - 2 * GAP, y: AL_MIDDLE } }

  return (
    <Figure caption="Each input x goes in and comes out as an output y. Drawn for every x, the outputs make a straight line through the data.">
      <svg ref={ref} viewBox={`0 0 ${AL_W} ${AL_H}`} className="w-full select-none">
        {names.map(({ x, y, name, letter, color }) => (
          <text key={letter} x={x} y={y} textAnchor="middle" className={NAME}>
            {name} <tspan style={{ fill: color }}>{letter}</tspan>
          </text>
        ))}

        {lines.map(({ from, to, color, w, at }, k) => (
          <g key={k}>
            <FaintLine from={from} to={to} />
            {stage >= at && (
              <Wire
                key={cycle}
                from={from}
                to={to}
                color={color}
                width={weightWidth(w, 1)}
                opacity={weightOpacity(w, 1)}
                moving={!reduce && stage > at}
                grow={grow}
              />
            )}
          </g>
        ))}
        <FaintLine {...arrow} />
        {stage >= FL_ARROW && <Wire key={`arrow-${cycle}`} {...arrow} color={SUM} arrow moving={!reduce && stage > FL_ARROW} grow={grow} />}
        <Blank x={AL_X_X} middle={AL_MIDDLE} color={INPUT} at={FL_X} stage={stage} />
        {AL_W1.map((_, j) => (
          <Blank key={j} x={AL_A_X} middle={alActivation(j)} color={ACT} at={FL_A} stage={stage} />
        ))}
        <Blank x={AL_Y_X} middle={AL_MIDDLE} color={SUM} at={FL_Y} stage={stage} />

        {/* the plot's axes, each named at its far end */}
        <line x1={PL_LEFT} x2={PL_RIGHT + PL_X_PAST} y1={PL_BOTTOM} y2={PL_BOTTOM} className="stroke-foreground/25" />
        <line x1={PL_LEFT} x2={PL_LEFT} y1={PL_TOP - PL_Y_PAST} y2={PL_BOTTOM} className="stroke-foreground/25" />
        <text x={PL_RIGHT + PL_X_PAST} y={PL_BOTTOM + PL_NAME_GAP} dy="0.8em" textAnchor="end" className={TICK}>
          input <tspan fill={INPUT}>x</tspan>
        </text>
        <text x={PL_LEFT - PL_NAME_GAP} y={PL_TOP - PL_Y_PAST} dy="0.8em" textAnchor="end" className={TICK}>
          output <tspan fill={SUM}>y</tspan>
        </text>

        {/* the network's output for every x: a straight line through the data, drawn in left to right, then named */}
        {stage >= FL_LINE && (
          <g key={`line-${cycle}`}>
            <motion.path
              d={`M${plx(0)},${ply(PL_FIT(0))} L${plx(1)},${ply(PL_FIT(1))}`}
              fill="none"
              stroke={SUM}
              strokeWidth={2.5}
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: FL_LINE_OVER, ease: "easeInOut" }}
            />
            <motion.text
              x={PL_RIGHT}
              y={ply(PL_FIT(1)) - PL_LINE_GAP}
              textAnchor="end"
              fill={SUM}
              className="font-mono text-[11px]"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ ...FADE, delay: FL_LINE_OVER }}
            >
              best straight line
            </motion.text>
          </g>
        )}
        {PL_DATA.map(({ t, v }) => (
          <circle key={t} cx={plx(t)} cy={ply(v)} r={PL_DOT} className="fill-foreground stroke-card" strokeWidth={1.5} />
        ))}
      </svg>
    </Figure>
  )
}

// ---- best for: two picture cards, a table and a wall of toy bricks, all in the foreground colour. The cards rise in one
// after the other as the figure comes into view. The grey bricks stay still; the feed-forward brick, its name on its
// front, keeps lifting out of its gap and dropping back in, for as long as the figure is on screen ----

// viewBox units: the two cards side by side, centred, each with its picture over its name
const BF_W = 640
const BF_H = 196
const BF_CARD_TOP = 12
const BF_CARD_W = 260
const BF_CARD_H = 172
const BF_CARD_GAP = 24 // between the cards
const BF_ART_MIDDLE = 86 // the table's middle, up and down
const BF_NAME_Y = 160 // a card's name, or the middle of its two lines
const BF_NAME_LINE = 14
const BF_COLS = 3 // the table: its columns, and its rows, the first a header
const BF_ROWS = 5
const BF_COL_W = 64
const BF_COL_GAP = 6
const BF_ROW_H = 16
const BF_ROW_PITCH = 21 // from one row's top to the next
const BF_RISE_GAP = 0.3 // seconds between one card rising in and the next
const bfCard = (k: number) => (BF_W - 2 * BF_CARD_W - BF_CARD_GAP) / 2 + k * (BF_CARD_W + BF_CARD_GAP)

// the wall, in studs (from one stud to the next is 1) and bricks: 8 long, 2 deep and 2 high. Grey bricks, but for the
// feed-forward brick in the middle of the top row
const BF_WALL = { long: 8, deep: 2, high: 2 }
type Brick = { from: number; to: number; row: number } // along the wall, and which row up, each brick the wall's depth
const BF_GREY: Brick[] = [
  { from: 0, to: 4, row: 0 },
  { from: 4, to: 8, row: 0 },
  { from: 0, to: 2, row: 1 },
  { from: 6, to: 8, row: 1 },
]
const BF_FF: Brick = { from: 2, to: 6, row: 1 }
const BF_BRICK_H = 1.2 // a brick's height, in studs
const BF_STUD_R = 0.3 // a stud's radius and height, in studs
const BF_STUD_H = 0.2
const BF_PITCH = (26 * Math.PI) / 180 // the camera faces the wall straight on, tilted this far down so its tops show
const BF_WALL_BOX = { left: 12, right: 248, top: 20, bottom: 142 } // where the wall may go, from the card's left edge
// how much of the card's colour each face takes: the rest is the foreground, so the tops are lightest. Solid, so nothing
// behind a brick shows through it
const BF_GREY_SHADES = { top: 26, front: 16 }
const BF_FF_SHADES = { top: 14, front: 9 }
const BF_FF_NAME = "fill-foreground font-mono text-[13px]" // the feed-forward brick's name, on its front
// the feed-forward brick's loop: it sits in its gap, lifts this far out, hangs there, drops back in and bounces once.
// Each keyframe's height, when it's reached as a share of the loop, and how it eases into the next
const BF_LIFT = 34
const BF_BOUNCE = 3
const BF_LOOP = 2.8 // seconds
const BF_LOOP_Y = [0, 0, -BF_LIFT, -BF_LIFT, 0, -BF_BOUNCE, 0, 0]
const BF_LOOP_TIMES = [0, 0.4, 0.56, 0.66, 0.8, 0.85, 0.9, 1]
const EASE_IN = [0.5, 0, 0.75, 0] as const
const BF_LOOP_EASE = ["linear", EASE, "linear", EASE_IN, EASE, EASE_IN, "linear"] as const

// a point on the wall, before it's scaled to the card: along the wall, back into it and up it, in studs and bricks
const bfView = (along: number, back: number, up: number): Spot => ({
  x: along,
  y: back * Math.sin(BF_PITCH) - up * BF_BRICK_H * Math.cos(BF_PITCH),
})
// the wall's scale, and its offset from the card's left edge, so it fills the box and sits in its middle
const BF_FIT = (() => {
  const corners = [0, BF_WALL.long].flatMap((a) => [0, BF_WALL.deep].flatMap((b) => [0, BF_WALL.high].map((u) => bfView(a, b, u))))
  const xs = corners.map((c) => c.x)
  const ys = corners.map((c) => c.y)
  const studTop = BF_STUD_H * Math.cos(BF_PITCH) + BF_STUD_R * Math.sin(BF_PITCH) // a top stud reaches this far over the wall
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys) - studTop, Math.max(...ys)]
  const boxW = BF_WALL_BOX.right - BF_WALL_BOX.left
  const boxH = BF_WALL_BOX.bottom - BF_WALL_BOX.top
  const scale = Math.min(boxW / (right - left), boxH / (bottom - top))
  return {
    scale,
    x: BF_WALL_BOX.left + (boxW - scale * (right - left)) / 2 - scale * left,
    y: BF_WALL_BOX.top + (boxH - scale * (bottom - top)) / 2 - scale * top,
  }
})()

function BrickShape({ brick, left, ff }: { brick: Brick; left: number; ff: boolean }) {
  const at = (along: number, back: number, up: number) => {
    const p = bfView(along, back, up)
    return { x: left + BF_FIT.x + BF_FIT.scale * p.x, y: BF_FIT.y + BF_FIT.scale * p.y }
  }
  const points = (...ps: Spot[]) => ps.map((p) => `${p.x},${p.y}`).join(" ")
  const { from, to, row } = brick
  const [back, front] = [0, BF_WALL.deep]
  const shades = ff ? BF_FF_SHADES : BF_GREY_SHADES
  const shade = (pct: number) => `color-mix(in oklch, var(--foreground) ${pct}%, var(--card))`
  const stroke = ff ? "stroke-foreground/90" : "stroke-foreground/40"
  // a stud seen from the camera: an ellipse as wide as the stud and squashed by the tilt, on a short upright side;
  // listed back row first, so the front row covers it
  const rx = BF_STUD_R * BF_FIT.scale
  const ry = rx * Math.sin(BF_PITCH)
  const studH = BF_STUD_H * BF_FIT.scale * Math.cos(BF_PITCH)
  const studs = Array.from({ length: BF_WALL.deep }, (_, b) => Array.from({ length: to - from }, (_, a) => at(from + a + 0.5, b + 0.5, row + 1))).flat()
  const name = at((from + to) / 2, front, row + 0.5) // the middle of its front

  return (
    <g strokeWidth={ff ? 1.2 : 0.9} strokeLinejoin="round">
      <polygon points={points(at(from, front, row), at(to, front, row), at(to, front, row + 1), at(from, front, row + 1))} fill={shade(shades.front)} className={stroke} />
      <polygon points={points(at(from, back, row + 1), at(to, back, row + 1), at(to, front, row + 1), at(from, front, row + 1))} fill={shade(shades.top)} className={stroke} />
      {ff && (
        <text {...wordAt(name.x, name.y)} className={BF_FF_NAME}>
          feed-forward
        </text>
      )}
      {studs.map((s, k) => (
        <g key={k}>
          <path
            d={`M${s.x - rx},${s.y} L${s.x - rx},${s.y - studH} A${rx},${ry} 0 0 0 ${s.x + rx},${s.y - studH} L${s.x + rx},${s.y} A${rx},${ry} 0 0 1 ${s.x - rx},${s.y} Z`}
            fill={shade(shades.front)}
            className={stroke}
          />
          <ellipse cx={s.x} cy={s.y - studH} rx={rx} ry={ry} fill={shade(shades.top)} className={stroke} />
        </g>
      ))}
    </g>
  )
}

function BestFor() {
  const reduce = useReducedMotion()
  const ref = useRef<SVGSVGElement>(null)
  const looping = useInView(ref, { amount: 0.5 }) && !reduce
  const tableW = BF_COLS * BF_COL_W + (BF_COLS - 1) * BF_COL_GAP
  const tableTop = BF_ART_MIDDLE - ((BF_ROWS - 1) * BF_ROW_PITCH + BF_ROW_H) / 2
  const table = (
    <g>
      {Array.from({ length: BF_ROWS }, (_, r) =>
        Array.from({ length: BF_COLS }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={bfCard(0) + (BF_CARD_W - tableW) / 2 + c * (BF_COL_W + BF_COL_GAP)}
            y={tableTop + r * BF_ROW_PITCH}
            width={BF_COL_W}
            height={BF_ROW_H}
            rx={3}
            className={r === 0 ? "fill-foreground/25 stroke-foreground/70" : "fill-foreground/5 stroke-foreground/50"}
          />
        )),
      )}
    </g>
  )
  // the feed-forward brick is drawn last, so it passes in front of the wall as it lifts out; it opens sitting in its gap
  const wall = (
    <g>
      {BF_GREY.map((b, k) => (
        <BrickShape key={k} brick={b} left={bfCard(1)} ff={false} />
      ))}
      <motion.g
        animate={looping ? { y: BF_LOOP_Y } : { y: 0 }}
        transition={looping ? { duration: BF_LOOP, times: BF_LOOP_TIMES, ease: [...BF_LOOP_EASE], repeat: Infinity } : FADE}
      >
        <BrickShape brick={BF_FF} left={bfCard(1)} ff />
      </motion.g>
    </g>
  )
  const cards = [
    { art: table, lines: ["table-style data"] },
    { art: wall, lines: ["building blocks inside", "much bigger models"] },
  ]

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${BF_W} ${BF_H}`} className="w-full select-none">
        {cards.map(({ art, lines }, k) => (
          <motion.g
            key={k}
            initial={reduce ? false : { opacity: 0, y: RISE }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ ...FADE, delay: k * BF_RISE_GAP }}
          >
            <rect x={bfCard(k)} y={BF_CARD_TOP} width={BF_CARD_W} height={BF_CARD_H} rx={10} className="fill-card stroke-foreground/20" />
            {art}
            {lines.map((line, i) => (
              <text
                key={line}
                x={bfCard(k) + BF_CARD_W / 2}
                y={BF_NAME_Y + (i - (lines.length - 1) / 2) * BF_NAME_LINE}
                dy="0.35em"
                textAnchor="middle"
                className="fill-foreground font-mono text-[11px]"
              >
                {line}
              </text>
            ))}
          </motion.g>
        ))}
      </svg>
    </Figure>
  )
}

// ---- assumes very little: a row of inputs, each with its own line, its own weight, into the output. It plays left to
// right: each input lights up and its line draws in, its weight named on it, then the output ----

// viewBox units: what it shows named on the left; the inputs in a row, each named over it, centred in the room right of
// that, and the output under their middle. Each line's name sits near its top, where the lines are still far enough
// apart for the names to sit side by side with room between them
const OW_W = 640
const OW_H = 200
const OW_TITLE_Y = 96 // the left-hand name
const OW_NOTE_Y = 114 // and what it shows, under it, a line apart
const OW_NOTE_LINE = 14
const OW_INPUTS = 6
const OW_PITCH = 80 // from one input's left edge to the next
const OW_X = 166 // the first input's left edge
const OW_INPUT_Y = 50 // the inputs' middle
const OW_NAME_GAP = 8 // between an input's top and its name
const OW_OUT_Y = 176 // the output's middle
const OW_OUT_X = OW_X + ((OW_INPUTS - 1) * OW_PITCH) / 2 // its left edge, under the inputs' middle
const OW_WEIGHTS = [1, 0.3, 0.8, 0.1, 0.7, 0.45] // each line's weight, only for how thick it's drawn
const OW_LABEL_T = 0.15 // how far down its line a weight's name sits
const OW_LABEL_TEXT = 10 // the names' size
const OW_TICK = 0.3 // seconds per stage, and for a line to draw in
const OW_OUT_AT = OW_INPUTS + 1 // the output lights up after the last input's line is in
const owInput = (i: number) => OW_X + i * OW_PITCH
// input i's line, from its bottom to the output's top
const owLine = (i: number) => ({
  from: { x: owInput(i) + CELL_W / 2, y: OW_INPUT_Y + CELL_H / 2 },
  to: { x: OW_OUT_X + CELL_W / 2, y: OW_OUT_Y - CELL_H / 2 },
})

function OwnWeights() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, shown, reduce } = useStepLoop(ref, OW_OUT_AT, OW_TICK) // it plays on its own, with no controls
  // with reduced motion it's simply finished, nothing bright
  const stage = reduce ? OW_OUT_AT + 1 : shown
  const grow = reduce ? undefined : OW_TICK
  const labelW = (text: string) => text.length * CHAR_EM * OW_LABEL_TEXT + 2 * LABEL_PAD

  return (
    <Figure caption="A feed-forward network gives every input its own weight, wherever it sits.">
      <svg ref={ref} viewBox={`0 0 ${OW_W} ${OW_H}`} className="w-full select-none">
        <text x={20} y={OW_TITLE_Y} className="fill-foreground font-mono text-[12px]">
          feed-forward
        </text>
        {["its own weight", "for every input"].map((line, k) => (
          <text key={line} x={20} y={OW_NOTE_Y + k * OW_NOTE_LINE} className={TICK}>
            {line}
          </text>
        ))}

        {/* input i lights up on stage i + 1, as its own line draws in to the output and its weight's name fades in on
            it; once in, the line streams */}
        {OW_WEIGHTS.map((w, i) => (
          <g key={i}>
            <FaintLine {...owLine(i)} />
            {stage >= i + 1 && (
              <Wire
                key={cycle}
                {...owLine(i)}
                color={W1}
                width={weightWidth(w, 1)}
                opacity={weightOpacity(w, 1)}
                moving={!reduce && stage > i + 1}
                grow={grow}
              />
            )}
          </g>
        ))}
        {OW_WEIGHTS.map((_, i) => {
          if (stage < i + 1) return null
          const { from, to } = owLine(i)
          const at = { x: from.x + OW_LABEL_T * (to.x - from.x), y: from.y + OW_LABEL_T * (to.y - from.y) }
          const text = `weight ${i + 1}`
          return (
            <motion.g
              key={`${cycle}-${i}`}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ ...FADE, delay: OW_LABEL_T * OW_TICK }}
            >
              <rect
                x={at.x - labelW(text) / 2}
                y={at.y - LABEL_H / 2}
                width={labelW(text)}
                height={LABEL_H}
                rx={4}
                stroke={W1}
                className="fill-card"
              />
              <text {...wordAt(at.x, at.y)} fill={W1} style={{ fontSize: OW_LABEL_TEXT }} className="font-mono">
                {text}
              </text>
            </motion.g>
          )
        })}
        {OW_WEIGHTS.map((_, i) => (
          <g key={i}>
            <text
              x={owInput(i) + CELL_W / 2}
              y={OW_INPUT_Y - CELL_H / 2 - OW_NAME_GAP}
              textAnchor="middle"
              fill={INPUT}
              style={{ fontSize: OW_LABEL_TEXT }}
              className="font-mono"
            >
              input {i + 1}
            </text>
            <Blank x={owInput(i)} middle={OW_INPUT_Y} color={INPUT} at={i + 1} stage={stage} />
          </g>
        ))}
        <Blank x={OW_OUT_X} middle={OW_OUT_Y} color={SUM} at={OW_OUT_AT} stage={stage} />
      </svg>
    </Figure>
  )
}

// ---- inside a layer: layer 1 drawn twice, as a network and as a matrix multiplication. In each, a step works out
// one neuron, its numbers flying up into a calculation and its sum landing back down; then a step runs every sum
// through ReLU ----

const ROW_BEATS = 7 // a neuron's step: its 5 numbers fly up, and its sum lands back down
const ACTIVATING = 4 // beats: ReLU's lines are drawn, then the activations rise in
const ACTIVATED_AT = 1 // seconds into that step
// one step for the opening, one for each neuron, and one for ReLU
const LAYER_CLOCK = beatClock([OPENING, ...W1_ROWS.map(() => ROW_BEATS), ACTIVATING])
const sumStep = (j: number) => 1 + j
const ACT_STEP = 1 + W1_ROWS.length
const NETWORK_CAPTIONS = [
  "one input x, 2 numbers, into a layer of 4 neurons",
  "neuron 1: each line is a weight times a number of x; add them, plus the bias",
  "neuron 2: its own lines and its own bias",
  "neuron 3: this one comes out negative",
  "neuron 4: negative too. Every neuron used all of x",
  "ReLU on each sum on its own: negatives become 0, the rest pass through",
]
const MATRIX_CAPTIONS = [
  "W₁ holds a row of weights for each of the layer's 4 neurons",
  "row 1: each weight times the number of x it lines up with, plus the bias",
  "row 2: its own weights and its own bias",
  "row 3: this one comes out negative",
  "row 4: negative too. Every row used all of x",
  "ReLU on each sum on its own: negatives become 0, the rest pass through",
]

// both figures, viewBox units: the calculation along the top, the parts' names under it, a row for each neuron, and the
// step's caption at the bottom
const LAYER_W = 640
const LAYER_CALC_Y = 24
const LAYER_NAME_Y = 66 // the parts' names
const LAYER_TOP = 80 // the first neuron's row
const ROW = 32 // from one neuron's row to the next
const LAYER_END = LAYER_TOP + (W1_ROWS.length - 1) * ROW + CELL_H // the last row's bottom
const LAYER_MIDDLE = (LAYER_TOP + LAYER_END) / 2
const LAYER_CAPTION_Y = LAYER_END + 34
const LAYER_H = LAYER_CAPTION_Y + 14
const RING = 3 // how far the outline round what a step uses sits outside its cells
const rowTop = (j: number) => LAYER_TOP + j * ROW

// the matrix multiplication, flowing right along each row: its weights, the input (a column of it, centred on the
// rows), its bias, its weighted sum, and ReLU and its activation
const LM_SIGN = 48 // between two parts, holding the sign between them, and room for their names
const LM_EQUALS = 68 // the gap holding the =, wider: the weighted sums' name is the longest
const LM_RELU = 130 // the length of ReLU's lines, from the weighted sums to the activations
// the parts' left edges, left to right, with the whole lot centred: weights, input, biases, sums and activations. The
// sums and activations are in the same columns in the network
const LM_W_X = (LAYER_W - (span(X.length) + 2 * LM_SIGN + 4 * CELL_W + LM_EQUALS + LM_RELU)) / 2
const LM_X_X = LM_W_X + span(X.length) + LM_SIGN
const LM_B_X = LM_X_X + CELL_W + LM_SIGN
const Z_X = LM_B_X + CELL_W + LM_EQUALS
const A_X = Z_X + CELL_W + LM_RELU
const lmWeight = (j: number, i: number) => cellAt(LM_W_X + i * PITCH, rowTop(j))
const lmInput = (i: number): Spot => ({ x: LM_X_X + CELL_W / 2, y: LAYER_MIDDLE + (i - (X.length - 1) / 2) * ROW })
const lmBias = (j: number) => cellAt(LM_B_X, rowTop(j))
const sumAt = (j: number) => cellAt(Z_X, rowTop(j))
const actAt = (j: number) => cellAt(A_X, rowTop(j))

// the network: input x, its lines to the neurons, their weighted sums and their activations, flowing right. x's names
// start as far in from the left as the activations end from the right, so it's centred
const LN_SPREAD = 64 // between x's 2 boxes, centred on the neurons
const LN_LABEL_GAP = 8 // between x₁ and x₂'s names and their boxes
const LN_LABEL_W = 2 * CHAR_EM * 11 // and the width of a name, 2 characters at 11px
const LN_X_X = LAYER_W - (A_X + CELL_W) + LN_LABEL_W + LN_LABEL_GAP // x's column
const lnInput = (i: number): Spot => ({ x: LN_X_X + CELL_W / 2, y: LAYER_MIDDLE + (i - (X.length - 1) / 2) * LN_SPREAD })
// the line from x's number i to neuron j, stopping short of both boxes
const lnWeightLine = (i: number, j: number) => ({
  from: { x: LN_X_X + CELL_W + GAP, y: lnInput(i).y },
  to: { x: Z_X - GAP, y: sumAt(j).y },
})
// and where on that line its weight sits
const LABEL_T = 0.4 // how far along a line from x
const lnWeightSpot = (j: number, i: number): Spot => {
  const { from, to } = lnWeightLine(i, j)
  return { x: from.x + LABEL_T * (to.x - from.x), y: from.y + LABEL_T * (to.y - from.y) }
}
// a neuron's bias sits where its lines meet, just short of its weighted sum
const BIAS_HALF = 14 // half the widest bias's width
const lnBias = (j: number): Spot => ({ x: Z_X - GAP - BIAS_HALF, y: sumAt(j).y })

// a line from x to a neuron is that neuron's weight times that number of x: it's drawn in from when the weight sets off
// for the calculation until the number it multiplies has landed there. ReLU's lines are drawn in before the activations
// rise in
const lineAt = (i: number) => 2 * i * TERM_GAP
const LINE_OVER = TERM_GAP + TRAVEL
const RELU_AT = 0.2
const RELU_OVER = 0.6
// while a neuron is worked out, its weights show on its lines and its bias where they meet: each fades in just before
// it's picked up for the calculation, the kth number to be, and out once the neuron's sum has landed
const labelAt = (k: number) => Math.max(0, k * TERM_GAP - FADE.duration)
const LABEL_H = 16
const LABEL_PAD = 4 // either side of the number
const LABEL_TEXT = 11 // the number's size

// what each neuron's step works out, flying its numbers up from where a figure shows them: each weight times the number
// of x it multiplies, in turn, then the bias, so in the network each of the neuron's lines is drawn in as its own pair
// flies up: 1 × 2 + (−1) × 1 + 0 = 1
const layerCalcs = (weight: (j: number, i: number) => Spot, input: (i: number) => Spot, bias: (j: number) => Spot): Piece[][] => [
  [],
  ...W1_ROWS.map((row, j): Piece[] => [
    ...row.flatMap((w, i): Piece[] => [
      ...(i > 0 ? [" + "] : []),
      ...bracketed(w, { text: fmt(w), from: weight(j, i), color: W1 }),
      " × ",
      ...bracketed(X[i], { text: fmt(X[i]), from: input(i), color: INPUT }),
    ]),
    " + ",
    ...bracketed(B1[j], { text: fmt(B1[j]), from: bias(j), color: W1 }),
    " = ",
    { text: fmt(RUN.z[j]), to: sumAt(j), color: SUM },
  ]),
]
const NETWORK_CALCS = layerCalcs(lnWeightSpot, lnInput, lnBias)
const MATRIX_CALCS = layerCalcs(lmWeight, lmInput, lmBias)
const LAYER_TERMS = termsOf(MATRIX_CALCS[sumStep(0)]) // every neuron's calculation has as many numbers
const SUM_SCALE = largest(RUN.z) // the sums and activations are shaded against the same number, so what ReLU changes shows

// where both figures are: the neuron being worked out, if any, or whether ReLU's step is on
function useLayerSteps(ref: RefObject<SVGSVGElement | null>) {
  const { tick, live, controls } = useBeatSteps(ref, LAYER_CLOCK)
  const now = (t: number) => live && tick === t
  const working = W1_ROWS.findIndex((_, j) => now(sumStep(j)))
  return { tick, now, working, row: Math.max(working, 0), activating: now(ACT_STEP), controls }
}

// a line still to be drawn in: faint, so the shape of what's coming shows
function FaintLine({ from, to }: { from: Spot; to: Spot }) {
  return <path d={`M${from.x},${from.y} L${to.x},${to.y}`} fill="none" strokeWidth={1} className="stroke-foreground/10" />
}

// a line drawn in from one end to the other while `drawing`, starting `at` seconds into the step and taking `over`;
// otherwise simply there. With `arrow` it ends in an arrowhead, which shows once the line reaches it
function DrawnLine({
  from,
  to,
  color,
  width,
  opacity,
  drawing,
  at,
  over,
  arrow = false,
}: {
  from: Spot
  to: Spot
  color: string
  width: number
  opacity: number
  drawing: boolean
  at: number
  over: number
  arrow?: boolean
}) {
  return (
    <g>
      <motion.path
        key={String(drawing)}
        d={`M${from.x},${from.y} L${to.x},${to.y}`}
        fill="none"
        stroke={color}
        strokeOpacity={opacity}
        strokeWidth={width}
        initial={drawing ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: over, delay: at, ease: "easeInOut" }}
      />
      {arrow && (
        <motion.path
          key={`arrow-${drawing}`}
          d={arrowhead(to.x, to.y)}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          initial={drawing ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, delay: at + over }}
        />
      )}
    </g>
  )
}

// a weight on its line, or a bias where its neuron's lines meet: fading in `from` seconds into the step, and out
// `until` seconds in
function NumberTag({ at, value, from, until }: { at: Spot; value: number; from: number; until: number }) {
  const text = fmt(value)
  const width = text.length * CHAR_EM * LABEL_TEXT + 2 * LABEL_PAD
  const total = until + FADE.duration - from
  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: total, times: [0, FADE.duration / total, (until - from) / total, 1], delay: from }}
    >
      <rect x={at.x - width / 2} y={at.y - LABEL_H / 2} width={width} height={LABEL_H} rx={4} stroke={W1} className="fill-card" />
      <text {...wordAt(at.x, at.y)} fill={W1} style={{ fontSize: LABEL_TEXT }} className="font-mono">
        {text}
      </text>
    </motion.g>
  )
}

// an outline round what a step uses, in the colour of what it holds, gliding from row to row
function Ring({ x, top, width, height, shown, color }: { x: number; top: number; width: number; height: number; shown: boolean; color: string }) {
  return (
    <rect
      width={width + 2 * RING}
      height={height + 2 * RING}
      rx={6}
      fill="none"
      strokeWidth={1.5}
      stroke={color}
      className="pointer-events-none"
      style={{
        transform: `translate(${x - RING}px, ${top - RING}px)`,
        opacity: shown ? 1 : 0,
        transition: "transform 300ms ease-out, opacity 300ms",
      }}
    />
  )
}

// an activation: on ReLU's step it rises in once ReLU's lines are drawn; after that it's simply there
function Rising({ rising, children }: { rising: boolean; children: ReactNode }) {
  return (
    <motion.g
      key={String(rising)}
      initial={rising ? { opacity: 0, y: RISE } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...FADE, delay: ACTIVATED_AT }}
    >
      {children}
    </motion.g>
  )
}

// a part's name over it, with its letter in its colour
function PartName({ x, name, letter, color }: { x: number; name: string; letter: string; color: string }) {
  return (
    <text x={x} y={LAYER_NAME_Y} textAnchor="middle" className={NAME}>
      {name} <tspan style={{ fill: color }}>{letter}</tspan>
    </text>
  )
}

// what both figures end in: each neuron's weighted sum, landing on its step, and its activation, rising in on ReLU's,
// with ReLU's name between them. Ringed: the sum being worked out, or every sum and the activations ReLU makes
function Outputs({ tick, now, row, working, activating }: Omit<ReturnType<typeof useLayerSteps>, "controls">) {
  return (
    <g>
      <PartName x={sumAt(0).x} name="weighted sums" letter="z" color={SUM} />
      <PartName x={actAt(0).x} name="after ReLU" letter="a" color={ACT} />
      <text {...wordAt((Z_X + CELL_W + A_X) / 2, LAYER_MIDDLE)} fill={ACT} className="font-mono text-[11px]">
        ReLU
      </text>
      {RUN.z.map((z, j) => (
        <g key={j}>
          <EmptyCell at={sumAt(j)} />
          {tick >= sumStep(j) && (
            <Landing landing={now(sumStep(j))} terms={LAYER_TERMS}>
              <Cell at={sumAt(j)} value={z} color={SUM} scale={SUM_SCALE} />
            </Landing>
          )}
          <EmptyCell at={actAt(j)} />
          {tick >= ACT_STEP && (
            <Rising rising={activating}>
              <Cell at={actAt(j)} value={RUN.a[j]} color={ACT} scale={SUM_SCALE} />
            </Rising>
          )}
        </g>
      ))}
      <Ring x={Z_X} top={rowTop(row)} width={CELL_W} height={CELL_H} shown={working >= 0} color={SUM} />
      <Ring x={Z_X} top={LAYER_TOP} width={CELL_W} height={LAYER_END - LAYER_TOP} shown={activating} color={SUM} />
      <Ring x={A_X} top={LAYER_TOP} width={CELL_W} height={LAYER_END - LAYER_TOP} shown={activating} color={ACT} />
    </g>
  )
}

// the step's caption, under the figure, and the calculation along its top, last so what's picked up covers where it was
function Working({ tick, working, captions, calcs }: { tick: number; working: number; captions: string[]; calcs: Piece[][] }) {
  return (
    <g>
      <text x={LAYER_W / 2} y={LAYER_CAPTION_Y} textAnchor="middle" className={CAPTION}>
        {captions[tick]}
      </text>
      {working >= 0 && <Calc key={`calc-${tick}`} x={LAYER_W / 2} y={LAYER_CALC_Y} pieces={calcs[tick]} />}
    </g>
  )
}

// layer 1 as a network: each neuron's lines from x are drawn in on its step, with its weights on them and its bias
// where they meet, then ReLU's lines on the last
function LayerAsNetwork() {
  const ref = useRef<SVGSVGElement>(null)
  const { controls, ...steps } = useLayerSteps(ref)
  const { tick, now, working } = steps

  return (
    <Figure caption="Each line is one weight: the bigger the weight, the thicker its line.">
      <svg ref={ref} viewBox={`0 0 ${LAYER_W} ${LAYER_H}`} className="w-full select-none">
        <PartName x={lnInput(0).x} name="input" letter="x" color={INPUT} />
        <PartName x={(LN_X_X + CELL_W + Z_X) / 2} name="weights" letter="W₁" color={W1} />
        {W1_ROWS.map((ws, j) =>
          ws.map((w, i) => {
            const ends = lnWeightLine(i, j)
            return (
              <g key={`w-${j}-${i}`}>
                <FaintLine {...ends} />
                {tick >= sumStep(j) && (
                  <DrawnLine
                    {...ends}
                    color={W1}
                    width={weightWidth(w, W1_SCALE)}
                    opacity={now(sumStep(j)) ? 1 : weightOpacity(w, W1_SCALE)}
                    drawing={now(sumStep(j))}
                    at={lineAt(i)}
                    over={LINE_OVER}
                  />
                )}
              </g>
            )
          }),
        )}
        {/* the weights of the neuron being worked out, on its lines, and its bias, over every line */}
        {working >= 0 && (
          <g key={tick}>
            {W1_ROWS[working].map((w, i) => (
              <NumberTag key={i} at={lnWeightSpot(working, i)} value={w} from={labelAt(2 * i)} until={landAt(LAYER_TERMS)} />
            ))}
            <NumberTag at={lnBias(working)} value={B1[working]} from={labelAt(2 * X.length)} until={landAt(LAYER_TERMS)} />
          </g>
        )}
        {RUN.z.map((_, j) => {
          const ends = { from: { x: Z_X + CELL_W + GAP, y: sumAt(j).y }, to: { x: A_X - GAP, y: sumAt(j).y } }
          return (
            <g key={`relu-${j}`}>
              <FaintLine {...ends} />
              {tick >= ACT_STEP && (
                <DrawnLine {...ends} color={ACT} width={1.5} opacity={0.6} drawing={steps.activating} at={RELU_AT} over={RELU_OVER} arrow />
              )}
            </g>
          )
        })}
        {X.map((v, i) => (
          <g key={`x-${i}`}>
            <text x={LN_X_X - LN_LABEL_GAP} y={lnInput(i).y} dy="0.35em" textAnchor="end" fill={INPUT} className="font-mono text-[11px]">
              x{"₁₂₃₄"[i]}
            </text>
            <Cell at={lnInput(i)} value={v} color={INPUT} scale={largest(X)} />
          </g>
        ))}
        <Ring
          x={LN_X_X}
          top={lnInput(0).y - CELL_H / 2}
          width={CELL_W}
          height={(X.length - 1) * LN_SPREAD + CELL_H}
          shown={working >= 0}
          color={INPUT}
        />
        <Outputs {...steps} />
        <Working tick={tick} working={working} captions={NETWORK_CAPTIONS} calcs={NETWORK_CALCS} />
      </svg>
      {controls}
    </Figure>
  )
}

// layer 1 as a matrix multiplication: a neuron's row worked out on its step, then ReLU on every sum
function LayerAsMatrix() {
  const ref = useRef<SVGSVGElement>(null)
  const { controls, ...steps } = useLayerSteps(ref)
  const { tick, working, row, activating } = steps
  const signs = [
    { sign: "×", x: (LM_W_X + span(X.length) + LM_X_X) / 2 },
    { sign: "+", x: (LM_X_X + CELL_W + LM_B_X) / 2 },
    { sign: "=", x: (LM_B_X + CELL_W + Z_X) / 2 },
  ]

  return (
    <Figure caption="A neuron's lines in the network above are one row of W₁ here.">
      <svg ref={ref} viewBox={`0 0 ${LAYER_W} ${LAYER_H}`} className="w-full select-none">
        <PartName x={LM_W_X + span(X.length) / 2} name="weights" letter="W₁" color={W1} />
        <PartName x={lmInput(0).x} name="input" letter="x" color={INPUT} />
        <PartName x={lmBias(0).x} name="biases" letter="b₁" color={W1} />
        {signs.map(({ sign, x }) => (
          <text key={sign} {...wordAt(x, LAYER_MIDDLE)} className="fill-muted-foreground font-mono text-[16px]">
            {sign}
          </text>
        ))}
        {W1_ROWS.map((ws, j) => (
          <g key={j}>
            {ws.map((w, i) => (
              <Cell key={i} at={lmWeight(j, i)} value={w} color={W1} scale={W1_SCALE} />
            ))}
            <Cell at={lmBias(j)} value={B1[j]} color={W1} scale={W1_SCALE} />
            {/* its ReLU line streams only while the sums are going through ReLU */}
            <Wire from={{ x: Z_X + CELL_W + GAP, y: sumAt(j).y }} to={{ x: A_X - GAP, y: sumAt(j).y }} color={ACT} arrow moving={activating} />
          </g>
        ))}
        {X.map((v, i) => (
          <Cell key={i} at={lmInput(i)} value={v} color={INPUT} scale={largest(X)} />
        ))}
        {/* the neuron's weights, the input and its bias */}
        <Ring x={LM_W_X} top={rowTop(row)} width={span(X.length)} height={CELL_H} shown={working >= 0} color={W1} />
        <Ring
          x={LM_X_X}
          top={lmInput(0).y - CELL_H / 2}
          width={CELL_W}
          height={(X.length - 1) * ROW + CELL_H}
          shown={working >= 0}
          color={INPUT}
        />
        <Ring x={LM_B_X} top={rowTop(row)} width={CELL_W} height={CELL_H} shown={working >= 0} color={W1} />
        <Outputs {...steps} />
        <Working tick={tick} working={working} captions={MATRIX_CAPTIONS} calcs={MATRIX_CALCS} />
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
