import { useRef } from "react"
import { motion, useReducedMotion } from "motion/react"

import { Locator } from "@/components/locator"
import { cn } from "@/lib/utils"
import {
  Accordion,
  Bullets,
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

// the attention note's colours, as the activation note uses them: what goes into the layer is green; the first linear
// layer's weights and biases purple, like queries, and the second's blue, like values; what a linear layer gives, its
// weighted sums, pink, like scores; and what the activation function gives back yellow, like attention weights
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
// a whole count with commas: 4,722,432
const count = (n: number) => n.toLocaleString("en-US")
const relu = (z: number) => Math.max(z, 0)
const largest = (vs: number[]) => Math.max(...vs.map(Math.abs))

// ---- the running example: a token of 2 numbers, widened to 4 and narrowed back to 2 ----

const X = [2, 1] // the token's vector
// the first linear layer: a row of 2 weights, and a bias, for each of the 4 numbers it makes
const W1_ROWS = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [0, -1],
]
const B1 = [0, -1, 0, 0.5]
// the second: a row of 4 weights, and a bias, for each of the token's 2 numbers
const W2_ROWS = [
  [1, 0.5, -1, 1],
  [-1, 1, 0.5, 2],
]
const B2 = [0, 0.5]

// a linear layer: each row of weights times the input, added up, plus that row's bias
const linear = (rows: number[][], biases: number[], input: number[]) =>
  rows.map((row, j) => row.reduce((sum, w, i) => sum + w * input[i], biases[j]))
// the whole feed-forward layer: widen, ReLU, narrow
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

export function FeedForwardLayerNote() {
  return (
    <>
      <Section>
        <Locator name="background-title">
          <H2>Background</H2>
        </Locator>
        <Locator name="background">
          <Bullets
            items={[
              <>
                A transformer layer has two parts. First attention, where each token gathers what it needs from the other
                tokens. Then a feed-forward layer, which works on each token on its own.
                <SubBullets
                  items={[
                    <>
                      For the first part, see <NoteLink to="/notes/attention">Attention, visually explained</NoteLink>.
                    </>,
                  ]}
                />
              </>,
              <>
                The feed-forward layer is two linear layers with an activation function between them.
                <SubBullets
                  items={[
                    <>
                      For how one linear layer and its activation function work, see{" "}
                      <NoteLink to="/notes/activation-functions">Activation functions</NoteLink>.
                    </>,
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="shape-title">
          <H2>Widen, bend, narrow</H2>
        </Locator>
        <Locator name="shape">
          <Bullets
            items={[
              <>
                The feed-forward layer takes one token's vector, <M>{texColor(INPUT, "x")}</M>, and:
                <SubBullets
                  items={[
                    "widens it: the first linear layer makes 4 numbers from its 2",
                    "bends it: the activation function, here ReLU, runs on each of the 4 numbers on its own",
                    "narrows it: the second linear layer turns the 4 numbers back into 2",
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="ffn-shape">
          <FfnShape />
        </Locator>
        <Locator name="same-size">
          <Bullets
            items={[
              <>
                What comes out, <M>{texColor(SUM, "u")}</M>, is the same size as what went in. So the transformer can add
                it back onto the token's vector.
              </>,
              <>
                BERT-base does the same at full size: 768 numbers widen to 3,072, 4 times as many, and narrow back to 768.
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          "Each row of the first layer's weights can learn to spot one pattern in a token's numbers. BERT-base has 3,072 rows, so 3,072 patterns.",
                          "The activation function keeps a pattern's number when the pattern is there, and turns it into 0 when it isn't.",
                          "The second layer then writes what the found patterns mean back into the token's 768 numbers.",
                          "A wider middle has room for more patterns.",
                        ]}
                      />
                    </Accordion>
                  </Locator>
                </div>
              </>,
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
                <M>{texColor(INPUT, "x")}</M> = one token's vector, as attention hands it on: 2 numbers here, 768 in
                BERT-base
              </>,
              <>
                <M>{`${texColor(W1, "W_1")}, ${texColor(W1, "b_1")}`}</M> = the first layer's weights and biases: a row of
                weights, and a bias, for each number it makes
              </>,
              <>
                <M>{texColor(SUM, "z")}</M> = the first layer's weighted sums: the token, widened
              </>,
              <>
                <M>{texColor(ACT, "f")}</M> = the activation function, on each number on its own: ReLU here, GELU in BERT
              </>,
              <>
                <M>{texColor(ACT, "a")}</M> = the activations
              </>,
              <>
                <M>{`${texColor(W2, "W_2")}, ${texColor(W2, "b_2")}`}</M> = the second layer's weights and biases: a row
                for each number of the token
              </>,
              <>
                <M>{texColor(SUM, "u")}</M> = what the feed-forward layer gives back, the same size as{" "}
                <M>{texColor(INPUT, "x")}</M>
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="step-by-step-title">
          <H2>Step by step</H2>
        </Locator>
        <Locator name="widen-title">
          <H3>Widen: the first layer</H3>
        </Locator>
        <Locator name="widen">
          <Bullets
            items={[
              <>
                <M>{texColor(W1, "W_1")}</M> has a row of weights for each number the layer makes: 4 rows, each with 2
                weights, one for each number of <M>{texColor(INPUT, "x")}</M>.
              </>,
              "Each row's weights times x, added up, plus its bias, gives one weighted sum. Then ReLU runs on each sum.",
            ]}
          />
        </Locator>
        <Locator name="widen-steps">
          <LayerSteps {...WIDEN} />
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
                          "BERT uses GELU, a smooth version of ReLU.",
                          "Big positive numbers pass through and big negative ones come out close to 0, as with ReLU. Near 0 it bends gently instead of sharply.",
                          <>
                            Either way, the activation function is what lets the layer learn more than straight lines: see{" "}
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
        <Locator name="narrow-title">
          <H3>Narrow: the second layer</H3>
        </Locator>
        <Locator name="narrow">
          <Bullets
            items={[
              <>
                <M>{texColor(W2, "W_2")}</M> has a row of weights for each number of the token: 2 rows, each with 4
                weights, one for each activation in <M>{texColor(ACT, "a")}</M>.
              </>,
            ]}
          />
        </Locator>
        <Locator name="narrow-steps">
          <LayerSteps {...NARROW} />
        </Locator>
        <Locator name="add-back">
          <Bullets
            items={[
              <>
                2 numbers in, 2 numbers out. The transformer then adds <M>{texColor(SUM, "u")}</M> back onto{" "}
                <M>{texColor(INPUT, "x")}</M>:{" "}
                <M>{`(${X.map(fmt).join(", ")}) + (${RUN.u.map(fmt).join(", ")}) = (${X.map((x, i) => fmt(x + RUN.u[i])).join(", ")})`}</M>.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="each-token-title">
          <H2>Each token on its own</H2>
        </Locator>
        <Locator name="each-token">
          <Bullets
            items={[
              <>
                Every token of a sentence goes through the same feed-forward layer, with the same weights and biases.
                <SubBullets
                  items={[
                    "Each token's numbers stay in their own lane: no token sees another. Mixing tokens is attention's job.",
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="every-token">
          <EveryToken />
        </Locator>
        <Locator name="all-at-once">
          <Bullets
            items={[
              "In practice all of a sentence's tokens go through at once, as the rows of one matrix. Each row is still worked out on its own.",
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <Locator name="parameters-title">
          <H2>Where BERT's parameters are</H2>
        </Locator>
        <Locator name="parameters">
          <Bullets
            items={[
              `In BERT-base, the first layer maps 768 numbers to 3,072 and the second maps them back: ${count(D * FF)} weights each, plus ${count(FF)} and ${count(D)} biases.`,
            ]}
          />
        </Locator>
        <Locator name="parameter-share">
          <ParameterShare />
        </Locator>
        <Locator name="two-thirds">
          <Bullets
            items={[
              <>
                That's {count(FFN_PARAMS)} parameters in each layer's feed-forward layer, two thirds of the layer. Across
                BERT-base's 12 layers, {count(12 * FFN_PARAMS)}: just over half of its 110 million. See{" "}
                <NoteLink to="/notes/bert-parameters">BERT's parameters</NoteLink>.
              </>,
            ]}
          />
        </Locator>
      </Section>
    </>
  )
}

// the three steps, one to a line, each named on its right
const FORMULA = [
  "\\begin{aligned}",
  `${texColor(SUM, "z")} &= ${texColor(W1, "W_1")} ${texColor(INPUT, "x")} + ${texColor(W1, "b_1")} && ${texNote("widen")} \\\\`,
  `${texColor(ACT, "a")} &= ${texColor(ACT, "f")}(${texColor(SUM, "z")}) && ${texNote("bend")} \\\\`,
  `${texColor(SUM, "u")} &= ${texColor(W2, "W_2")} ${texColor(ACT, "a")} + ${texColor(W2, "b_2")} && ${texNote("narrow")}`,
  "\\end{aligned}",
].join(" ")

// ---- widen, bend, narrow: the whole layer as boxes and lines, the token's 2 numbers fanning out to 4 and back ----

// viewBox units: a column of boxes for each of x, z, a and u, flowing right, each named over it; the weights' lines
// fan out from x to z and back in from a to u, and ReLU's run straight from z to a. Brackets along the bottom
const SH_W = 640
const SH_WORD_Y = 20 // each column's name, in words
const SH_LETTER_Y = 36 // and its letter, under the words
const SH_TOP = 56 // the first of the 4 middle boxes
const SH_ROW = 40 // between the middle boxes: room for ReLU's name between two of its lines
const SH_SPREAD = 60 // between the 2 boxes at each end, centred on the middle ones
const SH_X = 54 // the columns' left edges: x, z, a and u
const SH_Z = 224
const SH_A = 378
const SH_U = 548
const SH_GROUP_GAP = 8 // each bracket stops this far short of the next
const SH_GROUP_Y = SH_TOP + 3 * SH_ROW + CELL_H + 22 // the brackets, under the boxes
const SH_H = SH_GROUP_Y + 34

const shMiddle = SH_TOP + (3 * SH_ROW + CELL_H) / 2
const shHidden = (j: number): Spot => ({ x: 0, y: SH_TOP + j * SH_ROW + CELL_H / 2 }) // a middle row's height
const shEnd = (i: number): Spot => ({ x: 0, y: shMiddle + (i - 0.5) * SH_SPREAD }) // and an end row's
const SH_W1_SCALE = largest(W1_ROWS.flat())
const SH_W2_SCALE = largest(W2_ROWS.flat())
const SH_SUM_SCALE = largest([...RUN.z, ...RUN.u])
// the names over the columns, and over the lines between them
const SH_NAMES = [
  { x: SH_X + CELL_W / 2, word: "token in", letter: "x", color: INPUT },
  { x: (SH_X + CELL_W + SH_Z) / 2, word: "weights", letter: "W₁", color: W1 },
  { x: SH_Z + CELL_W / 2, word: "sums", letter: "z", color: SUM },
  { x: (SH_Z + CELL_W + SH_A) / 2, word: "function", letter: "ReLU", color: ACT },
  { x: SH_A + CELL_W / 2, word: "activations", letter: "a", color: ACT },
  { x: (SH_A + CELL_W + SH_U) / 2, word: "weights", letter: "W₂", color: W2 },
  { x: SH_U + CELL_W / 2, word: "token out", letter: "u", color: SUM },
]
const SH_GROUPS = [
  { name: "widen: 2 → 4", from: SH_X, to: SH_Z + CELL_W, color: W1 },
  { name: "bend: ReLU", from: SH_Z + CELL_W + SH_GROUP_GAP, to: SH_A + CELL_W, color: ACT },
  { name: "narrow: 4 → 2", from: SH_A + CELL_W + SH_GROUP_GAP, to: SH_U + CELL_W, color: W2 },
]

function FfnShape() {
  // with reduced motion the lines stay still
  const moving = !useReducedMotion()
  return (
    <Figure caption="The layer widens the token's 2 numbers to 4, runs each through ReLU on its own, and narrows them back to 2. A line is as thick as its weight is big.">
      <svg viewBox={`0 0 ${SH_W} ${SH_H}`} className="w-full select-none">
        {SH_NAMES.map(({ x, word, letter, color }) => (
          <g key={word + letter}>
            <text x={x} y={SH_WORD_Y} textAnchor="middle" className={NAME}>
              {word}
            </text>
            <text x={x} y={SH_LETTER_Y} textAnchor="middle" fill={color} className="font-mono text-[12px]">
              {letter}
            </text>
          </g>
        ))}

        {/* the first layer's weights, every number of x to every sum; ReLU, each sum to its own activation; and the
            second layer's weights, every activation to every number of u */}
        {W1_ROWS.map((row, j) =>
          row.map((w, i) => (
            <Wire
              key={`w1-${j}-${i}`}
              from={{ x: SH_X + CELL_W + GAP, y: shEnd(i).y }}
              to={{ x: SH_Z - GAP, y: shHidden(j).y }}
              color={W1}
              width={weightWidth(w, SH_W1_SCALE)}
              opacity={weightOpacity(w, SH_W1_SCALE)}
              moving={moving && w !== 0}
            />
          )),
        )}
        {RUN.z.map((_, j) => (
          <Wire
            key={`relu-${j}`}
            from={{ x: SH_Z + CELL_W + GAP, y: shHidden(j).y }}
            to={{ x: SH_A - GAP, y: shHidden(j).y }}
            color={ACT}
            arrow
            moving={moving}
          />
        ))}
        {W2_ROWS.map((row, k) =>
          row.map((w, j) => (
            <Wire
              key={`w2-${k}-${j}`}
              from={{ x: SH_A + CELL_W + GAP, y: shHidden(j).y }}
              to={{ x: SH_U - GAP, y: shEnd(k).y }}
              color={W2}
              width={weightWidth(w, SH_W2_SCALE)}
              opacity={weightOpacity(w, SH_W2_SCALE)}
              moving={moving && w !== 0}
            />
          )),
        )}

        {/* the boxes, each with its number from the example */}
        {X.map((v, i) => (
          <Cell key={`x-${i}`} at={{ x: SH_X + CELL_W / 2, y: shEnd(i).y }} value={v} color={INPUT} scale={largest(X)} />
        ))}
        {RUN.z.map((v, j) => (
          <Cell key={`z-${j}`} at={{ x: SH_Z + CELL_W / 2, y: shHidden(j).y }} value={v} color={SUM} scale={SH_SUM_SCALE} />
        ))}
        {RUN.a.map((v, j) => (
          <Cell key={`a-${j}`} at={{ x: SH_A + CELL_W / 2, y: shHidden(j).y }} value={v} color={ACT} scale={SH_SUM_SCALE} />
        ))}
        {RUN.u.map((v, k) => (
          <Cell key={`u-${k}`} at={{ x: SH_U + CELL_W / 2, y: shEnd(k).y }} value={v} color={SUM} scale={SH_SUM_SCALE} />
        ))}

        {SH_GROUPS.map((g) => (
          <Bracket key={g.name} {...g} y={SH_GROUP_Y} />
        ))}
      </svg>
    </Figure>
  )
}

// ---- step by step: one linear layer worked out a row at a time, and then the activation function, if one follows ----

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

const WIDEN: LayerStepsProps = {
  inputs: X,
  input: { name: "token", letter: "x", color: INPUT },
  weights: W1_ROWS,
  biases: B1,
  weight: { letter: "W₁", bias: "b₁", color: W1 },
  output: { name: "weighted sums", letter: "z" },
  activation: { name: "after ReLU", letter: "a" },
  captions: [
    "the first layer: 4 rows of weights, so 4 numbers out of the token's 2",
    "row 1: its 2 weights times x, added up, plus its bias",
    "row 2 the same, with its own weights and bias",
    "row 3: this one comes out negative",
    "row 4: negative too. 2 numbers in, 4 out: the token is wider",
    "ReLU on each number on its own: negatives become 0, the rest pass through",
  ],
  rowBeats: 7,
}

const NARROW: LayerStepsProps = {
  inputs: RUN.a,
  input: { name: "activations", letter: "a", color: ACT },
  weights: W2_ROWS,
  biases: B2,
  weight: { letter: "W₂", bias: "b₂", color: W2 },
  output: { name: "token out", letter: "u" },
  captions: [
    "the second layer: 2 rows of 4 weights, so 4 numbers in and 2 out",
    "row 1: its 4 weights times a, added up, plus its bias",
    "row 2 the same: back to 2 numbers, the size the token started at",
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
  const parts = { w: 0, x: span(ins) + LS_SIGN }
  const b = parts.x + span(ins) + LS_SIGN
  const z = b + CELL_W + LS_EQUALS
  const a = z + CELL_W + LS_RELU
  const left = (LS_W - (activation ? a + CELL_W : z + CELL_W)) / 2
  const at = { w: left, x: left + parts.x, b: left + b, z: left + z, a: left + a }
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
              <Cell key={i} at={L.weight(j, i)} value={w} color={weight.color} scale={largest(weights.flat())} />
            ))}
            <Cell at={L.bias(j)} value={biases[j]} color={weight.color} scale={largest(weights.flat())} />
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

// ---- each token on its own: a sentence's tokens, each through the same layer in its own lane ----

const TOKENS = [
  { word: "my", x: X },
  { word: "dog", x: [-1, 2] },
  { word: "is", x: [1, 2] },
  { word: "great", x: [1, -1] },
].map((t) => ({ ...t, ...feedForward(t.x) }))

// viewBox units: a lane for each token, flowing right: its word, its 2 numbers, the layer, and the 2 numbers out. The
// layer is one box across every lane, with the same small network drawn in each
const ET_W = 640
const ET_NAME_Y = 24 // the parts' names, over them
const ET_TOP = 50 // the first lane's cells
const ET_LANE = 58 // from one lane to the next
const ET_WORD_X = 64 // the words' right edges
const ET_X = 78 // the first input cell
const ET_BOX = { left: 236, right: 430 } // the layer's box
const ET_BOX_PAD = 16 // the box reaches this far above the first lane and below the last
const ET_NET = { in: 34, mid: 97, out: 160 } // the small network's columns, from the box's left edge
const ET_NODE_R = 3.5
const ET_MID_GAP = 10 // between the network's middle nodes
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
              strokeOpacity={weightOpacity(w, SH_W1_SCALE)}
              strokeWidth={weightWidth(w, SH_W1_SCALE) / 1.5}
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
              strokeOpacity={weightOpacity(w, SH_W2_SCALE)}
              strokeWidth={weightWidth(w, SH_W2_SCALE) / 1.5}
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

        {/* the layer: one box across every lane, split into lanes */}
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
            {t.x.map((v, i) => (
              <Cell key={i} at={cellAt(ET_X + i * PITCH, etLane(k) - CELL_H / 2)} value={v} color={INPUT} scale={ET_X_SCALE} />
            ))}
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
            {t.u.map((v, i) => (
              <Cell key={i} at={cellAt(ET_U + i * PITCH, etLane(k) - CELL_H / 2)} value={v} color={SUM} scale={ET_U_SCALE} />
            ))}
          </g>
        ))}
      </svg>
    </Figure>
  )
}

// ---- where BERT's parameters are: one encoder layer's parameters as a bar, to scale ----

const D = 768 // BERT-base's hidden size
const FF = 4 * D // and its feed-forward layer's width, 3,072
const ATTN_PARAMS = 4 * (D * D + D) // queries, keys, values and attention out, each with a bias
const UP_PARAMS = D * FF + FF
const DOWN_PARAMS = FF * D + D
const FFN_PARAMS = UP_PARAMS + DOWN_PARAMS
const NORM_PARAMS = 2 * (2 * D) // two LayerNorms, a scale and a shift for each of the 768 numbers
const LAYER_PARAMS = ATTN_PARAMS + FFN_PARAMS + NORM_PARAMS

// viewBox units: the bar runs the width, each part's name and count over it and what it maps inside it; a bracket under
// the feed-forward layer's two parts
const PS_W = 640
const PS_LEFT = 30
const PS_RIGHT = 556 // the bar's right end, leaving room after it for the LayerNorms' name
const PS_NORM_GAP = 8 // between the bar's end and that name
const PS_NORM_LINE = 7 // the name's two lines sit this far above and below the bar's middle
const PS_TITLE_Y = 18
const PS_NAME_Y = 50 // each part's name
const PS_COUNT_Y = 64 // and its count, under the name
const PS_BAR_Y = 76
const PS_BAR_H = 30
const PS_SLIVER = 3 // the LayerNorms are too few to see to scale; they're drawn this wide
const PS_GROUP_Y = PS_BAR_Y + PS_BAR_H + 10
const PS_H = PS_GROUP_Y + 36

const PS_PARTS = [
  { name: "attention", params: ATTN_PARAMS, inside: "Q, K, V, out", fill: "var(--muted-foreground)", opacity: 0.3 },
  { name: "first layer W₁, b₁", params: UP_PARAMS, inside: "768 → 3,072", fill: W1, opacity: 0.75 },
  { name: "second layer W₂, b₂", params: DOWN_PARAMS, inside: "3,072 → 768", fill: W2, opacity: 0.75 },
]

function ParameterShare() {
  const per = (PS_RIGHT - PS_SLIVER - PS_LEFT) / (LAYER_PARAMS - NORM_PARAMS)
  const lefts = PS_PARTS.map((_, i) => PS_LEFT + PS_PARTS.slice(0, i).reduce((s, p) => s + p.params * per, 0))
  const ffnFrom = lefts[1]
  const ffnTo = lefts[2] + PS_PARTS[2].params * per
  return (
    <Figure caption="Each part drawn to scale. The feed-forward layer's two weight matrices hold two thirds of the layer.">
      <svg viewBox={`0 0 ${PS_W} ${PS_H}`} className="w-full select-none">
        <text x={PS_W / 2} y={PS_TITLE_Y} textAnchor="middle" className={NAME}>
          one BERT-base encoder layer: {count(LAYER_PARAMS)} parameters
        </text>
        {PS_PARTS.map((p, i) => {
          const width = p.params * per
          const middle = lefts[i] + width / 2
          return (
            <g key={p.name}>
              <text x={middle} y={PS_NAME_Y} textAnchor="middle" className={NAME}>
                {p.name}
              </text>
              <text x={middle} y={PS_COUNT_Y} textAnchor="middle" className="fill-foreground font-mono text-[11px]">
                {count(p.params)}
              </text>
              <rect x={lefts[i] + 1} y={PS_BAR_Y} width={width - 2} height={PS_BAR_H} rx={4} fill={p.fill} fillOpacity={p.opacity} />
              <text {...wordAt(middle, PS_BAR_Y + PS_BAR_H / 2)} className="fill-foreground font-mono text-[11px]">
                {p.inside}
              </text>
            </g>
          )
        })}
        {/* the two LayerNorms: a sliver at the end, named beside it */}
        <rect x={PS_RIGHT - PS_SLIVER} y={PS_BAR_Y} width={PS_SLIVER} height={PS_BAR_H} rx={1} className="fill-muted-foreground" />
        <text x={PS_RIGHT + PS_NORM_GAP} y={PS_BAR_Y + PS_BAR_H / 2 - PS_NORM_LINE} dy="0.35em" className={NAME}>
          LayerNorms
        </text>
        <text
          x={PS_RIGHT + PS_NORM_GAP}
          y={PS_BAR_Y + PS_BAR_H / 2 + PS_NORM_LINE}
          dy="0.35em"
          className="fill-foreground font-mono text-[11px]"
        >
          {count(NORM_PARAMS)}
        </text>
        <path d={`M${ffnFrom},${PS_GROUP_Y} v5 H${ffnTo} v-5`} fill="none" className="stroke-foreground/40" />
        <text x={(ffnFrom + ffnTo) / 2} y={PS_GROUP_Y + 22} textAnchor="middle" className="fill-foreground font-mono text-[11px]">
          feed-forward layer: {count(FFN_PARAMS)}, {Math.round((100 * FFN_PARAMS) / LAYER_PARAMS)}%
        </text>
      </svg>
    </Figure>
  )
}
