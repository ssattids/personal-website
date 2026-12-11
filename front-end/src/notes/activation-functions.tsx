import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react"
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import { Hand, RotateCcw } from "lucide-react"

import { Locator } from "@/components/locator"
import { Tex } from "@/components/tex"
import { cn } from "@/lib/utils"
import { useStepLoop } from "@/notes/attention"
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
  Readout,
  Section,
  Slider,
  SubBullets,
  texColor,
  texNote,
} from "@/notes/parts"

// the attention note's colours. What goes into a layer is green, like its embeddings, and what a layer gives, its
// weighted sums, is pink, like its scores; so is the network's output y, straight or bent. A layer's weights and
// biases are purple, like its queries, and where two layers are worked through, the second layer's are blue, like its
// values. What an activation function gives back is yellow, like the attention weights softmax gives back
const INPUT = "oklch(0.74 0.15 150)"
const SUM = "oklch(0.72 0.17 350)"
const WEIGHT = "oklch(0.7 0.17 300)"
const WEIGHT_2 = "oklch(0.7 0.14 240)"
const ACT = "oklch(0.85 0.16 95)"

const EASE = [0.16, 1, 0.3, 1] as const
const RISE = 8 // how far below its place a new value starts before it rises in
const MOVE = { duration: 0.8, ease: EASE } // boxes and lines sliding to where the next step puts them
const FADE = { duration: 0.4, ease: EASE }

const relu = (z: number) => Math.max(z, 0)
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
// at most two decimals, with a true minus sign: 1, −0.5, 1.25
const fmt = (v: number) => String(Math.round(v * 100) / 100).replace("-", "−")
// a straight line w·x + b, written out: 2x + 1, −x − 0.5, 3
const lineName = (w: number, b: number) => {
  const [rw, rb] = [Math.round(w * 100) / 100, Math.round(b * 100) / 100]
  const slope = rw === 0 ? "" : rw === 1 ? "x" : rw === -1 ? "−x" : `${fmt(rw)}x`
  if (!slope) return fmt(rb)
  return rb === 0 ? slope : `${slope} ${rb < 0 ? "−" : "+"} ${fmt(Math.abs(rb))}`
}

// what the current step uses is drawn in the foreground, the rest muted
const wire = (lit: boolean) => cn("transition-colors duration-300", lit ? "stroke-foreground" : "stroke-muted-foreground/40")
const ink = (lit: boolean) => cn("font-mono text-[11px] transition-colors duration-300", lit ? "fill-foreground" : "fill-muted-foreground")
const CAPTION = "fill-muted-foreground font-mono text-[12px]"
const TICK = "fill-muted-foreground font-mono text-[10px]"
// an open arrowhead pointing right, its tip at x, y
const arrowhead = (x: number, y: number) => `M${x - 5},${y - 4} L${x},${y} L${x - 5},${y + 4}`
// ids for clip paths; useId's punctuation isn't safe inside url(#…)
const useClipId = () => useId().replace(/[^\w-]/g, "")

export function ActivationFunctionsNote() {
  return (
    <>
      <Section>
        <H2>Background</H2>
        <Locator name="background">
          <Bullets
            items={[
              "A neural network passes numbers through a stack of layers. Each linear layer multiplies its inputs by weights, adds a bias, and passes the result through an activation function.",
              "Without an activation function, a network can only learn linear decision boundaries, however many layers it has; with an activation function, a network can learn much more complex boundaries.",
              <>
                The activation function adds the ability for the network to learn complex{" "}
                <strong className="text-foreground">non-linear</strong> patterns and decision boundaries.
              </>,
            ]}
          />
        </Locator>
      </Section>

      <Section>
        <H2>What an activation function is</H2>
        <Locator name="where-it-sits">
          <Bullets items={["An activation function sits between 2 layers."]} />
        </Locator>
        <Locator name="between-layers">
          <BetweenLayers />
        </Locator>
        <Locator name="two-steps">
          <Bullets
            items={[
              <>
                A layer works in two steps:
                <SubBullets
                  items={[
                    "First, the linear layer: multiply the inputs by a matrix of weights and add a vector of biases to get the weighted sums.",
                    "Then the activation function: it takes each number on its own and gives back one number, its activation. That's what the layer hands on to the next layer.",
                  ]}
                />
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
                <M>{"x"}</M> = the inputs: numbers from the data, or from the layer before
              </>,
              <>
                <M>{"W"}</M> = the weights, a matrix with one row per output, learned in training
              </>,
              <>
                <M>{"b"}</M> = the biases, one per output, learned too
              </>,
              <>
                <M>{"z"}</M> = the weighted sums from the linear layer: on their own, only ever straight lines
              </>,
              <>
                <M>{"f"}</M> = the activation function, applied to every output of the layer: ReLU, sigmoid, tanh and so
                on
              </>,
              <>
                <M>{"a"}</M> = the activations, the numbers the layer hands on to the next layer
              </>,
            ]}
          />
        </Locator>
        <Locator name="all-outputs-at-once">
          <Bullets
            items={[
              "A linear layer computes all of its outputs at once: each output has a row of weights in W and a bias in b.",
            ]}
          />
        </Locator>
        <Locator name="layer-matrix">
          <LayerMatrix />
        </Locator>
        <Locator name="one-in-one-out">
          <Bullets
            items={[
              <>
                The activation function runs on every output of the linear layer independently: one number in, one number
                out.
                <SubBullets items={["It never mixes outputs together. Only the linear layer's weights do that."]} />
              </>,
            ]}
          />
        </Locator>
        <Locator name="layer-wiring">
          <LayerWiring />
        </Locator>
      </Section>

      <Section>
        <H2>Why a network needs one</H2>
        <H3>Real data isn't a straight line</H3>
        <Locator name="straight-line">
          <Bullets
            items={[
              <>
              A straight line can only say "more is always better", or "more is always worse".',
              <SubBullets
                items={[
                  "Most things don't work like that. A room feels best at around 22°C, and worse when it's colder or hotter."
                ]}
              />
              </>
            ]}
          />
        </Locator>
        <Locator name="best-line">
          <BestLine />
        </Locator>
        <H3>Without an activation, we can only learn linear decision boundaries</H3>
        <Locator name="layers-merge">
          <Bullets
            items={[
              "Without an activation function, a linear layer only multiplies and adds. Two linear layers in a row still only multiply and add, so they can be merged into one layer.",
              <>
                Stack 100 linear layers, and the network can still do no more than one layer: draw a straight line.
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          <>
                            A linear layer's weights are a matrix <M>{"W"}</M>, and its biases a vector <M>{"b"}</M>.
                          </>,
                          <>
                            Two linear layers with no activation function between them give{" "}
                            <M>{"W^{(2)}(W^{(1)} x + b^{(1)}) + b^{(2)}"}</M>.
                            <SubBullets
                              items={[
                                <>
                                  That's <M>{"(W^{(2)} W^{(1)})\\,x + (W^{(2)} b^{(1)} + b^{(2)})"}</M>: one matrix of
                                  weights and one vector of biases, so one linear layer.
                                </>,
                                "The same goes for any number of layers: they all merge into one.",
                              ]}
                            />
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
        <Locator name="linear-collapse">
          <LinearCollapse />
        </Locator>
        <H3>Non-linearity allows us to learn non-linear decision boundaries</H3>
        <Locator name="bends-to-fit">
          <Bullets
            items={[
              "Put an activation function between linear layers and they can no longer merge into one straight line.",
              "Now the network can bend to follow the data: rising as the room warms up, peaking around 22°C, and falling again when it gets too hot.",
            ]}
          />
        </Locator>
        <Locator name="best-curve">
          <BestCurve />
        </Locator>
      </Section>

      <Section>
        <H2>Example: How ReLU adds non-linearity</H2>
        <H3>One output makes one bend</H3>
        <Locator name="relu-on-a-line">
          <Bullets
            items={[
              <>
                A linear layer on its own traces a straight line, <M>{"wx + b"}</M>.
                <SubBullets
                  items={[
                    "ReLU replaces all negative input values with 0.",
                    "ReLU leaves positive values unaffected.",
                  ]}
                />
                <div className="mt-3">
                  <Locator name="learn-more">
                    <Accordion title="Learn more">
                      <SubBullets
                        items={[
                          "We start with a single input to keep the geometry easy to picture; the same idea carries over to any number of inputs.",
                          "With two inputs, a linear output traces a tilted flat plane instead of a line, and ReLU creases it along the straight line where it crosses 0. With more inputs, it does the same in higher dimensions (a hyperplane).",
                          <>
                            Edge case: if <M>{"w = 0"}</M>, the line is completely flat (<M>{"z = b"}</M>), so ReLU either
                            leaves it untouched or flattens the whole line to 0—producing no bend.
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
        <Locator name="one-bend">
          <OneBend />
        </Locator>
        <H3>Many bends add up to a curve</H3>
        <Locator name="many-bends">
          <Bullets
            items={[
              <>
                Below shows the example we'll use to demonstrate ReLU's ability to determine non-linear decision
                boundaries - a single dimensional input, <M>{texColor(INPUT, "x")}</M>, and 2 layers with a ReLU
                activation between.
              </>,
            ]}
          />
        </Locator>
        <Locator name="network-outline">
          <NetworkOutline />
        </Locator>
        <Locator name="real-numbers-relu">
          <Bullets
            items={[
              <>
                The same network with real numbers and with ReLU activation:
                <SubBullets
                  items={[
                    <>
                      With ReLU, each <M>{texColor(WEIGHT, "W^{(1)}_i")}</M> and{" "}
                      <M>{texColor(WEIGHT_2, "W^{(2)}_i")}</M> allows for a bend and changes the slope of the curve
                      to the right of the previous bend.
                    </>,
                    "4 neurons give 4 bends: enough to rise, level off, fall and level off again, like the data.",
                    "A neuron's bias sets where its line bends (−13 bends at 13°C). Layer 2's weights are the 1.5 and −1.5 below, and its bias is 0.",
                  ]}
                />
              </>,
            ]}
          />
        </Locator>

        <Locator name="build-curve-relu">
          <BuildCurve mode={0} />
        </Locator>
        <Locator name="real-numbers-no-activation">
          <Bullets
            items={[
              <>
                The same network with real numbers and without activation:
                <SubBullets
                  items={[
                    "Without ReLU, the 4 neurons' lines are all straight, and adding them together gives another straight line.",
                  ]}
                />
              </>,
            ]}
          />
        </Locator>
        <Locator name="build-curve-no-activation">
          <BuildCurve mode={1} />
        </Locator>

        <Locator name="explore-network">
          <Bullets
            items={[
              "Explore the network with real numbers and see how output changes:",
            ]}
          />
        </Locator>
        <Locator name="example-network">
          <ExampleNetwork />
        </Locator>
      </Section>

      <Section>
        <H2>Common activation functions</H2>
        <Locator name="common">
          <Bullets
            items={[
              "They all bend the line. They differ in where they bend it, and how smoothly.",
              <>
                <strong className="text-foreground">ReLU</strong>, <M>{"\\max(0, z)"}</M>: flat below 0 and straight
                above. Simple, fast, and the default for most networks.
              </>,
              <>
                <strong className="text-foreground">Leaky ReLU</strong>: a small slope below 0 instead of flat, often
                0.01, so negative values never go completely flat. The figure uses 0.1, so the slope is easy to see.
              </>,
              <>
                <strong className="text-foreground">GELU</strong> and <strong className="text-foreground">SiLU</strong>:
                smooth versions of ReLU, with a small dip below 0. Transformers use them: GELU in BERT and GPT-2, SiLU in
                LLaMA.
              </>,
              <>
                <strong className="text-foreground">Sigmoid</strong> squashes any number into 0 to 1, and{" "}
                <strong className="text-foreground">tanh</strong> into −1 to 1. Both were common in older networks; today
                sigmoid mostly turns a final score into a probability (see{" "}
                <NoteLink to="/notes/sigmoid">sigmoid</NoteLink>).
              </>,
            ]}
          />
        </Locator>
        <Locator name="gallery">
          <Gallery />
        </Locator>
      </Section>

      <Section>
        <H2>FAQ</H2>
        <Locator name="faq">
          <div className="mt-4 space-y-3">
            <Locator name="relu-not-linear">
              <Accordion title="ReLU is made of two straight lines. Why isn't it linear?">
                <SubBullets
                  items={[
                    "Each piece is straight, but they meet at a bend, so together they aren't one straight line.",
                    <>
                      A straight line goes up by the same amount for every step. <M>{"2x + 1"}</M> gives −1, 1 and 3 at{" "}
                      <M>{"x = -1, 0, 1"}</M>: up 2 each time. ReLU gives 0, 0 and 1: up 0, then up 1.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="learned">
              <Accordion title="Is the activation function learned?">
                <SubBullets
                  items={[
                    "No, it's fixed, and usually the same across the whole layer.",
                    "The linear layer's weights and biases are learned, and they decide where each bend goes and how steep it is.",
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="last-layer">
              <Accordion title="Does the last layer have one?">
                <SubBullets
                  items={[
                    "To predict a number, like a price, the last layer has none, so it can give any number.",
                    <>
                      To give the probability of yes or no, it uses <NoteLink to="/notes/sigmoid">sigmoid</NoteLink>, and to
                      pick one of many classes, <NoteLink to="/notes/softmax">softmax</NoteLink>.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="flat-parts">
              <Accordion title="Why do the flat parts matter?">
                <SubBullets
                  items={[
                    "A network learns by following slopes. Where an activation function is flat, its slope is 0, and nothing gets through to learn from.",
                    <>
                      Sigmoid and tanh go flat far from 0, and ReLU is flat below 0. That's one reason networks normalize the
                      numbers before them: see <NoteLink to="/notes/network-normalization">network normalization</NoteLink>.
                    </>,
                  ]}
                />
              </Accordion>
            </Locator>
            <Locator name="which-one">
              <Accordion title="Which one should I use?">
                <SubBullets
                  items={[
                    "ReLU is a safe default for the layers inside a network.",
                    "Transformers mostly use GELU or SiLU, which tend to train a little better there.",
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

// the activation function's note is wider than f, so it hangs out either side rather than pushing the bracket away.
// The weighted sums' note goes on two lines, so it's no wider than Wx + b and leaves the brackets where they are; its
// second line has no tall letters, so an invisible d holds it as far down as "function" sits under "activation"
const FORMULA = [
  `\\underbrace{${texColor(ACT, "a")}}_{${texNote("activations")}} \\;=\\;`,
  `\\underbrace{${texColor(ACT, "f")}}_{\\mathclap{${texNote("activation\nfunction")}}}`,
  `\\big(\\underbrace{${texColor(WEIGHT, "W")} ${texColor(INPUT, "x")} + ${texColor(WEIGHT, "b")}}_{${texNote("weighted\n\\vphantom{d}sums, z")}}\\big)`,
].join(" ")

// the suggestion under an interactive figure: what to do, and what the reader will see
function Hint({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono">
      <Hand className="size-3.5" />
      {children}
    </span>
  )
}

// ---- worked calculations: numbers fly out of a diagram into a line of sums, and the answer flies back ----

type Spot = { x: number; y: number }
// a piece of a calculation's line: plain text, a number that flies into it from the diagram, or the answer, which flies
// back to its place. Its text can carry maths, set as `MathText` sets it
// `rank` is when a number sets off, if not in its place along the line; numbers of the same rank set off together
type Flying = { text: string; from: Spot; color?: string; rank?: number }
type Answer = { text: string; to: Spot; color?: string }
type Piece = string | Flying | Answer
const flies = (p: Piece): p is Flying => typeof p !== "string" && "from" in p
const answers = (p: Piece): p is Answer => typeof p !== "string" && "to" in p
// a negative number goes into a calculation in brackets: 3 × (−1)
const bracketed = (v: number, piece: Piece): Piece[] => (v < 0 ? ["(", piece, ")"] : [piece])
// the turns the flying numbers set off in: their ranks, or else their places among the flying numbers, in order
const rankOf = (pieces: Piece[], i: number) => (pieces[i] as Flying).rank ?? pieces.slice(0, i).filter(flies).length
const turnsOf = (pieces: Piece[]) =>
  [...new Set(pieces.flatMap((p, i) => (flies(p) ? [rankOf(pieces, i)] : [])))].sort((a, b) => a - b)
const termsOf = (pieces: Piece[]) => turnsOf(pieces).length

// ---- maths in a figure's text: ^{…} puts a superscript on the letter before it and _{…} a subscript, both smaller and
// one over the other, as in W^{(1)}_{1,2} ----

const CHAR_EM = 0.6 // a monospace character's width, against its font's size
const SCRIPT = 0.7 // a script's size, against the text it's on
const SUP_Y = -0.05 // a superscript's baseline, below the middle of the text, against the text's size
const SUB_Y = 0.63 // and a subscript's
type Run = { text: string; x: number; script?: "sup" | "sub" }

// text set in a font of `size`: the runs of characters to draw, each from its own x, and the width of the whole
function setText(text: string, size: number) {
  const char = CHAR_EM * size
  const runs: Run[] = []
  let x = 0
  let open: Run | undefined // a run of plain characters that the next one joins
  for (let i = 0; i < text.length; ) {
    const scripted = /^([^\s^_])((?:[\^_]\{[^}]*\})+)/.exec(text.slice(i))
    if (scripted) {
      // a letter, then its scripts beside it, one over the other, as wide as the wider
      runs.push({ text: scripted[1], x })
      let widest = 0
      for (const [, mark, script] of scripted[2].matchAll(/([\^_])\{([^}]*)\}/g)) {
        runs.push({ text: script, x: x + char, script: mark === "^" ? "sup" : "sub" })
        widest = Math.max(widest, script.length)
      }
      x += char * (1 + SCRIPT * widest)
      open = undefined
      i += scripted[0].length
      continue
    }
    // svg drops a text's leading and trailing spaces, so a space ends a run and only moves the next one along
    if (text[i] === " ") open = undefined
    else if (open) open.text += text[i]
    else runs.push((open = { text: text[i], x }))
    x += char
    i++
  }
  return { runs, width: x }
}

// text with its maths set, starting at x or, with `middle`, centred on it; in its colour, or the foreground
function MathText({
  x,
  y,
  text,
  size = CALC_SIZE,
  color,
  className,
  middle = false,
}: {
  x: number
  y: number // the middle of the text, up and down
  text: string
  size?: number
  color?: string
  className?: string
  middle?: boolean
}) {
  const { runs, width } = setText(text, size)
  const left = middle ? x - width / 2 : x
  return (
    <g style={color ? { fill: color } : undefined} className={cn("font-mono", !color && "fill-foreground", className)}>
      {runs.map((run, i) => (
        <text
          key={i}
          x={left + run.x}
          y={y + (run.script === "sup" ? SUP_Y * size : run.script === "sub" ? SUB_Y * size : 0)}
          dy={run.script ? undefined : "0.35em"}
          style={{ fontSize: run.script ? SCRIPT * size : size }}
        >
          {run.text}
        </text>
      ))}
    </g>
  )
}

// a calculating step, in seconds. Whatever moves is first ringed where it is and grows a little, so it's clear which
// one is about to move, then flies. The numbers go one after another, the answer shows once the last has landed,
// then a copy of it goes back to its place, as in the normalization note
const LIFT = 0.3 // being picked up
const FLY = 0.5 // and flying
const TRAVEL = LIFT + FLY
const TERM_GAP = 0.4 // between one number setting off and the next
const LIFT_SCALE = 1.3 // how much bigger a picked-up number grows
const answerAt = (terms: number) => (terms - 1) * TERM_GAP + TRAVEL + 0.1
const downAt = (terms: number) => answerAt(terms) + 0.4
const landAt = (terms: number) => downAt(terms) + TRAVEL
const CALC_SIZE = 12 // the calculation's font size
const CALC_CHAR = CHAR_EM * CALC_SIZE // and the width of a character of it
const RING_PAD = 5 // a moving number's ring reaches this far past its ends
const RING_H = 18

// a played figure's clock counts beats. The opening step is short; a calculating step lasts long enough for its
// numbers to fly up and its answer to land back down
const BEAT = 0.7 // seconds
const OPENING = 4 // beats
const CALCULATING = 6 // beats
// how many beats each step lasts, the beat each starts on, and the last before the finished figure holds
function beatClock(lengths: number[]) {
  const stops = lengths.map((_, t) => lengths.slice(0, t).reduce((sum, beats) => sum + beats, 0))
  return { stops, beats: stops.at(-1)! + lengths.at(-1)! - 1 }
}
// the step on show, and whether it's playing; with reduced motion the finished figure, nothing lit
function useBeatSteps(ref: RefObject<Element | null>, { stops, beats }: ReturnType<typeof beatClock>) {
  const { cycle, shown, reduce, controls, finish } = useStepLoop(ref, beats, BEAT, { stops })
  const tick = reduce ? stops.length - 1 : stops.findLastIndex((beat) => beat <= shown)
  return { cycle, tick, live: !reduce && shown <= beats, controls, finish }
}

// where a line's pieces go: the left edge of each, and its width, with the line centred on x or, with `start`, starting
// there
function lineLayout(pieces: Piece[], x: number, start: boolean) {
  const texts = pieces.map((p) => (typeof p === "string" ? p : p.text))
  const widths = texts.map((text) => setText(text, CALC_SIZE).width)
  const length = widths.reduce((sum, w) => sum + w, 0)
  const lefts = widths.map((_, i) => (start ? x : x - length / 2) + widths.slice(0, i).reduce((sum, w) => sum + w, 0))
  return { texts, widths, lefts, length }
}

// a step's calculation: plain text shows with whichever number beside it sets off first, so the signs are already
// there for numbers that set off later to fly into; an = beside the answer shows with it. A calculation over two rows
// is a Calc a row, each given the `turns` of both, so the numbers set off in turn from one row on to the next
function Calc({
  x,
  y,
  pieces,
  start = false,
  turns = turnsOf(pieces),
}: {
  x: number
  y: number
  pieces: Piece[]
  start?: boolean
  turns?: number[]
}) {
  const { texts, widths, lefts } = lineLayout(pieces, x, start)
  const middle = (i: number): Spot => ({ x: lefts[i] + widths[i] / 2, y })
  const flying = pieces.flatMap((p, i) => (flies(p) ? [i] : []))
  const terms = turns.length
  const answer = pieces.findIndex(answers)
  const setsOff = (i: number) => turns.indexOf(rankOf(pieces, i)) * TERM_GAP
  const showsAt = (i: number) => {
    if (answer >= 0 && Math.abs(i - answer) === 1 && texts[i].includes("=")) return answerAt(terms)
    const either = [flying.findLast((f) => f < i), flying.find((f) => f > i)].filter((f) => f !== undefined)
    return either.length ? Math.min(...either.map(setsOff)) : 0
  }
  return (
    <g>
      {pieces.map((p, i) => {
        if (flies(p)) return <Flyer key={i} text={p.text} color={p.color} from={p.from} to={middle(i)} at={setsOff(i)} />
        if (answers(p))
          return (
            <g key={i}>
              <motion.g
                initial={{ opacity: 0, y: RISE }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...FADE, delay: answerAt(terms) }}
              >
                <Value at={middle(i)} text={p.text} color={p.color} />
              </motion.g>
              <Flyer text={p.text} color={p.color} from={middle(i)} to={p.to} at={downAt(terms)} fades />
            </g>
          )
        return (
          <motion.g key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ ...FADE, delay: showsAt(i) }}>
            <MathText x={lefts[i]} y={y} text={texts[i]} />
          </motion.g>
        )
      })}
    </g>
  )
}

// a calculation once it's done: every piece in its place, in its colour
function CalcLine({ x, y, pieces, start = false }: { x: number; y: number; pieces: Piece[]; start?: boolean }) {
  const { texts, lefts } = lineLayout(pieces, x, start)
  return (
    <g>
      {pieces.map((p, i) => (
        <MathText key={i} x={lefts[i]} y={y} text={texts[i]} color={typeof p === "string" ? undefined : p.color} />
      ))}
    </g>
  )
}

// a number in a calculation, centred on its spot, in its colour or the foreground
function Value({ at, text, color }: { at: Spot; text: string; color?: string }) {
  return <MathText x={at.x} y={at.y} text={text} color={color} middle />
}

// a number on the move. First it's ringed where it starts and grows a little, so it's clear it's the one about to
// move; then it flies to where it's going, settling back to its size, and its ring fades once it lands. With `fades`,
// the number fades too, as the one it lands on takes its place
function Flyer({
  text,
  from,
  to,
  at,
  color,
  fades = false,
}: {
  text: string
  from: Spot // the middle of where it starts
  to: Spot // and of where it lands
  at: number // seconds into the step it's picked up
  color?: string
  fades?: boolean
}) {
  const [dx, dy] = [from.x - to.x, from.y - to.y]
  // held while it's picked up, then flown
  const move = { duration: TRAVEL, times: [0, LIFT / TRAVEL, 1], ease: EASE, delay: at }
  // there from the start, and gone a moment after landing
  const shown = { duration: TRAVEL + FADE.duration, times: [0, 0.05, TRAVEL / (TRAVEL + FADE.duration), 1], delay: at }
  const width = setText(text, CALC_SIZE).width + 2 * RING_PAD
  return (
    <motion.g
      initial={{ x: dx, y: dy, scale: 1, opacity: 0 }}
      animate={{ x: [dx, dx, 0], y: [dy, dy, 0], scale: [1, LIFT_SCALE, 1], opacity: fades ? [0, 1, 1, 0] : 1 }}
      transition={{ x: move, y: move, scale: move, opacity: fades ? shown : { duration: 0.1, delay: at } }}
    >
      <motion.rect
        x={to.x - width / 2}
        y={to.y - RING_H / 2}
        width={width}
        height={RING_H}
        rx={5}
        className="fill-card stroke-foreground"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={shown}
      />
      <Value at={to} text={text} color={color} />
    </motion.g>
  )
}

// a number that a calculation sends back: on the step it comes in, it fades in as the copy flying back reaches it;
// after that it's simply there
function Landing({ landing, terms, children }: { landing: boolean; terms: number; children: ReactNode }) {
  return (
    <motion.g
      key={String(landing)}
      initial={landing ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ ...FADE, delay: landAt(terms) }}
    >
      {children}
    </motion.g>
  )
}

// ---- what it is: a layer of two neurons as one matrix multiplication plus biases, then ReLU on each weighted sum ----

// two inputs, and for each neuron a row of weights and a bias: one weighted sum comes out negative and one positive
const LAYER_INPUTS = [2, 3]
const LAYER_WEIGHTS = [
  [1, -1],
  [0.5, 0.5],
]
const LAYER_BIASES = [0.5, -0.5]
// −0.5 and 2
const LAYER_Z = LAYER_WEIGHTS.map((ws, j) => ws.reduce((sum, w, i) => sum + w * LAYER_INPUTS[i], LAYER_BIASES[j]))
const LAYER_A = LAYER_Z.map(relu) // 0, 2
const [MM_NEURONS, MM_INPUTS] = [LAYER_WEIGHTS.length, LAYER_INPUTS.length]

// it opens on the weights, biases and inputs. Then a step works out each neuron's weighted sum, its row of weights
// times the inputs plus its bias, and once both are out, a step runs each one through ReLU
const NEURON_WORKING = 7 // beats: a neuron's four or five numbers take longer to fly up than two
const MM_CLOCK = beatClock([OPENING, ...LAYER_Z.map(() => NEURON_WORKING), ...LAYER_Z.map(() => CALCULATING)])
const sumStep = (j: number) => 1 + j // the step working out neuron j's weighted sum
const reluStep = (j: number) => 1 + MM_NEURONS + j // and the step running it through ReLU
const MM_CAPTIONS = [
  "a linear layer with 2 outputs: each has a row of weights in W, and a bias in b",
  "first row: its weights times the inputs, added up, plus its bias",
  "second row the same: so far only multiplying and adding, still straight lines",
  "now the non-linearity: ReLU turns the negative weighted sum into 0",
  "a positive one passes through unchanged: ReLU takes each number on its own",
]

// a line between boxes, as both layer figures draw them: a path, and where it arrives, if it ends there in an arrowhead
type Flow = { d: string; arrow?: Spot }
const FLOW_GAP = 8 // between a line and the boxes at its ends
const FLOW_DASH = 5 // the dashes that stream along a line, and the gaps between them
const FLOW_SPACE = 7
const FLOW_SECONDS = 0.5 // for the dashes to move on by one dash and gap

// viewBox units: the calculation along the top. Under it, flowing right along each neuron's row: its weights, the
// inputs, its weighted sum, ReLU and its activation, with the biases in a column under the weights. Brackets along the
// bottom mark the linear part and the non-linear part
const MM_W = 640
const MM_H = 326
const MM_CALC_Y = 24
const MM_CELL_W = 38 // narrow enough for the linear part to fit in half the width
const MM_CELL_H = 22
const MM_CELL_TEXT = 11 // the size of a cell's number
const MM_CELL_PAD = 2 // the least room either side of it: a number too long for that is set smaller
const MM_PITCH = 42 // from one column of cells to the next
const MM_ROW = 32 // from one neuron's row to the next
const MM_NAME_Y = 66 // the parts' names, over them
const MM_TOP = 80 // the first neuron's row
const MM_W_X = 64 // the weights' first column
const MM_X_X = 162 // the inputs' first cell: room for the × before it, and their name clear of the weighted sums'
const MM_Z_X = 270 // the weighted sums, ending short of the middle
const MM_A_X = 538 // the activations
const MM_PLUS_Y = 152 // the + between the weights and the biases under them
const MM_B_NAME_Y = 172 // the biases' name
const MM_B_TOP = 186 // the first neuron's bias; the second's is MM_ROW below
const MM_RING = 3 // how far the outline round what a step uses sits outside its cells
const MM_GROUP_Y = 258 // the brackets round the linear part and the non-linear part, under the biases
const MM_GROUP_NAME = 22 // and their names, this far under them
const MM_CAPTION = 314

// the middle of the cell whose top left corner is at x, top
const mmCell = (x: number, top: number): Spot => ({ x: x + MM_CELL_W / 2, y: top + MM_CELL_H / 2 })
const mmTop = (j: number) => MM_TOP + j * MM_ROW // neuron j's row
const MM_MIDDLE = MM_TOP + ((MM_NEURONS - 1) * MM_ROW + MM_CELL_H) / 2 // between the rows, where the inputs sit
const MM_X_TOP = MM_MIDDLE - MM_CELL_H / 2
const mmWeight = (j: number, i: number) => mmCell(MM_W_X + i * MM_PITCH, mmTop(j)) // neuron j's weight for input i
const mmInput = (i: number) => mmCell(MM_X_X + i * MM_PITCH, MM_X_TOP)
const mmSum = (j: number) => mmCell(MM_Z_X, mmTop(j))
const mmAct = (j: number) => mmCell(MM_A_X, mmTop(j))
// ReLU's lines, from each weighted sum straight to its activation, with ReLU's name between them
const MM_RELU = [MM_Z_X + MM_CELL_W + FLOW_GAP, MM_A_X - FLOW_GAP]
const MM_RELU_SPOT: Spot = { x: (MM_RELU[0] + MM_RELU[1]) / 2, y: MM_MIDDLE }
const mmReluFlow = (j: number): Flow => {
  const y = mmSum(j).y
  return { d: `M${MM_RELU[0]},${y} L${MM_RELU[1]},${y}`, arrow: { x: MM_RELU[1], y } }
}
const MM_W_RIGHT = MM_W_X + (MM_INPUTS - 1) * MM_PITCH + MM_CELL_W
const MM_X_RIGHT = MM_X_X + (MM_INPUTS - 1) * MM_PITCH + MM_CELL_W
const MM_B_X = (MM_W_X + MM_W_RIGHT - MM_CELL_W) / 2 // the biases' column, centred under the weights
const mmBiasTop = (j: number) => MM_B_TOP + j * MM_ROW // neuron j's bias
const mmBias = (j: number) => mmCell(MM_B_X, mmBiasTop(j))
// the names over the parts, each with its letter in its colour
const MM_NAMES = [
  { x: (MM_W_X + MM_W_RIGHT) / 2, y: MM_NAME_Y, name: "weights", letter: "W", color: WEIGHT },
  { x: (MM_X_X + MM_X_RIGHT) / 2, y: MM_NAME_Y, name: "inputs", letter: "x", color: INPUT },
  { x: mmSum(0).x, y: MM_NAME_Y, name: "weighted sums", letter: "z", color: SUM },
  { x: mmAct(0).x, y: MM_NAME_Y, name: "activations", letter: "a", color: ACT },
  { x: mmBias(0).x, y: MM_B_NAME_Y, name: "biases", letter: "b", color: WEIGHT },
]
// the signs between the parts, each midway across the gap it sits in: × and = across the rows, and + down to the biases
const MM_SIGNS = [
  { sign: "×", x: (MM_W_RIGHT + MM_X_X) / 2, y: MM_MIDDLE },
  { sign: "=", x: (MM_X_RIGHT + MM_Z_X) / 2, y: MM_MIDDLE },
  { sign: "+", x: mmBias(0).x, y: MM_PLUS_Y },
]
// the linear part and the non-linear part split the width evenly, their brackets meeting in the middle
const MM_SPLIT = (MM_W_X + MM_A_X + MM_CELL_W) / 2
const MM_GROUP_GAP = 12 // each part's bracket stops this far short of the middle, leaving room between them
const MM_GROUPS = [
  { name: "W × x + b: linear", from: MM_W_X, to: MM_SPLIT - MM_GROUP_GAP, color: SUM },
  { name: "ReLU: non-linear", from: MM_SPLIT + MM_GROUP_GAP, to: MM_A_X + MM_CELL_W, color: ACT },
]
// the weighted sums and the activations are shaded against the same number, so what ReLU changes shows
const MM_SUM_SCALE = Math.max(...LAYER_Z.map(Math.abs))

// what each step calculates: a neuron's weights times the inputs plus its bias, 1 × 2 + (−1) × 3 + 0.5 = −0.5, or a
// weighted sum through ReLU, ReLU(−0.5) = 0. Both weights fly up first, then the inputs they multiply, then the bias
const MM_CALCS: Piece[][] = [
  [],
  ...LAYER_WEIGHTS.map((weights, j): Piece[] => [
    ...weights.flatMap((w, i): Piece[] => [
      ...(i > 0 ? [" + "] : []),
      ...bracketed(w, { text: fmt(w), from: mmWeight(j, i), color: WEIGHT, rank: i }),
      " × ",
      { text: fmt(LAYER_INPUTS[i]), from: mmInput(i), color: INPUT, rank: MM_INPUTS + i },
    ]),
    " + ",
    ...bracketed(LAYER_BIASES[j], { text: fmt(LAYER_BIASES[j]), from: mmBias(j), color: WEIGHT, rank: 2 * MM_INPUTS }),
    " = ",
    { text: fmt(LAYER_Z[j]), to: mmSum(j), color: SUM },
  ]),
  ...LAYER_Z.map((z, j): Piece[] => [
    { text: "ReLU", from: MM_RELU_SPOT, color: ACT },
    "(",
    { text: fmt(z), from: mmSum(j), color: SUM },
    ")",
    " = ",
    { text: fmt(LAYER_A[j]), to: mmAct(j), color: ACT },
  ]),
]

// a cell, as the attention note draws them: shaded by the size of its number against `scale`, with the number on it,
// set smaller if it's too long to fit. Under the shading it's solid, and a little bigger, so it covers the dashed
// outline of the cell it fills in
function MatrixCell({ at, value, color, scale }: { at: Spot; value: number; color: string; scale: number }) {
  const shade = Math.min(Math.abs(value) / scale, 1)
  const box = { x: at.x - MM_CELL_W / 2, y: at.y - MM_CELL_H / 2, width: MM_CELL_W, height: MM_CELL_H, rx: 4 }
  const text = fmt(value)
  const size = Math.min(MM_CELL_TEXT, (MM_CELL_W - 2 * MM_CELL_PAD) / (CHAR_EM * text.length))
  return (
    <g>
      <rect x={box.x - 1} y={box.y - 1} width={box.width + 2} height={box.height + 2} rx={box.rx + 1} className="fill-card" />
      <rect {...box} fill={color} fillOpacity={0.08 + shade * 0.7} />
      <text
        x={at.x}
        y={at.y}
        dy="0.35em"
        textAnchor="middle"
        style={{ fontSize: size }}
        className={cn("font-mono", shade > 0.6 ? "fill-background" : "fill-foreground")}
      >
        {text}
      </text>
    </g>
  )
}

// a cell still to be worked out, dashed, as in the attention note
function EmptyCell({ at, width = MM_CELL_W }: { at: Spot; width?: number }) {
  return (
    <rect
      x={at.x - width / 2}
      y={at.y - MM_CELL_H / 2}
      width={width}
      height={MM_CELL_H}
      rx={4}
      fill="none"
      strokeDasharray="3 4"
      className="stroke-foreground/15"
    />
  )
}

// a line between boxes, ending in an arrowhead if something arrives along it; while it's `moving`, dashes stream along it
function FlowLine({ flow, color, moving }: { flow: Flow; color: string; moving: boolean }) {
  return (
    <g>
      <path d={flow.d} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={1.5} />
      {moving && (
        <motion.path
          d={flow.d}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeDasharray={`${FLOW_DASH} ${FLOW_SPACE}`}
          initial={{ strokeDashoffset: 0 }}
          animate={{ strokeDashoffset: -(FLOW_DASH + FLOW_SPACE) }}
          transition={{ duration: FLOW_SECONDS, repeat: Infinity, ease: "linear" }}
        />
      )}
      {flow.arrow && <path d={arrowhead(flow.arrow.x, flow.arrow.y)} fill="none" stroke={color} strokeWidth={1.5} />}
    </g>
  )
}

function LayerMatrix() {
  const ref = useRef<SVGSVGElement>(null)
  const { tick, live, controls } = useBeatSteps(ref, MM_CLOCK)
  const now = (t: number) => live && tick === t
  const lands = (t: number) => ({ landing: now(t), terms: termsOf(MM_CALCS[t]) })
  // the neuron whose weighted sum is being worked out, and whose is going through ReLU, or −1
  const working = LAYER_Z.findIndex((_, j) => now(sumStep(j)))
  const relued = LAYER_Z.findIndex((_, j) => now(reluStep(j)))
  const last = MM_NEURONS - 1
  // the rows the outlines are on. Out of use, they fade where they were last, or wait on the first for the first step
  const weightsRow = working >= 0 ? working : tick > sumStep(last) ? last : 0
  const sumRow = working >= 0 ? working : relued >= 0 ? relued : weightsRow
  const actRow = relued >= 0 ? relued : tick >= reluStep(last) ? last : 0
  // an outline round what a step uses, in the colour of what it holds, gliding from row to row as the attention note's do
  const ring = (x: number, top: number, width: number, shown: boolean, color: string) => (
    <rect
      width={width + 2 * MM_RING}
      height={MM_CELL_H + 2 * MM_RING}
      rx={6}
      fill="none"
      strokeWidth={1.5}
      stroke={color}
      className="pointer-events-none"
      style={{
        transform: `translate(${x - MM_RING}px, ${top - MM_RING}px)`,
        opacity: shown ? 1 : 0,
        transition: "transform 300ms ease-out, opacity 300ms",
      }}
    />
  )

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${MM_W} ${MM_H}`} className="w-full select-none">
        {/* each part's name over it, its letter in its colour, and the signs between the parts */}
        {MM_NAMES.map(({ x, y, name, letter, color }) => (
          <text key={letter} x={x} y={y} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
            {name} <tspan style={{ fill: color }}>{letter}</tspan>
          </text>
        ))}
        {MM_SIGNS.map(({ sign, x, y }) => (
          <text key={sign} x={x} y={y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
            {sign}
          </text>
        ))}

        {/* each neuron's row, flowing right: its weights, then its weighted sum, ReLU and its activation as they're
            worked out */}
        {LAYER_WEIGHTS.map((weights, j) => (
          <g key={j}>
            {weights.map((w, i) => (
              <MatrixCell key={i} at={mmWeight(j, i)} value={w} color={WEIGHT} scale={1} />
            ))}
            <EmptyCell at={mmSum(j)} />
            {tick >= sumStep(j) && (
              <Landing {...lands(sumStep(j))}>
                <MatrixCell at={mmSum(j)} value={LAYER_Z[j]} color={SUM} scale={MM_SUM_SCALE} />
              </Landing>
            )}
            {/* its ReLU line streams only while its weighted sum is going through ReLU */}
            <FlowLine flow={mmReluFlow(j)} color={ACT} moving={relued === j} />
            <EmptyCell at={mmAct(j)} />
            {tick >= reluStep(j) && (
              <Landing {...lands(reluStep(j))}>
                <MatrixCell at={mmAct(j)} value={LAYER_A[j]} color={ACT} scale={MM_SUM_SCALE} />
              </Landing>
            )}
          </g>
        ))}
        {LAYER_INPUTS.map((x, i) => (
          <MatrixCell key={i} at={mmInput(i)} value={x} color={INPUT} scale={Math.max(...LAYER_INPUTS)} />
        ))}
        {LAYER_BIASES.map((b, j) => (
          <MatrixCell key={j} at={mmBias(j)} value={b} color={WEIGHT} scale={1} />
        ))}
        {/* ReLU's name, between its lines */}
        <text x={MM_RELU_SPOT.x} y={MM_RELU_SPOT.y} dy="0.35em" textAnchor="middle" fill={ACT} className="font-mono text-[11px]">
          ReLU
        </text>

        {/* along the bottom, the linear part and the non-linear part */}
        {MM_GROUPS.map(({ name, from, to, color }) => (
          <g key={name}>
            <path d={`M${from},${MM_GROUP_Y} v5 H${to} v-5`} fill="none" stroke={color} strokeOpacity={0.5} />
            <text x={(from + to) / 2} y={MM_GROUP_Y + MM_GROUP_NAME} textAnchor="middle" fill={color} className="font-mono text-[11px]">
              {name}
            </text>
          </g>
        ))}

        {/* a neuron's weights, the inputs, its bias and the weighted sum they make; or a weighted sum and the
            activation ReLU makes of it */}
        {ring(MM_W_X, mmTop(weightsRow), MM_W_RIGHT - MM_W_X, working >= 0, WEIGHT)}
        {ring(MM_X_X, MM_X_TOP, MM_X_RIGHT - MM_X_X, working >= 0, INPUT)}
        {ring(MM_B_X, mmBiasTop(weightsRow), MM_CELL_W, working >= 0, WEIGHT)}
        {ring(MM_Z_X, mmTop(sumRow), MM_CELL_W, working >= 0 || relued >= 0, SUM)}
        {ring(MM_A_X, mmTop(actRow), MM_CELL_W, relued >= 0, ACT)}

        {/* over the diagram, so what's picked up out of it covers where it was */}
        {live && tick > 0 && <Calc key={`calc-${tick}`} x={MM_W / 2} y={MM_CALC_Y} pieces={MM_CALCS[tick]} />}

        <text x={MM_W / 2} y={MM_CAPTION} textAnchor="middle" className={CAPTION}>
          {MM_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- what it is: the same layer without its numbers: every neuron's weights meet every input, and ReLU takes each
// output only to its own activation ----

// viewBox units: laid out as the layer above, flowing right along each neuron's row, but with the inputs in a column,
// so the lines from the weights to them can cross. Brackets under the rows mark the linear part and the non-linear part
const LW_W = 640
const LW_H = 204
const LW_NAME_Y = 70 // the parts' names, over them
const LW_TOP = 84 // the first row's boxes; the second's are LW_ROW below
const LW_ROW = 44
const LW_W_X = 64 // the weights' first column; the second follows MM_PITCH on
const LW_X_X = 200 // the inputs, far enough from the weights for their lines to cross, and from the outputs for their names
const LW_Z_X = 270 // the outputs, ending short of the middle
const LW_A_X = 538 // the activations
const LW_GROUP_Y = 172 // the brackets round the linear part and the non-linear part
const LW_GROUP_NAME = 22 // and their names, this far under them

const lwTop = (r: number) => LW_TOP + r * LW_ROW // row r's boxes
const lwMiddle = (r: number) => lwTop(r) + MM_CELL_H / 2
const LW_ROWS = Array.from({ length: MM_NEURONS }, (_, r) => r) // two neurons, and two inputs, one to a row
const lwCol = (i: number) => LW_W_X + i * MM_PITCH // the weights' column i: its left edge
const LW_W_RIGHT = lwCol(MM_INPUTS - 1) + MM_CELL_W
// a straight line from the right of one box to the left of another, in the middle of their rows
const lwStraight = (fromRight: number, fromRow: number, toLeft: number, toRow: number, arrow: boolean): Flow => {
  const [x1, y1, x2, y2] = [fromRight + FLOW_GAP, lwMiddle(fromRow), toLeft - FLOW_GAP, lwMiddle(toRow)]
  return { d: `M${x1},${y1} L${x2},${y2}`, arrow: arrow ? { x: x2, y: y2 } : undefined }
}
// each weight to the input it multiplies, the weights' column i to input i, so each neuron's weights reach both inputs
// and the two neurons' lines cross. The first column's lines pass over the second column's boxes on their way
const LW_CROSS = LW_ROWS.flatMap((j) =>
  Array.from({ length: MM_INPUTS }, (_, i) => lwStraight(lwCol(i) + MM_CELL_W, j, LW_X_X, i, false)),
)
// and each output to its own activation, through ReLU
const LW_STRAIGHT = LW_ROWS.map((j) => lwStraight(LW_Z_X + MM_CELL_W, j, LW_A_X, j, true))
const LW_RELU = [LW_Z_X + MM_CELL_W + FLOW_GAP, LW_A_X - FLOW_GAP] // where ReLU's lines start and end
const LW_NAMES = [
  { x: (LW_W_X + LW_W_RIGHT) / 2, name: "weights", letter: "W", color: WEIGHT },
  { x: LW_X_X + MM_CELL_W / 2, name: "inputs", letter: "x", color: INPUT },
  { x: LW_Z_X + MM_CELL_W / 2, name: "output", letter: "z", color: SUM },
  { x: LW_A_X + MM_CELL_W / 2, name: "activations", letter: "a", color: ACT },
]
// as in the layer above, the linear part and the non-linear part split the width evenly
const LW_SPLIT = (LW_W_X + LW_A_X + MM_CELL_W) / 2
const LW_GROUPS = [
  { name: "W × x: linear", from: LW_W_X, to: LW_SPLIT - MM_GROUP_GAP, color: SUM },
  { name: "ReLU: non-linear", from: LW_SPLIT + MM_GROUP_GAP, to: LW_A_X + MM_CELL_W, color: ACT },
]

// an empty box, outlined and lightly tinted in the colour of what it would hold
function EmptyBox({ x, top, color }: { x: number; top: number; color: string }) {
  return (
    <rect
      x={x}
      y={top}
      width={MM_CELL_W}
      height={MM_CELL_H}
      rx={4}
      fill={color}
      fillOpacity={0.12}
      stroke={color}
      strokeOpacity={0.75}
      strokeWidth={1.25}
    />
  )
}

function LayerWiring() {
  // with reduced motion the lines stay still
  const moving = !useReducedMotion()

  return (
    <Figure caption="The weights cross every input into every output. ReLU sends each output straight to its own activation.">
      <svg viewBox={`0 0 ${LW_W} ${LW_H}`} className="w-full select-none">
        {/* each part's name over it, its letter in its colour */}
        {LW_NAMES.map(({ x, name, letter, color }) => (
          <text key={letter} x={x} y={LW_NAME_Y} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
            {name} <tspan style={{ fill: color }}>{letter}</tspan>
          </text>
        ))}
        <text
          x={(LW_X_X + MM_CELL_W + LW_Z_X) / 2}
          y={(lwMiddle(0) + lwMiddle(MM_NEURONS - 1)) / 2}
          dy="0.35em"
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[16px]"
        >
          =
        </text>

        {/* the boxes, empty, each row a neuron's, and the inputs one to a row */}
        {LW_ROWS.map((r) => (
          <g key={r}>
            {Array.from({ length: MM_INPUTS }, (_, i) => (
              <EmptyBox key={i} x={lwCol(i)} top={lwTop(r)} color={WEIGHT} />
            ))}
            <EmptyBox x={LW_X_X} top={lwTop(r)} color={INPUT} />
            <EmptyBox x={LW_Z_X} top={lwTop(r)} color={SUM} />
            <EmptyBox x={LW_A_X} top={lwTop(r)} color={ACT} />
          </g>
        ))}

        {/* over the boxes, lines from each weight to the input it multiplies, crossing between the neurons; and ReLU's
            from each output to its own activation, straight across */}
        {LW_CROSS.map((flow, k) => (
          <FlowLine key={k} flow={flow} color={WEIGHT} moving={moving} />
        ))}
        {LW_STRAIGHT.map((flow, k) => (
          <FlowLine key={k} flow={flow} color={ACT} moving={moving} />
        ))}
        {/* ReLU's name, between its lines */}
        <text
          x={(LW_RELU[0] + LW_RELU[1]) / 2}
          y={(lwMiddle(0) + lwMiddle(MM_NEURONS - 1)) / 2}
          dy="0.35em"
          textAnchor="middle"
          fill={ACT}
          className="font-mono text-[11px]"
        >
          ReLU
        </text>

        {/* under the rows, the linear part and the non-linear part */}
        {LW_GROUPS.map(({ name, from, to, color }) => (
          <g key={name}>
            <path d={`M${from},${LW_GROUP_Y} v5 H${to} v-5`} fill="none" stroke={color} strokeOpacity={0.5} />
            <text x={(from + to) / 2} y={LW_GROUP_Y + LW_GROUP_NAME} textAnchor="middle" fill={color} className="font-mono text-[11px]">
              {name}
            </text>
          </g>
        ))}
      </svg>
    </Figure>
  )
}

// ---- what it is: an activation function sitting between two 3D weight matrices, connected by an animated line ----

const BL3_W = 640
const BL3_H = 204
const BL3_COLS = 4
const BL3_ROWS = 4
const BL3_THICK = 10 // slab thickness along the flow axis
const BL3_UX = 16 // per-column step into 3D depth (x and y)
const BL3_UY = -8
const BL3_VY = 22 // per-row step down
const BL3_CELL_GAP = 2.5 // between neighbouring cells on a slab's face
const BL3_CELL_R = 2.5 // how round each cell's corners are
const BL3_SLAB_R = BL3_CELL_GAP / 2 + BL3_CELL_R // and the slab's, so its corner cells sit evenly inside its corners
const BL3_CORNER_STEPS = 8 // straight pieces to each of the slab's rounded corners
const BL3_Y0 = 84 // top of each slab's front edge; the 4×4 grid center sits at y = 112
const BL3_CY = BL3_Y0 + (BL3_ROWS / 2) * BL3_VY + (BL3_COLS / 2) * BL3_UY
const BL3_X1 = 103 // left edge of layer 1's slab (spans 103..177, center 140)
const BL3_X2 = 463 // left edge of layer 2's slab (spans 463..537, center 500)
const BL3_SPAN = BL3_THICK + BL3_COLS * BL3_UX // total horizontal span of one 3D slab (74)
const BL3_EXIT_DX = BL3_THICK + (BL3_COLS / 2) * BL3_UX // from slab left edge to the center of its front 4×4 face (42)
const BL3_CIRCLE_X = 320
const BL3_CIRCLE_R = 28
const BL3_NAME_Y = 26
const BL3_SHADES_1 = [
  [0.85, 0.25, 0.6, 0.4],
  [0.3, 0.9, 0.45, 0.75],
  [0.65, 0.35, 0.8, 0.2],
  [0.2, 0.7, 0.35, 0.9],
]
const BL3_SHADES_2 = [
  [0.45, 0.8, 0.25, 0.7],
  [0.85, 0.3, 0.75, 0.4],
  [0.3, 0.65, 0.9, 0.35],
  [0.75, 0.4, 0.25, 0.85],
]

const poly = (pts: [number, number][]) => pts.map(([px, py]) => `${px},${py}`).join(" ")

// a 2D matrix drawn as a 3D slab in oblique projection: an opaque card backing hides any line passing behind it,
// with a lit top face, shaded front thickness edge, and on its right-facing surface a 4×4 grid of cells, each its own
// rounded square, shaded as the attention note shades them. The slab's corners are rounded too: its face is a
// rectangle with rounded corners, and the slab is that face pushed back through its thickness
function Matrix3D({ x, y, color, shades }: { x: number; y: number; color: string; shades: number[][] }) {
  // each cell is drawn as a unit square, a column across and a row down, then laid onto the face; in those units, how
  // far in from its column's and row's edges it sits
  const across = Math.hypot(BL3_UX, BL3_UY) // a column's width, along the face
  const [insetX, insetY] = [BL3_CELL_GAP / 2 / across, BL3_CELL_GAP / 2 / BL3_VY]
  // the point c columns across the face and r rows down it, pushed `back` through the slab's thickness
  const at = (c: number, r: number, back = 0): [number, number] => [
    x + BL3_THICK - back + c * BL3_UX,
    y + c * BL3_UY + r * BL3_VY,
  ]
  // the face's outline, clockwise from angle `from` to `to` in degrees, 0 pointing along a row and 90 down a column.
  // Each quarter turn goes round one corner, the bottom right first; the straight edges join one corner to the next
  const [rc, rr] = [BL3_SLAB_R / across, BL3_SLAB_R / BL3_VY] // how far a corner's rounding reaches, in columns and rows
  // the middle of each corner's rounding, in that order
  const corners = [
    [BL3_COLS - rc, BL3_ROWS - rr],
    [rc, BL3_ROWS - rr],
    [rc, rr],
    [BL3_COLS - rc, rr],
  ]
  const outline = (from: number, to: number, back = 0) => {
    const points: [number, number][] = []
    for (let q = Math.floor(from / 90); q * 90 < to; q++) {
      const [c, r] = corners[q % 4]
      const [start, end] = [Math.max(from, q * 90), Math.min(to, q * 90 + 90)]
      for (let s = 0; s <= BL3_CORNER_STEPS; s++) {
        const a = ((start + ((end - start) * s) / BL3_CORNER_STEPS) * Math.PI) / 180
        points.push(at(c + rc * Math.cos(a), r + rr * Math.sin(a), back))
      }
    }
    return points
  }
  // where the face is lowest and highest its outline runs level, so the slab's bottom and top edges run straight back
  // from there. It's lowest partway round the bottom left corner, by how far the face leans back
  const bottom = (Math.atan2(across, BL3_UY) * 180) / Math.PI
  const top = bottom + 180 // and highest the same way round the top right one
  const split = 225 // halfway round the top left corner, where the lit top gives way to the shaded side
  const front = outline(top, bottom + 360) // the face's outline from its top, round its right side, to its bottom
  const back = outline(bottom, top, BL3_THICK) // and the back's, from its bottom, round its left side, to its top

  return (
    <g>
      {/* opaque silhouette matching the card background so incoming lines cleanly pass behind the slab */}
      <polygon points={poly([...front, ...back])} className="fill-card" />
      {/* top 3D thickness face */}
      <polygon
        points={poly([...outline(split, top, BL3_THICK), ...outline(split, top).reverse()])}
        fill={color}
        fillOpacity={0.28}
      />
      {/* front-left 3D thickness edge */}
      <polygon
        points={poly([...outline(bottom, split, BL3_THICK), ...outline(bottom, split).reverse()])}
        fill={color}
        fillOpacity={0.18}
      />
      {/* the thickness's outer edge, round the back */}
      <polyline
        points={poly([front.at(-1)!, ...back, front[0]])}
        fill="none"
        stroke={color}
        strokeOpacity={0.65}
        strokeWidth={1}
        strokeLinejoin="round"
      />
      {/* the matrix on the visible face, an entry to a cell */}
      <g transform={`matrix(${BL3_UX} ${BL3_UY} 0 ${BL3_VY} ${x + BL3_THICK} ${y})`}>
        {shades.map((row, r) =>
          row.map((shade, c) => (
            <rect
              key={`${r}-${c}`}
              x={c + insetX}
              y={r + insetY}
              width={1 - 2 * insetX}
              height={1 - 2 * insetY}
              rx={BL3_CELL_R / across}
              ry={BL3_CELL_R / BL3_VY}
              fill={color}
              fillOpacity={0.1 + shade * 0.75}
            />
          )),
        )}
      </g>
      <polygon
        points={poly(outline(0, 360))}
        fill="none"
        stroke={color}
        strokeOpacity={0.85}
        strokeWidth={1.25}
        strokeLinejoin="round"
      />
    </g>
  )
}

function BetweenLayers() {
  const moving = !useReducedMotion()
  const m1Exit = BL3_X1 + BL3_EXIT_DX
  const m2Exit = BL3_X2 + BL3_EXIT_DX
  const circleLeft = BL3_CIRCLE_X - BL3_CIRCLE_R
  const circleRight = BL3_CIRCLE_X + BL3_CIRCLE_R

  return (
    <Figure caption="An activation function sits between two linear layers: the first layer's outputs pass through it before reaching the next layer's weights.">
      <svg viewBox={`0 0 ${BL3_W} ${BL3_H}`} className="w-full select-none">
        <PartName x={BL3_X1 + BL3_SPAN / 2} y={BL3_NAME_Y} name="layer 1" letter="W^{(1)}" color={WEIGHT} />
        <PartName x={BL3_CIRCLE_X} y={BL3_NAME_Y} name="activation" letter="f" color={ACT} />
        <PartName x={BL3_X2 + BL3_SPAN / 2} y={BL3_NAME_Y} name="layer 2" letter="W^{(2)}" color={WEIGHT_2} />

        {/* input line entering behind layer 1 */}
        <text x={32} y={BL3_CY} dy="0.35em" textAnchor="middle" fill={INPUT} className="font-mono text-[12px]">
          x
        </text>
        <FlowLine
          flow={{ d: `M46,${BL3_CY} L${BL3_X1 - FLOW_GAP},${BL3_CY}`, arrow: { x: BL3_X1 - FLOW_GAP, y: BL3_CY } }}
          color={INPUT}
          moving={moving}
        />

        {/* layer 1: 3D view of a 2D weight matrix */}
        <Matrix3D x={BL3_X1} y={BL3_Y0} color={WEIGHT} shades={BL3_SHADES_1} />

        {/* animated line emerging from layer 1's face into the activation circle */}
        <circle cx={m1Exit} cy={BL3_CY} r={3.5} fill={SUM} className="stroke-card" strokeWidth={1.5} />
        <FlowLine
          flow={{ d: `M${m1Exit + 4},${BL3_CY} L${circleLeft - FLOW_GAP},${BL3_CY}`, arrow: { x: circleLeft - FLOW_GAP, y: BL3_CY } }}
          color={SUM}
          moving={moving}
        />
        <text x={(BL3_X1 + BL3_SPAN + circleLeft) / 2} y={BL3_CY - 12} textAnchor="middle" fill={SUM} className="font-mono text-[11px]">
          z
        </text>

        {/* activation function circle in the middle */}
        <circle cx={BL3_CIRCLE_X} cy={BL3_CY} r={BL3_CIRCLE_R} className="fill-card" />
        <circle
          cx={BL3_CIRCLE_X}
          cy={BL3_CY}
          r={BL3_CIRCLE_R}
          fill={ACT}
          fillOpacity={0.14}
          stroke={ACT}
          strokeWidth={1.75}
        />
        <text x={BL3_CIRCLE_X} y={BL3_CY} dy="0.35em" textAnchor="middle" fill={ACT} className="font-mono text-[13px]">
          f(z)
        </text>

        {/* animated line leaving the circle and passing behind layer 2 */}
        <FlowLine
          flow={{ d: `M${circleRight + FLOW_GAP},${BL3_CY} L${BL3_X2 - FLOW_GAP},${BL3_CY}`, arrow: { x: BL3_X2 - FLOW_GAP, y: BL3_CY } }}
          color={ACT}
          moving={moving}
        />
        <text x={(circleRight + BL3_X2) / 2} y={BL3_CY - 12} textAnchor="middle" fill={ACT} className="font-mono text-[11px]">
          a
        </text>

        {/* layer 2: 3D view of a 2D weight matrix */}
        <Matrix3D x={BL3_X2} y={BL3_Y0} color={WEIGHT_2} shades={BL3_SHADES_2} />

        {/* animated line emerging from layer 2's face to the output */}
        <circle cx={m2Exit} cy={BL3_CY} r={3.5} fill={SUM} className="stroke-card" strokeWidth={1.5} />
        <FlowLine
          flow={{ d: `M${m2Exit + 4},${BL3_CY} L592,${BL3_CY}`, arrow: { x: 592, y: BL3_CY } }}
          color={SUM}
          moving={moving}
        />
        <text x={606} y={BL3_CY} dy="0.35em" textAnchor="middle" fill={SUM} className="font-mono text-[12px]">
          y
        </text>
      </svg>
    </Figure>
  )
}

// ---- why: two inputs through two linear layers, W⁽¹⁾, b⁽¹⁾ then W⁽²⁾, b⁽²⁾, with no activation function between them,
// worked out a line at a time: it comes out as weights times x₁ and x₂ plus one bias, the same as one layer ----

// a layer's weights are a matrix, a row for each output and a column for each input: W^{(1)}_{j,i} is layer 1's weight
// from input i into output j, and b^{(1)}_{j} its bias. Everything is numbered from 1, as the inputs are
const lcWeight = (layer: number, j: number, i: number) => `W^{(${layer})}_{${j},${i}}`
const lcBias = (layer: number, j?: number) => (j === undefined ? `b^{(${layer})}` : `b^{(${layer})}_{${j}}`)
const lcInput = (i: number) => `x_{${i}}`
const lcHidden = (j: number) => `h_{${j}}`
const lcConst = (n: number) => `C_{${n}}`
const LC_INPUTS = [1, 2]
const LC_NEURONS = [1, 2] // layer 1's outputs; layer 2 has one, which gives y
// the one layer the two come to: a weight for each input and one bias, each made of both layers' parameters, in their
// colours
type Part = [text: string, color?: string]
const LC_MERGED = LC_INPUTS.map((i) =>
  LC_NEURONS.flatMap((j): Part[] => [
    ...(j > 1 ? [[" + "] as Part] : []),
    [lcWeight(2, 1, j), WEIGHT_2],
    [lcWeight(1, j, i), WEIGHT],
  ]),
)
const LC_MERGED_BIAS: Part[] = [
  ...LC_NEURONS.flatMap((j): Part[] => [
    ...(j > 1 ? [[" + "] as Part] : []),
    [lcWeight(2, 1, j), WEIGHT_2],
    [lcBias(1, j), WEIGHT],
  ]),
  [" + "],
  [lcBias(2), WEIGHT_2],
]

// it opens on the two layers. A step writes each line of the equation: each of layer 1's rows, then layer 2, then
// each h swapped for what it is, then that multiplied out. Then the two layers merge into one, and finally the three
// bracketed terms simplify to constants C₁, C₂ and C₃
const SUBSTITUTING = 7 // beats
const EXPANDING = 9 // beats
const MERGING = 7 // beats
const SIMPLIFYING = 8 // beats
const LC_CLOCK = beatClock([
  OPENING,
  ...LC_NEURONS.map(() => NEURON_WORKING),
  NEURON_WORKING,
  SUBSTITUTING,
  EXPANDING,
  MERGING,
  SIMPLIFYING,
])
const LC_LAYER2 = LC_NEURONS.length + 1 // the step working out layer 2
const LC_MERGE = LC_LAYER2 + 3 // and merging the layers
const LC_CONSTANTS = LC_MERGE + 1 // and rewriting the bracketed terms as constants C₁, C₂, C₃
const LC_CAPTIONS = [
  "two linear layers, with no activation function between them",
  "layer 1, first row: its weights times the inputs, plus its bias",
  "layer 1, second row: the same, with its own weights and bias",
  "layer 2: its weights times h₁ and h₂, plus its bias",
  "swap in what h₁ and h₂ are",
  "multiply out and gather the x₁ terms, the x₂ terms, and the constants",
  "so two layers merge into one: weights times x₁ and x₂, plus one bias",
  "so the whole thing is just C₁x₁ + C₂x₂ + C₃: one linear layer",
]
// over the figure, what it comes to, written as the note's formula is. Each constant's note is wider than its letter,
// so it hangs out either side rather than pushing the rest away
const LC_FORMULA = `\\text{2 layers without activation} \\;=\\; \\underbrace{C}_{\\mathclap{${texNote("a constant")}}} x \\;+\\; \\underbrace{d}_{\\mathclap{${texNote("a constant")}}}`
const LC_SLIDE_AT = 0.5 // seconds into the merging step that the layers start to slide together and fade
const LC_MERGED_AT = 1.1 // and that the one layer they become shows
const LC_SLIDE = 24 // how far each layer slides in towards the middle as it goes
const LC_CONST_NOTE_AT = 2.5 // seconds into the final step, after C₃ lands, that the constants callout rises in

// viewBox units, with the layer figure's cells and text: each part named over it, left to right: the inputs x, layer 1's
// weights W⁽¹⁾ (with its biases b⁽¹⁾ under them), what they give h, layer 2's weights W⁽²⁾ (with its bias b⁽²⁾ under
// them), and the output y, each joined to the next by lines. Under them the equation, a line for each step, its = signs
// one under the other
const LC_W = 640
const LC_H = 416
const LC_NAME_Y = 16 // the middle of the parts' names
const LC_TEXT = 11 // the size of the names, and of the text in the cells
const LC_TOP = 34 // the top of the first row of cells; the second is MM_ROW under it
const LC_ROW_W = MM_PITCH + MM_CELL_W // a row of two weights
const LC_CROSS = 56 // room between two parts for lines that cross or meet
const LC_ARROW = 40 // and for an arrow
// each part's left edge: the inputs', so the parts sit in the middle
const LC_X_X = (LC_W - 3 * MM_CELL_W - 2 * LC_ROW_W - 2 * LC_CROSS - 2 * LC_ARROW) / 2
const LC_W1_X = LC_X_X + MM_CELL_W + LC_CROSS // layer 1's weights'
const LC_H_X = LC_W1_X + LC_ROW_W + LC_ARROW // what they give
const LC_W2_X = LC_H_X + MM_CELL_W + LC_CROSS // layer 2's weights'
const LC_Y_X = LC_W2_X + LC_ROW_W + LC_ARROW // and the output's
const LC_B1_X = LC_W1_X + (LC_ROW_W - MM_CELL_W) / 2 // layer 1's biases, centred under its weights
const LC_B2_X = LC_W2_X + (LC_ROW_W - MM_CELL_W) / 2 // and layer 2's bias, centred under its weights
const LC_PLUS_Y = 104 // the + between each layer's weights and its bias under them
const LC_B_NAME_Y = 122 // the biases' names
const LC_B_TOP = 136 // the top of the bias cells; layer 1's second bias is MM_ROW below
const LC_MERGED_W = 112 // a weight of the one layer the two merge into, wide enough for its sum
const LC_MERGED_PITCH = LC_MERGED_W + MM_PITCH - MM_CELL_W
const LC_MERGED_ROW = LC_MERGED_PITCH + LC_MERGED_W
const LC_MERGED_X = (LC_W - LC_MERGED_ROW) / 2
const LC_MERGED_B_W = 158 // the merged layer's bias cell, wide enough for its sum
const LC_MERGED_B_X = (LC_W - LC_MERGED_B_W) / 2
const LC_LINE_GAP = 6 // between a line and the cells at its ends
const LC_EQ_TOP = 216 // the equation's first line; the rest follow LC_EQ_STEP under it
const LC_EQ_STEP = 24
const LC_EQ_DIM = 0.45 // the lines already written fade to this while the next is written
const LC_BRACKET_TOP = 348 // the callout under C₁, C₂, C₃ on the last line
const LC_BRACKET_MID = 356
const LC_BRACKET_BOT = 363
const LC_CONST_LABEL_Y = 374
const LC_CAPTION = 404

const lcRow = (j: number) => LC_TOP + (j - 1) * MM_ROW + MM_CELL_H / 2 // the middle of row j
const lcBiasRow = (j: number) => LC_B_TOP + (j - 1) * MM_ROW + MM_CELL_H / 2 // the middle of bias row j
const LC_MIDDLE = (lcRow(1) + lcRow(LC_NEURONS.length)) / 2
const lcColumn = (left: number, i: number) => left + (i - 1) * MM_PITCH + MM_CELL_W / 2 // the middle of a row's cell i
const lcX = (i: number): Spot => ({ x: LC_X_X + MM_CELL_W / 2, y: lcRow(i) })
const lcW1 = (j: number, i: number): Spot => ({ x: lcColumn(LC_W1_X, i), y: lcRow(j) })
const lcB1 = (j: number): Spot => ({ x: LC_B1_X + MM_CELL_W / 2, y: lcBiasRow(j) })
const lcH = (j: number): Spot => ({ x: LC_H_X + MM_CELL_W / 2, y: lcRow(j) })
const lcW2 = (j: number): Spot => ({ x: lcColumn(LC_W2_X, j), y: LC_MIDDLE })
const LC_B2: Spot = { x: LC_B2_X + MM_CELL_W / 2, y: LC_B_TOP + MM_CELL_H / 2 }
const LC_Y: Spot = { x: LC_Y_X + MM_CELL_W / 2, y: LC_MIDDLE }
const lcMerged = (i: number): Spot => ({ x: LC_MERGED_X + (i - 1) * LC_MERGED_PITCH + LC_MERGED_W / 2, y: LC_MIDDLE })
const LC_MERGED_B: Spot = { x: LC_W / 2, y: LC_B_TOP + MM_CELL_H / 2 }
// the names over the parts, each with its letter in its colour; the layers' names go as they merge, and the one layer
// they become gets its own
const LC_NAMES = [
  { x: lcX(1).x, name: "inputs", letter: "x", color: INPUT, merges: false },
  { x: LC_W1_X + LC_ROW_W / 2, name: "weights", letter: "W^{(1)}", color: WEIGHT, merges: true },
  { x: lcH(1).x, name: "hidden", letter: "h", color: INPUT, merges: true },
  { x: LC_W2_X + LC_ROW_W / 2, name: "weights", letter: "W^{(2)}", color: WEIGHT_2, merges: true },
  { x: LC_Y.x, name: "output", letter: "y", color: SUM, merges: false },
]

const lcLineY = (k: number) => LC_EQ_TOP + k * LC_EQ_STEP
// the equation, a line a step, each starting where its = sits at `col`:
//   h₁ = W⁽¹⁾₁,₁x₁ + W⁽¹⁾₁,₂x₂ + b⁽¹⁾₁, and h₂ the same: the weights fly down first, then the inputs, then the bias,
//     and h goes up to its cell
//   y = W⁽²⁾₁,₁h₁ + W⁽²⁾₁,₂h₂ + b⁽²⁾, the same way
//     = W⁽²⁾₁,₁(W⁽¹⁾₁,₁x₁ + W⁽¹⁾₁,₂x₂ + b⁽¹⁾₁) + … + b⁽²⁾: each h swapped for what it is, flown down all at once
//     = (W⁽²⁾₁,₁W⁽¹⁾₁,₁ + W⁽²⁾₁,₂W⁽¹⁾₂,₁) x₁ + … + (W⁽²⁾₁,₁b⁽¹⁾₁ + W⁽²⁾₁,₂b⁽¹⁾₂ + b⁽²⁾): multiplied out, each weight
//       and bias flown down from the line above, a product at a time
function lcEquation(col: number) {
  const lines: Piece[][] = []
  const starts: number[] = [] // where each line starts
  const add = (pieces: Piece[]) => {
    starts.push(col - lineLayout(pieces.slice(0, pieces.indexOf(" = ")), 0, true).length)
    lines.push(pieces)
  }
  // where a piece already written sits: the first in line k with this text
  const at = (k: number, text: string): Spot => {
    const i = lines[k].findIndex((p) => typeof p !== "string" && p.text === text)
    const { widths, lefts } = lineLayout(lines[k], starts[k], true)
    return { x: lefts[i] + widths[i] / 2, y: lcLineY(k) }
  }
  // what line k says after its =, each number flown down again from where it is there, all at once
  const copied = (k: number, rank: number) =>
    lines[k].slice(lines[k].indexOf(" = ") + 1).map((p): Piece => (flies(p) ? { ...p, from: at(k, p.text), rank } : p))

  for (const j of LC_NEURONS)
    add([
      { text: lcHidden(j), to: lcH(j), color: INPUT },
      " = ",
      ...LC_INPUTS.flatMap((i): Piece[] => [
        ...(i > 1 ? [" + "] : []),
        { text: lcWeight(1, j, i), from: lcW1(j, i), color: WEIGHT, rank: i },
        { text: lcInput(i), from: lcX(i), color: INPUT, rank: LC_INPUTS.length + i },
      ]),
      " + ",
      { text: lcBias(1, j), from: lcB1(j), color: WEIGHT, rank: 2 * LC_INPUTS.length + 1 },
    ])
  add([
    { text: "y", to: LC_Y, color: SUM },
    " = ",
    ...LC_NEURONS.flatMap((j): Piece[] => [
      ...(j > 1 ? [" + "] : []),
      { text: lcWeight(2, 1, j), from: lcW2(j), color: WEIGHT_2, rank: j },
      { text: lcHidden(j), from: lcH(j), color: INPUT, rank: LC_NEURONS.length + j },
    ]),
    " + ",
    { text: lcBias(2), from: LC_B2, color: WEIGHT_2, rank: 2 * LC_NEURONS.length + 1 },
  ])
  const layer2 = lines.length - 1
  add([
    " = ",
    ...LC_NEURONS.flatMap((j): Piece[] => [
      ...(j > 1 ? [" + "] : []),
      { text: lcWeight(2, 1, j), from: at(layer2, lcWeight(2, 1, j)), color: WEIGHT_2, rank: 2 * j },
      "(",
      ...copied(j - 1, 2 * j + 1),
      ")",
    ]),
    " + ",
    { text: lcBias(2), from: at(layer2, lcBias(2)), color: WEIGHT_2, rank: 2 * LC_NEURONS.length + 2 },
  ])
  const swapped = lines.length - 1
  const biasRank = 3 * (LC_INPUTS.length + 1)
  add([
    " = ",
    ...LC_INPUTS.flatMap((i): Piece[] => [
      ...(i > 1 ? [" + "] : []),
      "(",
      ...LC_NEURONS.flatMap((j): Piece[] => [
        ...(j > 1 ? [" + "] : []),
        { text: lcWeight(2, 1, j), from: at(swapped, lcWeight(2, 1, j)), color: WEIGHT_2, rank: 3 * i + j },
        { text: lcWeight(1, j, i), from: at(swapped, lcWeight(1, j, i)), color: WEIGHT, rank: 3 * i + j },
      ]),
      ") ",
      { text: lcInput(i), from: at(swapped, lcInput(i)), color: INPUT, rank: 3 * i + 3 },
    ]),
    " + ",
    "(",
    ...LC_NEURONS.flatMap((j): Piece[] => [
      ...(j > 1 ? [" + "] : []),
      { text: lcWeight(2, 1, j), from: at(swapped, lcWeight(2, 1, j)), color: WEIGHT_2, rank: biasRank + j },
      { text: lcBias(1, j), from: at(swapped, lcBias(1, j)), color: WEIGHT, rank: biasRank + j },
    ]),
    " + ",
    { text: lcBias(2), from: at(swapped, lcBias(2)), color: WEIGHT_2, rank: biasRank + LC_NEURONS.length + 1 },
    ")",
  ])
  const expanded = lines.length - 1
  const factorSpot = (n: number): Spot => {
    const pieces = lines[expanded]
    const { lefts } = lineLayout(pieces, starts[expanded], true)
    const opens = pieces.flatMap((p, i) => (p === "(" ? [i] : []))
    const closes = pieces.flatMap((p, i) => (p === ") " || p === ")" ? [i] : []))
    return { x: (lefts[opens[n]] + lefts[closes[n]] + CALC_CHAR) / 2, y: lcLineY(expanded) }
  }
  add([
    " = ",
    { text: lcConst(1), from: factorSpot(0), rank: 1 },
    { text: lcInput(1), from: at(expanded, lcInput(1)), color: INPUT, rank: 2 },
    " + ",
    { text: lcConst(2), from: factorSpot(1), rank: 3 },
    { text: lcInput(2), from: at(expanded, lcInput(2)), color: INPUT, rank: 4 },
    " + ",
    { text: lcConst(3), from: factorSpot(2), rank: 5 },
  ])
  return { lines, starts }
}
// the = column, so the whole equation sits in the middle
const LC_EQ_COL = (() => {
  const { lines, starts } = lcEquation(0)
  const ends = lines.map((pieces, k) => starts[k] + lineLayout(pieces, 0, true).length)
  return (LC_W - Math.min(...starts) - Math.max(...ends)) / 2
})()
const LC_EQUATION = lcEquation(LC_EQ_COL)
const LC_EXPANDED = LC_EQUATION.lines.length - 2
const LC_SIMPLIFIED = LC_EQUATION.lines.length - 1
const lcLineStep = (k: number) => (k === LC_SIMPLIFIED ? LC_CONSTANTS : k + 1)
// on the expanded line, each bracketed expression: the weights in front of each input, and the combined bias at the end
const LC_FACTORS = (() => {
  const pieces = LC_EQUATION.lines[LC_EXPANDED]
  const { lefts } = lineLayout(pieces, LC_EQUATION.starts[LC_EXPANDED], true)
  const closes = pieces.flatMap((p, i) => (p === ") " || p === ")" ? [i] : []))
  return pieces
    .flatMap((p, i) => (p === "(" ? [i] : []))
    .map((open, n) => ({ x: lefts[open], width: lefts[closes[n]] + CALC_CHAR - lefts[open], y: lcLineY(LC_EXPANDED) }))
})()
// on the last line, the horizontal middle of C₁, C₂ and C₃, so the callout bracket points straight at each
const LC_CONST_XS = [1, 2, 3].map((n) => {
  const pieces = LC_EQUATION.lines[LC_SIMPLIFIED]
  const i = pieces.findIndex((p) => typeof p !== "string" && p.text === lcConst(n))
  const { widths, lefts } = lineLayout(pieces, LC_EQUATION.starts[LC_SIMPLIFIED], true)
  return lefts[i] + widths[i] / 2
})
const LC_CONST_MID = (LC_CONST_XS[0] + LC_CONST_XS[LC_CONST_XS.length - 1]) / 2

// a cell holding a name rather than a number, in the colour of what it holds; or names in parts, each in its own
// colour, on a plain cell. Under the colour it's solid, and a little bigger, so it covers the dashed outline of the cell
// it fills in
function SymbolCell({
  at,
  text,
  color = "var(--foreground)",
  width = MM_CELL_W,
}: {
  at: Spot
  text: string | Part[]
  color?: string
  width?: number
}) {
  const box = { x: at.x - width / 2, y: at.y - MM_CELL_H / 2, width, height: MM_CELL_H, rx: 4 }
  return (
    <g>
      <rect x={box.x - 1} y={box.y - 1} width={box.width + 2} height={box.height + 2} rx={box.rx + 1} className="fill-card" />
      <rect {...box} fill={color} fillOpacity={0.3} />
      {typeof text === "string" ? (
        <MathText x={at.x} y={at.y} text={text} size={LC_TEXT} middle />
      ) : (
        <Parts x={at.x} y={at.y} parts={text} size={LC_TEXT} />
      )}
    </g>
  )
}

// text in parts, each in its own colour, one after another, centred on x
function Parts({
  x,
  y,
  parts,
  size,
  className,
}: {
  x: number
  y: number
  parts: Part[]
  size: number
  className?: string
}) {
  const widths = parts.map(([text]) => setText(text, size).width)
  const left = x - widths.reduce((sum, w) => sum + w, 0) / 2
  return (
    <g>
      {parts.map(([text, color], n) => (
        <MathText
          key={n}
          x={left + widths.slice(0, n).reduce((sum, w) => sum + w, 0)}
          y={y}
          text={text}
          size={size}
          color={color}
          className={className}
        />
      ))}
    </g>
  )
}

// a part's name, centred over it, with its letter in its colour
function PartName({ x, y = LC_NAME_Y, name, letter, color }: { x: number; y?: number; name: string; letter: string; color?: string }) {
  const words = `${name} `
  const wordsWidth = setText(words, LC_TEXT).width
  const left = x - (wordsWidth + setText(letter, LC_TEXT).width) / 2
  return (
    <g>
      <MathText x={left} y={y} text={words} size={LC_TEXT} className="fill-muted-foreground" />
      <MathText x={left + wordsWidth} y={y} text={letter} size={LC_TEXT} color={color} />
    </g>
  )
}

function LinearCollapse() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, tick, live, controls } = useBeatSteps(ref, LC_CLOCK)
  const now = (t: number) => live && tick === t
  const merged = tick >= LC_MERGE
  // the neuron of layer 1 being worked out, or 0, and the row its outlines wait on
  const neuron = LC_NEURONS.find((j) => now(j)) ?? 0
  const row = Math.max(neuron, 1)
  // an outline round what a step uses, in the colour of what it holds, gliding from row to row; `delay` holds it back
  // until what it's round shows
  const ring = (x: number, top: number, width: number, height: number, shown: boolean, color?: string, delay = 0) => (
    <rect
      width={width + 2 * MM_RING}
      height={height + 2 * MM_RING}
      rx={6}
      fill="none"
      strokeWidth={1.5}
      stroke={color}
      className={cn("pointer-events-none", !color && "stroke-foreground")}
      style={{
        transform: `translate(${x - MM_RING}px, ${top - MM_RING}px)`,
        opacity: shown ? 1 : 0,
        transition: "transform 300ms ease-out, opacity 300ms",
        transitionDelay: shown ? `0s, ${delay}s` : "0s",
      }}
    />
  )
  // a line from one cell to the next, lit while its step uses it, with an arrowhead where something arrives
  const link = (from: Spot, to: Spot, lit: boolean, arrow = false) => {
    const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
    return (
      <g>
        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeWidth={1.25} className={wire(lit)} />
        {arrow && (
          <path
            d={arrowhead(to.x, to.y)}
            transform={`rotate(${angle} ${to.x} ${to.y})`}
            fill="none"
            strokeWidth={1.25}
            className={wire(lit)}
          />
        )}
      </g>
    )
  }
  // where lines leave a cell, or a row of cells starting at `left`, and come into one
  const rightOf = (at: Spot): Spot => ({ x: at.x + MM_CELL_W / 2 + LC_LINE_GAP, y: at.y })
  const leftOf = (at: Spot): Spot => ({ x: at.x - MM_CELL_W / 2 - LC_LINE_GAP, y: at.y })
  const outOf = (left: number, width: number, y: number): Spot => ({ x: left + width + LC_LINE_GAP, y })
  const into = (left: number, y: number): Spot => ({ x: left - LC_LINE_GAP, y })
  // as the layers merge, each slides in towards the middle and fades
  const going = (slide: number) => ({
    initial: false as const,
    animate: { x: merged ? slide : 0, opacity: merged ? 0 : 1 },
    transition: { ...MOVE, delay: merged && live ? LC_SLIDE_AT : 0 },
  })
  const column = MM_ROW + MM_CELL_H // how tall a column of two cells is
  const cellTop = (y: number) => y - MM_CELL_H / 2
  // a cell that a line of the equation fills in: on the step that writes it, it fades in as the copy flying up lands
  const lands = (t: number) => ({ landing: now(t), terms: termsOf(LC_EQUATION.lines[t - 1]) })

  return (
    <Figure>
      <Tex display className="mb-4 text-[0.7rem] sm:text-lg [&_.katex-display]:mt-0">
        {LC_FORMULA}
      </Tex>
      <svg ref={ref} viewBox={`0 0 ${LC_W} ${LC_H}`} className="w-full select-none">
        {LC_NAMES.map(({ merges, ...name }, i) => (
          <motion.g key={`${i}-${cycle}`} {...(merges ? going(0) : {})}>
            <PartName {...name} />
          </motion.g>
        ))}

        {/* the inputs and the output stay put */}
        {LC_INPUTS.map((i) => (
          <SymbolCell key={i} at={lcX(i)} text={lcInput(i)} color={INPUT} />
        ))}
        <EmptyCell at={LC_Y} />
        {tick >= LC_LAYER2 && (
          <Landing {...lands(LC_LAYER2)}>
            <SymbolCell at={LC_Y} text="y" color={SUM} />
          </Landing>
        )}

        {/* layer 1: every input into each row of weights, its biases underneath, and each row on to what it gives */}
        <motion.g key={`w1-${cycle}`} {...going(LC_SLIDE)}>
          {LC_NEURONS.map((j) => (
            <g key={j}>
              {LC_INPUTS.map((i) => (
                <g key={i}>{link(rightOf(lcX(i)), into(LC_W1_X, lcRow(j)), now(j))}</g>
              ))}
              {link(outOf(LC_W1_X, LC_ROW_W, lcRow(j)), leftOf(lcH(j)), now(j), true)}
              {LC_INPUTS.map((i) => (
                <SymbolCell key={i} at={lcW1(j, i)} text={lcWeight(1, j, i)} color={WEIGHT} />
              ))}
              <SymbolCell at={lcB1(j)} text={lcBias(1, j)} color={WEIGHT} />
            </g>
          ))}
          <text x={lcB1(1).x} y={LC_PLUS_Y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
            +
          </text>
          <PartName x={lcB1(1).x} y={LC_B_NAME_Y} name="biases" letter="b^{(1)}" color={WEIGHT} />
        </motion.g>
        {/* what layer 1 gives, filled in as it's worked out */}
        <motion.g key={`h-${cycle}`} {...going(0)}>
          {LC_NEURONS.map((j) => (
            <g key={j}>
              <EmptyCell at={lcH(j)} />
              {tick >= j && (
                <Landing {...lands(j)}>
                  <SymbolCell at={lcH(j)} text={lcHidden(j)} color={INPUT} />
                </Landing>
              )}
            </g>
          ))}
        </motion.g>
        {/* layer 2: everything layer 1 gives into its one row of weights, its bias underneath, and that on to the output */}
        <motion.g key={`w2-${cycle}`} {...going(-LC_SLIDE)}>
          {LC_NEURONS.map((j) => (
            <g key={j}>{link(rightOf(lcH(j)), into(LC_W2_X, LC_MIDDLE), now(LC_LAYER2))}</g>
          ))}
          {link(outOf(LC_W2_X, LC_ROW_W, LC_MIDDLE), leftOf(LC_Y), now(LC_LAYER2), true)}
          {LC_NEURONS.map((j) => (
            <SymbolCell key={j} at={lcW2(j)} text={lcWeight(2, 1, j)} color={WEIGHT_2} />
          ))}
          <text x={LC_B2.x} y={LC_PLUS_Y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
            +
          </text>
          <PartName x={LC_B2.x} y={LC_B_NAME_Y} name="bias" letter="b^{(2)}" color={WEIGHT_2} />
          <SymbolCell at={LC_B2} text={lcBias(2)} color={WEIGHT_2} />
        </motion.g>

        {/* the one layer the two merge into, between the inputs and the output */}
        <motion.g
          key={`merged-${cycle}`}
          initial={false}
          animate={{ opacity: merged ? 1 : 0 }}
          transition={{ ...FADE, delay: merged && live ? LC_MERGED_AT : 0 }}
        >
          {LC_INPUTS.map((i) => (
            <g key={i}>{link(rightOf(lcX(i)), into(LC_MERGED_X, LC_MIDDLE), now(LC_MERGE))}</g>
          ))}
          {link(outOf(LC_MERGED_X, LC_MERGED_ROW, LC_MIDDLE), leftOf(LC_Y), now(LC_MERGE), true)}
          {LC_INPUTS.map((i) => (
            <SymbolCell key={i} at={lcMerged(i)} text={LC_MERGED[i - 1]} width={LC_MERGED_W} />
          ))}
          <MathText x={LC_W / 2} y={LC_NAME_Y} text="one layer" size={LC_TEXT} middle />
          <text x={LC_W / 2} y={LC_PLUS_Y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
            +
          </text>
          <MathText x={LC_W / 2} y={LC_B_NAME_Y} text="one bias" size={LC_TEXT} middle className="fill-muted-foreground" />
          <SymbolCell at={LC_MERGED_B} text={LC_MERGED_BIAS} width={LC_MERGED_B_W} />
        </motion.g>

        {/* the equation, a line at a time: the line being written comes in as its numbers fly down; the lines before it
            stay, faded while it's written */}
        {LC_EQUATION.lines.map((pieces, k) => {
          const step = lcLineStep(k)
          if (tick < step) return null
          const writing = now(step)
          const line = { x: LC_EQUATION.starts[k], y: lcLineY(k), pieces, start: true }
          const dim = live && !writing && (tick < LC_MERGE || (tick === LC_CONSTANTS && k < LC_EXPANDED))
          return (
            <g key={k} style={{ opacity: dim ? LC_EQ_DIM : 1 }} className="transition-opacity duration-300">
              {writing ? <Calc key={`calc-${cycle}`} {...line} /> : <CalcLine {...line} />}
            </g>
          )
        })}

        {/* under the last line, a bracket pointing to C₁, C₂ and C₃, labelling them as constants */}
        {tick >= LC_CONSTANTS && (
          <motion.g
            key={`const-note-${cycle}`}
            initial={now(LC_CONSTANTS) ? { opacity: 0, y: RISE } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...FADE, delay: now(LC_CONSTANTS) ? LC_CONST_NOTE_AT : 0 }}
          >
            {LC_CONST_XS.map((x, i) => (
              <line key={i} x1={x} x2={x} y1={LC_BRACKET_TOP} y2={LC_BRACKET_MID} strokeWidth={1.25} className="stroke-muted-foreground" />
            ))}
            <line
              x1={LC_CONST_XS[0]}
              x2={LC_CONST_XS[LC_CONST_XS.length - 1]}
              y1={LC_BRACKET_MID}
              y2={LC_BRACKET_MID}
              strokeWidth={1.25}
              className="stroke-muted-foreground"
            />
            <line
              x1={LC_CONST_MID}
              x2={LC_CONST_MID}
              y1={LC_BRACKET_MID}
              y2={LC_BRACKET_BOT}
              strokeWidth={1.25}
              className="stroke-muted-foreground"
            />
            <text
              x={LC_CONST_MID}
              y={LC_CONST_LABEL_Y}
              dy="0.35em"
              textAnchor="middle"
              className="fill-foreground font-mono text-[11px]"
            >
              These are just constants
            </text>
          </motion.g>
        )}

        {/* what each step uses: a row of layer 1's weights, the inputs, its bias and what they give; layer 2's weights,
            what they take, its bias and the output; or the one layer's weights and bias, and what each is on the last
            line */}
        {ring(LC_W1_X, cellTop(lcRow(row)), LC_ROW_W, MM_CELL_H, neuron > 0, WEIGHT)}
        {ring(LC_X_X, LC_TOP, MM_CELL_W, column, neuron > 0, INPUT)}
        {ring(LC_B1_X, cellTop(lcBiasRow(row)), MM_CELL_W, MM_CELL_H, neuron > 0, WEIGHT)}
        {ring(LC_H_X, cellTop(lcRow(row)), MM_CELL_W, MM_CELL_H, neuron > 0, INPUT)}
        {ring(LC_H_X, LC_TOP, MM_CELL_W, column, now(LC_LAYER2), INPUT)}
        {ring(LC_W2_X, cellTop(LC_MIDDLE), LC_ROW_W, MM_CELL_H, now(LC_LAYER2), WEIGHT_2)}
        {ring(LC_B2_X, LC_B_TOP, MM_CELL_W, MM_CELL_H, now(LC_LAYER2), WEIGHT_2)}
        {ring(LC_Y_X, cellTop(LC_MIDDLE), MM_CELL_W, MM_CELL_H, now(LC_LAYER2), SUM)}
        {ring(LC_MERGED_X, cellTop(LC_MIDDLE), LC_MERGED_ROW, MM_CELL_H, now(LC_MERGE), undefined, LC_MERGED_AT)}
        {ring(LC_MERGED_B_X, LC_B_TOP, LC_MERGED_B_W, MM_CELL_H, now(LC_MERGE), undefined, LC_MERGED_AT)}
        {LC_FACTORS.map(({ x, width, y }, n) => (
          <g key={n}>
            {ring(x, y - RING_H / 2 + MM_RING, width, RING_H - 2 * MM_RING, now(LC_MERGE), undefined, LC_MERGED_AT)}
          </g>
        ))}

        <text x={LC_W / 2} y={LC_CAPTION} textAnchor="middle" className={CAPTION}>
          {LC_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- why: how comfortable a room feels at each temperature, which no straight line can follow ----

// a straight line w·x + b
type Layer = { w: number; b: number }
const apply = ({ w, b }: Layer, x: number) => w * x + b

// from 0, miserable, to 10, just right: best between about 19°C and 25°C
const TEMPS = Array.from({ length: 13 }, (_, i) => 10 + 2 * i)
const COMFORT = [0.3, 0.2, 1.4, 4.3, 7.4, 8.8, 9.1, 8.7, 7.6, 4.4, 1.6, 0.4, 0.2]
// the best straight line through them: the one with the least squared error
const BEST: Layer = (() => {
  const [mt, mc] = [mean(TEMPS), mean(COMFORT)]
  const w =
    TEMPS.reduce((s, t, i) => s + (t - mt) * (COMFORT[i] - mc), 0) / TEMPS.reduce((s, t) => s + (t - mt) ** 2, 0)
  return { w, b: mc - w * mt }
})()
// words for the three parts of the data, each over the point it's placed by
const COMFORT_WORDS = [
  { word: "too cold", at: 0 },
  { word: "just right", at: 6 },
  { word: "too hot", at: 12 },
]

// viewBox units: comfort up the side, temperature along the bottom; each axis runs a little past the plot to hold its
// name, and the plots that share them line up
const CF_W = 640
const CF_LEFT = 60
const CF_RIGHT = 524
const CF_TOP = 28
const CF_BOTTOM = 196
const CF_T: [number, number] = [9, 35] // the temperature axis, a degree past the data either side
const CF_C: [number, number] = [-1, 11] // and the comfort axis, a little past 0 to 10, so lines have room
const CF_T_TICKS = [10, 14, 18, 22, 26, 30, 34]
const CF_C_TICKS = [0, 5, 10]
const CF_TICK_GAP = 8 // between the plot's edge and its numbers
const CF_X_PAST = 110 // how far the temperature axis runs past the plot to hold its name
const CF_Y_PAST = 18 // and the comfort axis past its top, to hold its name beside that end
const CF_NAME_GAP = 6 // between an axis and its name
const CF_DOT = 4
const CF_WORD_GAP = 14 // between a point and the word over it
const CF_SAMPLES = 104 // 26°C range × 4 steps/°C so integer bends (13, 19, 25, 31) hit exact vertices

const cfx = (t: number) => CF_LEFT + ((t - CF_T[0]) / (CF_T[1] - CF_T[0])) * (CF_RIGHT - CF_LEFT)
const cfy = (c: number) => CF_BOTTOM - ((c - CF_C[0]) / (CF_C[1] - CF_C[0])) * (CF_BOTTOM - CF_TOP)
// a line through the plot, run past its edges for the clip path to trim; never cut short there, so a straight line
// stays straight all the way through a change from one to another
const cfPoints = (f: (t: number) => number): Spot[] =>
  Array.from({ length: CF_SAMPLES + 1 }, (_, i) => {
    const t = CF_T[0] + ((CF_T[1] - CF_T[0]) * i) / CF_SAMPLES
    return { x: cfx(t), y: cfy(f(t)) }
  })
const cfPath = (f: (t: number) => number) =>
  cfPoints(f)
    .map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join("")

// the comfort plot's axes, its clip path, the data's points and the words over them
function ComfortPlot({ clip, children }: { clip: string; children: ReactNode }) {
  return (
    <g>
      <clipPath id={clip}>
        <rect x={CF_LEFT} y={CF_TOP} width={CF_RIGHT - CF_LEFT} height={CF_BOTTOM - CF_TOP} />
      </clipPath>
      {CF_C_TICKS.map((c) => (
        <g key={c}>
          <line
            x1={CF_LEFT}
            x2={c === 0 ? CF_RIGHT + CF_X_PAST : CF_RIGHT}
            y1={cfy(c)}
            y2={cfy(c)}
            className={c === 0 ? "stroke-foreground/25" : "stroke-foreground/5"}
          />
          <text x={CF_LEFT - CF_TICK_GAP} y={cfy(c)} dy="0.35em" textAnchor="end" className={TICK}>
            {c}
          </text>
        </g>
      ))}
      <line x1={CF_LEFT} x2={CF_LEFT} y1={CF_TOP - CF_Y_PAST} y2={CF_BOTTOM} className="stroke-foreground/25" />
      <text x={CF_LEFT - CF_NAME_GAP} y={CF_TOP - CF_Y_PAST} dy="0.8em" textAnchor="end" className={TICK}>
        comfort
      </text>
      <text x={CF_RIGHT + CF_X_PAST} y={cfy(0) + CF_NAME_GAP} dy="0.8em" textAnchor="end" className={TICK}>
        temperature <tspan fill={INPUT}>x</tspan>, °C
      </text>
      {CF_T_TICKS.map((t) => (
        <text key={t} x={cfx(t)} y={CF_BOTTOM + CF_TICK_GAP} dy="0.8em" textAnchor="middle" className={TICK}>
          {t}
        </text>
      ))}
      <g clipPath={`url(#${clip})`}>{children}</g>
      {TEMPS.map((t, i) => (
        <circle key={t} cx={cfx(t)} cy={cfy(COMFORT[i])} r={CF_DOT} className="fill-foreground stroke-card" strokeWidth={1.5} />
      ))}
      {COMFORT_WORDS.map(({ word, at }) => (
        <text
          key={word}
          x={cfx(TEMPS[at])}
          y={cfy(COMFORT[at]) - CF_WORD_GAP}
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[10px]"
        >
          {word}
        </text>
      ))}
    </g>
  )
}

const BL_H = 224
const BL_NAME_GAP = 8 // between the line's end and its name

function BestLine() {
  const clip = useClipId()
  const best = (t: number) => apply(BEST, t)
  return (
    <Figure caption="The best straight line through the points stays at about 4: it can't rise and then fall.">
      <svg viewBox={`0 0 ${CF_W} ${BL_H}`} className="w-full select-none">
        <ComfortPlot clip={clip}>
          {/* how far each point is from the line */}
          {TEMPS.map((t, i) => (
            <line
              key={t}
              x1={cfx(t)}
              x2={cfx(t)}
              y1={cfy(COMFORT[i])}
              y2={cfy(best(t))}
              strokeDasharray="2 3"
              className="stroke-muted-foreground/60"
            />
          ))}
          <path d={cfPath(best)} fill="none" stroke={SUM} strokeWidth={2.5} />
        </ComfortPlot>
        <text
          x={CF_RIGHT}
          y={cfy(best(CF_T[1])) - BL_NAME_GAP}
          textAnchor="end"
          fill={SUM}
          className="font-mono text-[11px]"
        >
          best straight line
        </text>
      </svg>
    </Figure>
  )
}

// a smooth non-linear fit through the same comfort data: the difference of two sigmoids rises into the comfortable
// range and falls back out of it
const bestCurve = (t: number) => 9.2 * (sigmoid(0.8 * (t - 16.1)) - sigmoid(0.8 * (t - 27.9)))

function BestCurve() {
  const clip = useClipId()
  return (
    <Figure caption="With a non-linear activation, the curve rises through the comfortable range and falls again when it gets too hot.">
      <svg viewBox={`0 0 ${CF_W} ${BL_H}`} className="w-full select-none">
        <ComfortPlot clip={clip}>
          {/* how far each point is from the curve */}
          {TEMPS.map((t, i) => (
            <line
              key={t}
              x1={cfx(t)}
              x2={cfx(t)}
              y1={cfy(COMFORT[i])}
              y2={cfy(bestCurve(t))}
              strokeDasharray="2 3"
              className="stroke-muted-foreground/60"
            />
          ))}
          <path d={cfPath(bestCurve)} fill="none" stroke={SUM} strokeWidth={2.5} />
        </ComfortPlot>
        <text x={cfx(28.2)} y={cfy(6.2)} fill={SUM} className="font-mono text-[11px]">
          non-linear fit
        </text>
      </svg>
    </Figure>
  )
}

// ---- how: one neuron's weighted sum, bent by ReLU where it crosses 0 ----

// viewBox units: x across, the weighted sum and the activation up, with the same distance per unit on both axes. Each
// axis runs a little past the plot and is named at that end, where nothing plotted reaches
const BD_START: Layer = { w: 2, b: 1 } // it opens on 2x + 1, which bends at x = −0.5
const BD_W = 640
const BD_UNIT = 36 // viewBox units per step of 1 on both x and y
const BD_X: [number, number] = [-7, 7]
const BD_Y: [number, number] = [-3, 5]
const BD_LEFT = 56
const BD_RIGHT = BD_LEFT + (BD_X[1] - BD_X[0]) * BD_UNIT
const BD_TOP = 22
const BD_BOTTOM = BD_TOP + (BD_Y[1] - BD_Y[0]) * BD_UNIT
const BD_H = BD_BOTTOM + 32
const BD_X_TICKS = [-6, -4, -2, 0, 2, 4, 6]
const BD_Y_TICKS = [-2, 0, 2, 4]
const BD_TICK_GAP = 8
// how far the x axis runs past the plot's right edge, to hold its name under that end, clear of the bend's name
// however far right the bend goes
const BD_X_PAST = 64
const BD_Y_PAST = 16 // and the up axis past its top, to hold its name beside that end
const BD_NAME_GAP = 6 // between an axis and its name
const BD_RING = 5 // the bend's ring
const BD_BEND_GAP = 12 // between the bend's ring and its name

const bdx = (x: number) => BD_LEFT + ((x - BD_X[0]) / (BD_X[1] - BD_X[0])) * (BD_RIGHT - BD_LEFT)
const bdy = (v: number) => BD_BOTTOM - ((v - BD_Y[0]) / (BD_Y[1] - BD_Y[0])) * (BD_BOTTOM - BD_TOP)

function OneBend() {
  const clip = useClipId()
  const [w, setW] = useState(BD_START.w)
  const [b, setB] = useState(BD_START.b)
  const z = (x: number) => w * x + b
  // where the weighted sum crosses 0, if it does
  const bend = w === 0 ? null : -b / w
  const [x0, x1] = BD_X
  const inside = bend !== null && bend > x0 && bend < x1
  // the activation: straight along the weighted sum where it's positive, flat at 0 where it isn't, so it turns at the
  // bend
  const xs = inside ? [x0, bend, x1] : [x0, x1]
  const activation = xs.map((x, i) => `${i ? "L" : "M"}${bdx(x)},${bdy(relu(z(x)))}`).join("")
  // the part ReLU sets to 0: between the weighted sum and 0, wherever the sum is negative
  const [from, to] =
    bend === null ? (b < 0 ? [x0, x1] : [x0, x0]) : w > 0 ? [x0, Math.min(Math.max(bend, x0), x1)] : [Math.min(Math.max(bend, x0), x1), x1]
  const removed = `M${bdx(from)},${bdy(0)} L${bdx(from)},${bdy(z(from))} L${bdx(to)},${bdy(z(to))} L${bdx(to)},${bdy(0)} Z`
  const solve =
    bend === null ? null : `${fmt(-b)} ÷ ${w < 0 ? `(${fmt(w)})` : fmt(w)} = ${fmt(bend)}`

  return (
    <Figure caption={<Hint>drag the weight and the bias: the bend follows where the weighted sum crosses 0</Hint>}>
      <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: SUM }} />
          weighted sum z = {lineName(w, b)}
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: ACT }} />
          activation a = ReLU(z)
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-4 rounded-sm" style={{ background: SUM, opacity: 0.25 }} />
          set to 0 by ReLU
        </span>
      </div>
      <svg viewBox={`0 0 ${BD_W} ${BD_H}`} className="mt-2 w-full select-none">
        <clipPath id={clip}>
          <rect x={BD_LEFT} y={BD_TOP} width={BD_RIGHT - BD_LEFT} height={BD_BOTTOM - BD_TOP} />
        </clipPath>
        {BD_Y_TICKS.map((v) => (
          <g key={v}>
            <line
              x1={BD_LEFT}
              x2={v === 0 ? BD_RIGHT + BD_X_PAST : BD_RIGHT}
              y1={bdy(v)}
              y2={bdy(v)}
              className={v === 0 ? "stroke-foreground/25" : "stroke-foreground/5"}
            />
            <text x={BD_LEFT - BD_TICK_GAP} y={bdy(v)} dy="0.35em" textAnchor="end" className={TICK}>
              {fmt(v)}
            </text>
          </g>
        ))}
        {BD_X_TICKS.map((x) => (
          <g key={x}>
            {x !== 0 && <line x1={bdx(x)} x2={bdx(x)} y1={BD_TOP} y2={BD_BOTTOM} className="stroke-foreground/5" />}
            <text x={bdx(x)} y={BD_BOTTOM + BD_TICK_GAP} dy="0.8em" textAnchor="middle" className={TICK}>
              {fmt(x)}
            </text>
          </g>
        ))}
        <line x1={bdx(0)} x2={bdx(0)} y1={BD_TOP - BD_Y_PAST} y2={BD_BOTTOM} className="stroke-foreground/25" />
        <text x={BD_RIGHT + BD_X_PAST} y={bdy(0) + BD_NAME_GAP} dy="0.8em" textAnchor="end" className={TICK}>
          input <tspan fill={INPUT}>x</tspan>
        </text>
        {/* both lines share the up axis, so its name gives both, coloured as their lines */}
        <text x={bdx(0) - BD_NAME_GAP} y={BD_TOP - BD_Y_PAST} dy="0.8em" textAnchor="end" className={TICK}>
          <tspan fill={SUM}>z</tspan> and <tspan fill={ACT}>a</tspan>
        </text>

        <g clipPath={`url(#${clip})`}>
          <path d={removed} fill={SUM} fillOpacity={0.18} />
          <line x1={bdx(x0)} x2={bdx(x1)} y1={bdy(z(x0))} y2={bdy(z(x1))} stroke={SUM} strokeWidth={2} />
          <path d={activation} fill="none" stroke={ACT} strokeWidth={3} strokeLinejoin="round" />
        </g>
        {inside && (
          <g>
            <line x1={bdx(bend)} x2={bdx(bend)} y1={BD_TOP} y2={BD_BOTTOM} strokeDasharray="3 4" className="stroke-foreground/40" />
            <circle cx={bdx(bend)} cy={bdy(0)} r={BD_RING} strokeWidth={1.5} className="fill-card stroke-foreground" />
            <text
              x={bdx(bend)}
              y={bdy(0) + BD_BEND_GAP}
              dy="0.8em"
              textAnchor="middle"
              className="fill-foreground font-mono text-[11px]"
            >
              bend
            </text>
          </g>
        )}
      </svg>
      <Slider value={w} onChange={setW} label="weight w" min={-3} max={3} step={0.1} format={fmt} color={WEIGHT} />
      <Slider value={b} onChange={setB} label="bias b" min={-3} max={3} step={0.1} format={fmt} color={WEIGHT} />
      <Readout>
        {solve === null ? (
          <span className="text-muted-foreground">a weight of 0 makes the weighted sum flat: no bend</span>
        ) : (
          <span className="text-muted-foreground">
            bends where <span style={{ color: SUM }}>{lineName(w, b)} = 0</span>, at x ={" "}
            <span className="text-foreground">{solve}</span>
            {!inside && ", off the plot"}
          </span>
        )}
      </Readout>
    </Figure>
  )
}

// ---- how: four neurons' bent lines, added up into the comfort curve ----

// each neuron's weighted sum is x − its bend, so it crosses 0, and ReLU bends it, at that temperature; the next layer
// multiplies it by its weight and adds them all up
const NEURONS = [
  { bend: 13, weight: 1.5 },
  { bend: 19, weight: -1.5 },
  { bend: 25, weight: -1.5 },
  { bend: 31, weight: 1.5 },
]
const BC_STEP = 2.6 // seconds
const BC_CAPTIONS = {
  relu: [
    "start at layer 2's bias, 0, then add each bent line one by one",
    "1st bends at 13°C: rises by 1.5 per degree",
    "2nd bends at 19°C (−1.5 per degree): cancels the rise, flat at 9",
    "3rd bends at 25°C (another −1.5 per degree): starts to fall",
    "4th bends at 31°C (+1.5 per degree): levels off at 0, like the data",
  ],
  none: [
    "start at layer 2's bias, 0, then add the same four outputs—without ReLU",
    "1st: without ReLU, it stays a straight line rising 1.5 per degree",
    "2nd adds −1.5 per degree everywhere: slopes cancel, flat at 9",
    "3rd adds another −1.5 per degree: still a straight line, falling",
    "4th adds 1.5 per degree back: slopes cancel again—flat at 0",
  ],
}
type Mode = 0 | 1 // with ReLU, or with no activation function
// neuron k's line, times its weight, bent by ReLU or not
const pieceOf = (k: number, mode: Mode) => (x: number) =>
  NEURONS[k].weight * (mode === 0 ? relu(x - NEURONS[k].bend) : x - NEURONS[k].bend)
// color-coded label for line k, as the example network works it out: layer 2's weight in blue, its sign with it, ReLU
// in yellow, x in green and layer 1's bias in purple, −1.5 × ReLU(x − 19)
function pieceLabel(k: number, mode: Mode) {
  const { bend, weight } = NEURONS[k]
  return (
    <>
      <tspan fill={WEIGHT_2}>{fmt(weight)}</tspan>
      {" × "}
      {mode === 0 && <tspan fill={ACT}>ReLU</tspan>}
      {"("}
      <tspan fill={INPUT}>x</tspan>
      {" − "}
      <tspan fill={WEIGHT}>{fmt(bend)}</tspan>
      {")"}
    </>
  )
}
// symbolic notation matching the network above: W⁽²⁾ₖ × ReLU(W⁽¹⁾ₖx + b⁽¹⁾ₖ), or without ReLU
function pieceNotation(k: number, mode: Mode): Part[] {
  return [
    [EN_SYMBOL.w2(k), WEIGHT_2],
    [" × "],
    ...(mode === 0 ? ([["ReLU", ACT]] as Part[]) : []),
    ["("],
    [EN_SYMBOL.w1(k), WEIGHT],
    ["x", INPUT],
    [" + "],
    [EN_SYMBOL.b1(k), WEIGHT],
    [")"],
  ]
}

// what the hover tooltip explains for the section of the curve at temperature x
function bcSection(mode: Mode, added: number, x: number): { heading: string; detail: string } {
  if (added === 0) {
    return { heading: "0 outputs added yet", detail: "The sum starts flat at layer 2's bias, 0, everywhere." }
  }
  if (mode === 1) {
    if (added === 1) {
      return {
        heading: "Straight line (+1.5/°C everywhere)",
        detail: "Without ReLU, output 1 never flattens—it climbs at +1.5 per °C across the whole plot.",
      }
    }
    if (added === 2) {
      return {
        heading: "Flat at 9 (slope 0 everywhere)",
        detail: "Output 1 (+1.5/°C) and output 2 (−1.5/°C) are both active everywhere, so their slopes cancel.",
      }
    }
    if (added === 3) {
      return {
        heading: "Straight line (−1.5/°C everywhere)",
        detail: "All 3 straight lines combine into one falling line (−1.5 per °C) with no bends.",
      }
    }
    return {
      heading: "Flat at 0 (slope 0 everywhere)",
      detail: "All 4 straight lines are active everywhere—their slopes (+1.5 − 1.5 − 1.5 + 1.5) cancel out to 0.",
    }
  }
  if (x <= NEURONS[0].bend) {
    return {
      heading: "Below 13°C · flat at 0",
      detail: "None of the ReLUs have turned on yet, so every output is 0 here.",
    }
  }
  if (added === 1 || x <= NEURONS[1].bend) {
    return {
      heading: added === 1 ? "Above 13°C · rising (+1.5/°C)" : "13°C – 19°C · rising (+1.5/°C)",
      detail: "Output 1 turned on at 13°C (+1.5 per °C), so the line climbs.",
    }
  }
  if (added === 2 || x <= NEURONS[2].bend) {
    return {
      heading: added === 2 ? "Above 19°C · flat at 9" : "19°C – 25°C · flat at 9",
      detail: "Output 2 turned on at 19°C (−1.5/°C), cancelling output 1's rise.",
    }
  }
  if (added === 3 || x <= NEURONS[3].bend) {
    return {
      heading: added === 3 ? "Above 25°C · falling (−1.5/°C)" : "25°C – 31°C · falling (−1.5/°C)",
      detail: "Output 3 turned on at 25°C (−1.5/°C), pulling the line back down.",
    }
  }
  return {
    heading: "Above 31°C · flat at 0",
    detail: "Output 4 turned on at 31°C (+1.5/°C), cancelling the fall so it levels off at 0.",
  }
}

// viewBox units: the comfort plot, as in "Real data isn't a straight line", with each neuron's line in a small plot
// under it, the four joined by + signs
const BC_H = 384
const BC_HEAD_Y = 240 // the small plots' heading
const BC_PIECE_TOP = 252 // the small plots' top edge
const BC_PIECE_H = 54
const BC_PIECE_W = 112
const BC_PIECE_X = [60, 202, 344, 486] // each small plot's left edge; the + signs sit in the gaps between
const BC_PIECE_C: [number, number] = [-12, 12] // what the small plots show of each neuron's line
const BC_FORMULA_Y = BC_PIECE_TOP + BC_PIECE_H + 16
const BC_NOTATION_Y = BC_FORMULA_Y + 15
const BC_NOTATION_SIZE = 9
const BC_BEND_Y = CF_TOP - 8 // a bend's temperature, just over the comfort plot, clear of the words in it
const BC_DOT = 3
const BC_CAPTION = 372
const BC_RIBBON = 7 // how wide the curve is drawn
const BC_RIBBON_SMALL = 5 // and each neuron's line, and the legend's sample of the line
const BC_SWATCH = 22 // the legend's sample's length

// y and the lines it adds up are pink in both figures: a ribbon, solid along its edges, with a pattern inside telling
// the two apart, stripes leaning across it with ReLU and a row of dots with no activation function. The pattern is the
// card's colour, let through a little, so it reads as a darker pink, and it turns as the line turns
type Along = Spot & { dx: number; dy: number } // a point on a line, and the way the line runs there
// a pattern: a mark every `every` along the ribbon, drawn `width` wide with its ends `cap`
type Pattern = { every: number; width: number; cap: "butt" | "round"; mark: (p: Along, ribbon: number) => string }
const BC_EDGE = 1.1 // how far in from each edge of a ribbon its pattern stays
const BC_PATTERNS: Record<Mode, Pattern> = {
  0: {
    every: 3.6,
    width: 1.1,
    cap: "butt",
    mark: ({ x, y, dx, dy }, ribbon) => {
      const across = ribbon / 2 - BC_EDGE // from the stripe's middle to its ends, across the ribbon
      const lean = 0.6 * across // and along it
      const [ax, ay] = [-dy * across - dx * lean, dx * across - dy * lean]
      return `M${x + ax},${y + ay}L${x - ax},${y - ay}`
    },
  },
  // a dot is a stroke too short to see, with round ends
  1: { every: 5.5, width: 2.8, cap: "round", mark: ({ x, y, dx, dy }) => `M${x},${y}l${dx / 100},${dy / 100}` },
}

// points every `step` along a line through `points`, starting half a step in, each with the way the line runs there
function along(points: Spot[], step: number) {
  const out: Along[] = []
  let next = step / 2 // how far into the current piece of the line the next point is
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const [dx, dy] = [(b.x - a.x) / length, (b.y - a.y) / length]
    for (; next <= length; next += step) out.push({ x: a.x + dx * next, y: a.y + dy * next, dx, dy })
    next -= length
  }
  return out
}

// a line's points, sliding from where they were to where they're given, as MOVE slides things, whenever they change,
// unless it's `still`. The pattern is laid along the line afresh as it slides, so it stays even as the line stretches
function useSliding(points: Spot[], still = false) {
  const key = points.map(({ x, y }) => `${x},${y}`).join(" ")
  const progress = useMotionValue(1)
  const ends = useRef({ key, from: points, to: points })
  const shown = useTransform(progress, (t) => {
    const { from, to } = ends.current
    return to.map((p, i) => ({ x: from[i].x + (p.x - from[i].x) * t, y: from[i].y + (p.y - from[i].y) * t }))
  })
  useEffect(() => {
    if (still || key === ends.current.key) return
    ends.current = { key, from: shown.get(), to: points }
    progress.set(0)
    const slide = animate(progress, 1, MOVE)
    return () => slide.stop()
  }, [key])
  return shown
}

// a line drawn as its figure's ribbon, `width` wide. A line the reader drags round is `still`: it's drawn where they
// put it at once, rather than sliding there after them. Its pattern is only laid in the `band` its plot shows, top to
// bottom, so a line dragged far off the plot isn't patterned all the way out there
function Ribbon({
  points,
  width,
  mode,
  still = false,
  band = [-Infinity, Infinity],
}: {
  points: Spot[]
  width: number
  mode: Mode
  still?: boolean
  band?: [number, number]
}) {
  const shown = useSliding(points, still)
  const pattern = BC_PATTERNS[mode]
  const lineOf = (pts: Spot[]) => pts.map(({ x, y }, i) => `${i ? "L" : "M"}${x},${y}`).join("")
  const marksOf = (pts: Spot[]) =>
    along(pts, pattern.every)
      .filter(({ y }) => y > band[0] - width && y < band[1] + width)
      .map((p) => pattern.mark(p, width))
      .join("")
  const line = useTransform(shown, lineOf)
  const marks = useTransform(shown, marksOf)
  return (
    <g>
      <motion.path
        d={still ? lineOf(points) : line}
        fill="none"
        stroke={SUM}
        strokeWidth={width}
        strokeLinejoin="round"
      />
      <motion.path
        d={still ? marksOf(points) : marks}
        fill="none"
        strokeWidth={pattern.width}
        strokeLinecap={pattern.cap}
        strokeOpacity={0.6}
        className="stroke-card"
      />
    </g>
  )
}

function BuildCurve({ mode }: { mode: Mode }) {
  const ref = useRef<SVGSVGElement>(null)
  const clip = useClipId()
  const [hoverX, setHoverX] = useState<number | null>(null)
  const { shown, reduce, controls } = useStepLoop(ref, NEURONS.length, BC_STEP)
  // how many neurons are added so far; with reduced motion all of them, nothing lit
  const added = reduce ? NEURONS.length : Math.min(shown, NEURONS.length)
  const live = !reduce && shown <= NEURONS.length
  const total = (x: number) => NEURONS.slice(0, added).reduce((s, _, k) => s + pieceOf(k, mode)(x), 0)

  const trackPointer = (e: React.PointerEvent<SVGRectElement>) => {
    const svg = ref.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const vx = ((e.clientX - rect.left) / rect.width) * CF_W
    const raw = CF_T[0] + ((vx - CF_LEFT) / (CF_RIGHT - CF_LEFT)) * (CF_T[1] - CF_T[0])
    const clamped = Math.min(Math.max(raw, CF_T[0]), CF_T[1])
    setHoverX(Math.round(clamped * 10) / 10)
  }

  const hoverY = hoverX !== null ? total(hoverX) : null
  const hoverInfo = hoverX !== null ? bcSection(mode, added, hoverX) : null
  const hoverLeftPct = hoverX !== null ? (cfx(hoverX) / CF_W) * 100 : 0
  const hoverTopPct =
    hoverY !== null ? (Math.min(Math.max(cfy(hoverY), CF_TOP + 6), CF_BOTTOM - 40) / BC_H) * 100 : 0
  const tooltipOnLeft = hoverX !== null && hoverX > (CF_T[0] + CF_T[1]) / 2

  return (
    <Figure
      caption={
        mode === 0
          ? "With ReLU: four bent lines add up to follow the comfort curve."
          : "Without ReLU, the same four weighted outputs stay straight lines—so their sum can only ever be one straight line (here, their slopes cancel out to 0)."
      }
    >
      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
        <span className="flex items-center gap-2">
          <svg width={BC_SWATCH} height={BC_RIBBON_SMALL}>
            <Ribbon
              points={[0, BC_SWATCH].map((x) => ({ x, y: BC_RIBBON_SMALL / 2 }))}
              width={BC_RIBBON_SMALL}
              mode={mode}
            />
          </svg>
          {mode === 0 ? "With ReLU" : "No activation function"}
        </span>
        <span className="text-[10px] text-muted-foreground/70">hover plot to inspect</span>
      </div>
      <div className="relative mt-2">
        <svg ref={ref} viewBox={`0 0 ${CF_W} ${BC_H}`} className="w-full select-none">
          <ComfortPlot clip={clip}>
            {/* with ReLU, each neuron added so far marks its bend */}
            {mode === 0 &&
              NEURONS.slice(0, added).map((n, k) => (
                <line
                  key={k}
                  x1={cfx(n.bend)}
                  x2={cfx(n.bend)}
                  y1={CF_TOP}
                  y2={CF_BOTTOM}
                  strokeDasharray="3 4"
                  className={cn("transition-colors duration-300", live && k === added - 1 ? "stroke-foreground/60" : "stroke-foreground/20")}
                />
              ))}
            <Ribbon points={cfPoints(total)} width={BC_RIBBON} mode={mode} />
            {hoverX !== null && hoverY !== null && (
              <g className="pointer-events-none">
                <line
                  x1={cfx(hoverX)}
                  x2={cfx(hoverX)}
                  y1={CF_TOP}
                  y2={CF_BOTTOM}
                  strokeDasharray="2 3"
                  className="stroke-foreground/45"
                />
                <circle
                  cx={cfx(hoverX)}
                  cy={cfy(hoverY)}
                  r={4.5}
                  fill={SUM}
                  strokeWidth={2}
                  className="stroke-card"
                />
              </g>
            )}
          </ComfortPlot>
          {mode === 0 &&
            NEURONS.slice(0, added).map((n, k) => (
              <text key={k} x={cfx(n.bend)} y={BC_BEND_Y} dy="0.35em" textAnchor="middle" className={ink(live && k === added - 1)}>
                {n.bend}°
              </text>
            ))}

          <text x={BC_PIECE_X[0]} y={BC_HEAD_Y} className={TICK}>
            {mode === 0
              ? "each neuron's bent line, times its weight, added up to make the curve above"
              : "each neuron's straight line, times its weight, added up to make the line above"}
          </text>
          <text
            x={BC_PIECE_X[0] - 6}
            y={BC_PIECE_TOP + BC_PIECE_H / 2}
            dy="0.35em"
            textAnchor="end"
            className={TICK}
          >
            0
          </text>
          {NEURONS.map((n, k) => {
            const left = BC_PIECE_X[k]
            const px = (x: number) => left + ((x - CF_T[0]) / (CF_T[1] - CF_T[0])) * BC_PIECE_W
            const py = (v: number) =>
              BC_PIECE_TOP + BC_PIECE_H - ((v - BC_PIECE_C[0]) / (BC_PIECE_C[1] - BC_PIECE_C[0])) * BC_PIECE_H
            const f = pieceOf(k, mode)
            const xs = mode === 0 ? [CF_T[0], n.bend, CF_T[1]] : [CF_T[0], CF_T[1]]
            const lit = live && k === added - 1
            const there = k < added
            return (
              <g key={k}>
                <clipPath id={`${clip}-${k}`}>
                  <rect x={left} y={BC_PIECE_TOP} width={BC_PIECE_W} height={BC_PIECE_H} />
                </clipPath>
                <rect
                  x={left}
                  y={BC_PIECE_TOP}
                  width={BC_PIECE_W}
                  height={BC_PIECE_H}
                  rx={4}
                  fill="none"
                  strokeDasharray={there ? undefined : "3 3"}
                  className={wire(lit)}
                />
                <line x1={left} x2={left + BC_PIECE_W} y1={py(0)} y2={py(0)} className="stroke-foreground/25" />
                {k > 0 && (
                  <text
                    x={(BC_PIECE_X[k - 1] + BC_PIECE_W + left) / 2}
                    y={BC_PIECE_TOP + BC_PIECE_H / 2}
                    dy="0.35em"
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono text-[14px]"
                  >
                    +
                  </text>
                )}
                {there && (
                  <motion.g
                    initial={live && k === added - 1 ? { opacity: 0, y: RISE } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={FADE}
                  >
                    <g clipPath={`url(#${clip}-${k})`}>
                      <Ribbon points={xs.map((x) => ({ x: px(x), y: py(f(x)) }))} width={BC_RIBBON_SMALL} mode={mode} />
                      {hoverX !== null && (
                        <>
                          <line
                            x1={px(hoverX)}
                            x2={px(hoverX)}
                            y1={BC_PIECE_TOP}
                            y2={BC_PIECE_TOP + BC_PIECE_H}
                            strokeDasharray="2 2"
                            className="stroke-foreground/35"
                          />
                          <circle cx={px(hoverX)} cy={py(f(hoverX))} r={2.5} fill={SUM} className="stroke-card" strokeWidth={1} />
                        </>
                      )}
                    </g>
                    {mode === 0 && <circle cx={px(n.bend)} cy={py(0)} r={BC_DOT} fill={SUM} strokeWidth={1.5} className="stroke-card" />}
                    <text
                      x={left + BC_PIECE_W / 2}
                      y={BC_FORMULA_Y}
                      textAnchor="middle"
                      opacity={!live || lit ? 1 : 0.65}
                      className="fill-muted-foreground font-mono text-[10px] transition-opacity duration-300"
                    >
                      {pieceLabel(k, mode)}
                    </text>
                    <g opacity={!live || lit ? 1 : 0.65} className="transition-opacity duration-300">
                      <Parts
                        x={left + BC_PIECE_W / 2}
                        y={BC_NOTATION_Y}
                        parts={pieceNotation(k, mode)}
                        size={BC_NOTATION_SIZE}
                        className="fill-muted-foreground"
                      />
                    </g>
                  </motion.g>
                )}
              </g>
            )
          })}

          <text x={CF_W / 2} y={BC_CAPTION} textAnchor="middle" className={CAPTION}>
            {BC_CAPTIONS[mode === 0 ? "relu" : "none"][added]}
          </text>

          {/* pointer hit area covering the main comfort plot */}
          <rect
            x={CF_LEFT}
            y={CF_TOP}
            width={CF_RIGHT - CF_LEFT}
            height={CF_BOTTOM - CF_TOP}
            fill="transparent"
            className="cursor-crosshair"
            onPointerMove={trackPointer}
            onPointerDown={trackPointer}
            onPointerLeave={() => setHoverX(null)}
          />
        </svg>

        {hoverX !== null && hoverY !== null && hoverInfo && (
          <div
            role="tooltip"
            style={
              tooltipOnLeft
                ? { right: `calc(${100 - hoverLeftPct}% + 12px)`, top: `${Math.max(2, Math.min(hoverTopPct - 4, 24))}%` }
                : { left: `calc(${hoverLeftPct}% + 12px)`, top: `${Math.max(2, Math.min(hoverTopPct - 4, 24))}%` }
            }
            className="pointer-events-none absolute z-10 w-56 rounded-lg border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-md backdrop-blur-xs"
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="text-muted-foreground">x = {fmt(hoverX)}°C</span>
              <span style={{ color: SUM }}>sum = {fmt(hoverY)}</span>
            </div>
            <div className="mt-1 font-medium text-foreground">{hoverInfo.heading}</div>
            <p className="mt-0.5 leading-snug text-muted-foreground">{hoverInfo.detail}</p>
          </div>
        )}
      </div>
      {controls}
    </Figure>
  )
}

// ---- how: the network behind the curves: one input, a layer of four neurons side by side, and one output ----

// the same neurons as a network. Layer 1 gives each neuron a weight of 1 on x and its bend as a negative bias; layer 2's
// weights are the neurons' own, and its one bias is 0. A slider picks the temperature x it works out, over the comfort
// data's range, starting at 22°C, where the room feels just right. Every weight and bias has a slider too, starting
// from those: each layer's weights and biases are a list, a neuron's to an entry, so layer 2's bias is a list of one.
// A switch takes ReLU out, leaving no activation function between the layers, as in the second curve above
const EN_X_RANGE: [number, number] = [10, 34]
const EN_X = 22
type Params = { w1: number[]; b1: number[]; w2: number[]; b2: number[] }
const EN_PARAMS: Params = {
  w1: NEURONS.map(() => 1),
  b1: NEURONS.map((n) => -n.bend),
  w2: NEURONS.map((n) => n.weight),
  b2: [0],
}
// what the network works out at x: each neuron's weighted sum and activation, and the output. At 22°C the sums are 9, 3,
// −3 and −9, the activations 9, 3, 0 and 0, and the output 9, as on the curve. Without ReLU, each activation is its
// sum, and the output 0, as on the line
const enWork = (x: number, { w1, b1, w2, b2 }: Params, mode: Mode = 0) => {
  const z = NEURONS.map((_, j) => w1[j] * x + b1[j])
  const a = mode === 0 ? z.map(relu) : z
  return { z, a, y: w2.reduce((sum, w, j) => sum + w * a[j], b2[0]) }
}
// the sums, activations and output are shaded against the biggest sum the slider can give, at one end or the other;
// dragged weights and biases can give bigger ones, which shade fully
const EN_SCALE = Math.max(...EN_X_RANGE.flatMap((x) => enWork(x, EN_PARAMS).z.map(Math.abs)))
// where the output bends, left to right: where each neuron's weighted sum crosses 0, at −b ÷ W, and ReLU bends its
// line. Only bends on the plot count, of neurons whose weight in layer 2 lets them add to the output
const enBends = ({ w1, b1, w2 }: Params) =>
  NEURONS.flatMap((_, j) => {
    const t = -b1[j] / w1[j]
    return t > CF_T[0] && t < CF_T[1] && w2[j] !== 0 ? [t] : []
  }).sort((p, q) => p - q)

// it opens on the network. A step works out each neuron's weighted sum, each from the same x; then one step runs every
// sum through ReLU at once, and the last works out the output
const RELUING = 5 // beats: the sums go through ReLU together
const EN_BEATS = [OPENING, ...NEURONS.map(() => CALCULATING), RELUING, CALCULATING]
const EN_CLOCK = beatClock(EN_BEATS)
const enSumStep = (j: number) => 1 + j // the step working out neuron j's weighted sum
const EN_RELU = 1 + NEURONS.length // the step running every sum through ReLU
const EN_OUT = EN_RELU + 1 // and the step working out the output
// what each step says; what ReLU does, if it's there, and what the output comes to depend on x and the weights and
// biases
const enCaptions = (x: number, params: Params, mode: Mode) => {
  const { z, y } = enWork(x, params, mode)
  return [
    "one input, 4 neurons side by side, one output: every neuron takes the same x",
    "neuron 1: its weight times x, plus its bias",
    "neuron 2 takes the same x, not neuron 1's result",
    "neuron 3 the same, with its own bias",
    "neuron 4 the same: none of them feeds another",
    mode === 1
      ? "without ReLU: each sum passes straight through, negative or not"
      : z.some((v) => v < 0)
        ? "ReLU on each sum: the negative ones become 0"
        : "ReLU on each sum: none is negative, so each passes through",
    `layer 2: each activation times its weight, plus the bias: comfort ${fmt(y)} at ${x}°C`,
  ]
}

// viewBox units: along the top, a bracket over each layer's parts with its name, and under them each part's name. Then,
// flowing right along each neuron's row: the input, layer 1's weights, the weighted sums, ReLU and the activations,
// into layer 2's one row of weights and the output. Each layer's biases sit under its weights: layer 1's in a column,
// and layer 2's one bias under its row. Beside layer 1's biases the equation builds up, each neuron's line level with
// its bias and the output's three rows under them
const EN_W = 640
const EN_LAYER_Y = 12 // the layers' names
const EN_BRACKET_Y = 24 // and their brackets, under them
const EN_NAME_Y = 44 // the parts' names
const EN_TOP = 58 // the first neuron's row; the rest follow MM_ROW under it
const EN_X_X = 14 // the input's left edge
const EN_W1_X = 103 // layer 1's weights', far enough on for the input's lines to fan out to every row
const EN_Z_X = 205 // the weighted sums', their name a little clear of the weights'
const EN_A_X = 314 // the activations', past ReLU's lines and their name a little clear of the sums'
const EN_W2_X = 392 // layer 2's weights', far enough on for every activation's line to come in
const EN_Y_X = 586 // the output's
const EN_PLUS_Y = 192 // the + between layer 1's weights and its biases under them
const EN_B_NAME_Y = 210 // the biases' name
const EN_B_TOP = 224 // the first neuron's bias; the rest follow MM_ROW under it
const EN_B2_PLUS_Y = 144 // the + between layer 2's weights and its bias under them
const EN_B2_NAME_Y = 162 // its bias's name
const EN_B2_TOP = 176 // and its bias
const EN_EQ_LEFT = 170 // the equation keeps right of this, clear of the biases
const EN_CAPTION_GAP = 42 // from the equation's last line to the caption under it
const EN_FOOT = 13 // and from the caption to the figure's bottom

const enCell = (left: number, y: number): Spot => ({ x: left + MM_CELL_W / 2, y }) // the middle of a cell
const enRow = (j: number) => EN_TOP + j * MM_ROW + MM_CELL_H / 2 // the middle of neuron j's row
const enBiasRow = (j: number) => EN_B_TOP + j * MM_ROW + MM_CELL_H / 2 // and of its bias's
const EN_MIDDLE = (enRow(0) + enRow(NEURONS.length - 1)) / 2 // between the rows: the input, layer 2 and the output
const EN_INPUT = enCell(EN_X_X, EN_MIDDLE)
const enW1 = (j: number) => enCell(EN_W1_X, enRow(j))
const enB1 = (j: number) => enCell(EN_W1_X, enBiasRow(j))
const enZ = (j: number) => enCell(EN_Z_X, enRow(j))
const enA = (j: number) => enCell(EN_A_X, enRow(j))
const enW2 = (j: number) => enCell(EN_W2_X + j * MM_PITCH, EN_MIDDLE)
const EN_W2_RIGHT = EN_W2_X + (NEURONS.length - 1) * MM_PITCH + MM_CELL_W
const EN_B2 = enCell((EN_W2_X + EN_W2_RIGHT - MM_CELL_W) / 2, EN_B2_TOP + MM_CELL_H / 2) // centred under them
const EN_OUTPUT = enCell(EN_Y_X, EN_MIDDLE)
// ReLU's lines, from each weighted sum straight to its activation, with ReLU's name between them; without ReLU, its
// name is faded and struck out
const EN_RELU_LINE = [EN_Z_X + MM_CELL_W + FLOW_GAP, EN_A_X - FLOW_GAP]
const EN_RELU_SPOT: Spot = { x: (EN_RELU_LINE[0] + EN_RELU_LINE[1]) / 2, y: EN_MIDDLE }
const EN_STRIKE = 16 // from the middle of the line through ReLU's name to its ends, a little past the name's
const EN_RELU_OFF = 0.55 // how much of ReLU's name shows, struck out
const enReluFlow = (j: number): Flow => {
  const y = enRow(j)
  return { d: `M${EN_RELU_LINE[0]},${y} L${EN_RELU_LINE[1]},${y}`, arrow: { x: EN_RELU_LINE[1], y } }
}
// the names over the parts, each with its letter in its colour
const EN_NAMES = [
  { x: EN_INPUT.x, name: "input", letter: "x", color: INPUT },
  { x: enW1(0).x, name: "weights", letter: "W^{(1)}", color: WEIGHT },
  { x: enZ(0).x, name: "weighted sums", letter: "z", color: SUM },
  { x: enA(0).x, name: "activations", letter: "a", color: ACT },
  { x: (EN_W2_X + EN_W2_RIGHT) / 2, name: "weights", letter: "W^{(2)}", color: WEIGHT_2 },
  { x: EN_OUTPUT.x, name: "output", letter: "y", color: SUM },
]
// and over those, which parts each layer is, in the colour of its weights: the activations sit between the layers, and
// the output comes after them
const EN_LAYERS = [
  { name: `layer 1: ${NEURONS.length} neurons`, from: EN_W1_X, to: EN_Z_X + MM_CELL_W, color: WEIGHT },
  { name: "layer 2: 1 neuron", from: EN_W2_X, to: EN_W2_RIGHT, color: WEIGHT_2 },
]

// what each step writes at x: a neuron's weight times x plus its bias, z₁ = 1 × 22 + (−13) = 9, level with its bias,
// the weight flying down first, then x, then the bias. Then the output: each of layer 2's weights times the activation
// it takes, each weight flying down with its activation, and then its bias. Dragged weights and biases can make its
// numbers long, so it takes three rows: two terms on each of the first two, and the bias and the answer on the last.
// Without ReLU, an activation can be negative, and is bracketed as a negative weight is
const enLines = (x: number, params: Params, mode: Mode): Piece[][] => {
  const { w1, b1, w2, b2 } = params
  const { z, a, y } = enWork(x, params, mode)
  // the output's terms for these neurons, joined by +
  const terms = (neurons: number[]) =>
    neurons.flatMap((j, i): Piece[] => [
      ...(i > 0 ? [" + "] : []),
      ...bracketed(w2[j], { text: fmt(w2[j]), from: enW2(j), color: WEIGHT_2, rank: j }),
      " × ",
      ...bracketed(a[j], { text: fmt(a[j]), from: enA(j), color: ACT, rank: j }),
    ])
  return [
    ...NEURONS.map((_, j): Piece[] => [
      `z_{${j + 1}}`,
      " = ",
      ...bracketed(w1[j], { text: fmt(w1[j]), from: enW1(j), color: WEIGHT }),
      " × ",
      { text: fmt(x), from: EN_INPUT, color: INPUT },
      " + ",
      ...bracketed(b1[j], { text: fmt(b1[j]), from: enB1(j), color: WEIGHT }),
      " = ",
      { text: fmt(z[j]), to: enZ(j), color: SUM },
    ]),
    ["y", " = ", ...terms([0, 1])],
    [" + ", ...terms([2, 3])],
    [
      " + ",
      ...bracketed(b2[0], { text: fmt(b2[0]), from: EN_B2, color: WEIGHT_2, rank: NEURONS.length }),
      " = ",
      { text: fmt(y), to: EN_OUTPUT, color: SUM },
    ],
  ]
}
// each neuron's line sits level with its bias, and the lines after them a row apart under the last
const enLineY = (k: number) =>
  k < NEURONS.length ? enBiasRow(k) : enBiasRow(NEURONS.length - 1) + (k - NEURONS.length + 1) * MM_ROW
// the step each of the example's lines is written on: a neuron's on its own, and all three of the output's rows on the
// output's
const EN_STEPS = [...NEURONS.map((_, j) => enSumStep(j)), EN_OUT, EN_OUT, EN_OUT]
// the caption sits under an equation's last line, and the figure ends under that
const enCaptionY = (lines: number) => enLineY(lines - 1) + EN_CAPTION_GAP
const EN_CAPTION = enCaptionY(EN_STEPS.length)
const EN_H = EN_CAPTION + EN_FOOT
// how far into a line its first = sits. The lines line their = signs up in one column, but a line starting with +
// goes on from the one above: it starts a little further in, its + under the first term
const enLead = (pieces: Piece[]) => lineLayout(pieces.slice(0, pieces.indexOf(" = ")), 0, true).length
const EN_INDENT = 2 * CALC_CHAR
const enStart = (pieces: Piece[], col: number) => (pieces[0] === " + " ? col + EN_INDENT : col - enLead(pieces))
// the column, placed so the lines, at their widest, sit in the middle of the room beside the biases
const enColumn = (lines: Piece[][]) => {
  const starts = lines.map((pieces) => enStart(pieces, 0))
  const ends = lines.map((pieces, k) => starts[k] + lineLayout(pieces, 0, true).length)
  return (EN_EQ_LEFT + EN_W - Math.min(...starts) - Math.max(...ends)) / 2
}
// the example's, for its lines at every x the slider gives with its own weights and biases, with ReLU and without, so
// it stays put as they move and the switch flips. Dragged ones can make the lines longer, and there's room for the
// longest they make before the figure's edge
const EN_EQ_COL = enColumn(
  ([0, 1] as const).flatMap((mode) =>
    Array.from({ length: EN_X_RANGE[1] - EN_X_RANGE[0] + 1 }, (_, i) => enLines(EN_X_RANGE[0] + i, EN_PARAMS, mode)),
  ).flat(),
)

// what the outline calls neuron j's parts, numbered from 1: its weight and bias in layer 1, its weighted sum and
// activation, and its weight in layer 2; and layer 2's one bias, which needs no number
const EN_SYMBOL = {
  w1: (j: number) => `W^{(1)}_{${j + 1}}`,
  b1: (j: number) => `b^{(1)}_{${j + 1}}`,
  z: (j: number) => `z_{${j + 1}}`,
  a: (j: number) => `a_{${j + 1}}`,
  w2: (j: number) => `W^{(2)}_{${j + 1}}`,
  b2: "b^{(2)}",
}

// the network both figures draw, a step at a time: over it, the layer each part is in and each part's name; the lines
// between the parts, lit while a step uses them; the cells, the sums, activations and output filling in as they're
// worked out, with outlines round what a step uses; and beside the biases the equation, each line starting at its x in
// `starts` and written on its step in `steps`. Given x, every cell shows its number as the network works x out with
// `params`, with ReLU or, in `mode` 1, without it; without x, the network's outline, every cell showing what it's
// called
function NetworkDiagram({
  x,
  params = EN_PARAMS,
  mode = 0,
  lines,
  starts,
  steps,
  tick,
  live,
  cycle,
}: {
  x?: number
  params?: Params
  mode?: Mode
  lines: Piece[][]
  starts: number[]
  steps: number[]
  tick: number
  live: boolean
  cycle: number
}) {
  const now = (t: number) => live && tick === t
  const numbers = x === undefined ? undefined : { x, ...params, ...enWork(x, params, mode) }
  // what step t writes: the pieces of its lines, as one calculation
  const written = (t: number) => lines.filter((_, k) => steps[k] === t).flat()
  // a cell holding its part of the network: its number, shaded by its size against `scale`; or in the outline, its name
  const cell = (at: Spot, color: string, name: string, value: number | undefined, scale: number) =>
    value === undefined ? (
      <SymbolCell at={at} text={name} color={color} />
    ) : (
      <MatrixCell at={at} value={value} color={color} scale={scale} />
    )
  // the neuron whose weighted sum is being worked out, or −1, and the row its outlines wait on
  const neuron = NEURONS.findIndex((_, j) => now(enSumStep(j)))
  const row = Math.max(neuron, 0)
  // an outline round what a step uses, in the colour of what it holds, gliding from row to row
  const ring = (left: number, top: number, width: number, height: number, shown: boolean, color: string) => (
    <rect
      width={width + 2 * MM_RING}
      height={height + 2 * MM_RING}
      rx={6}
      fill="none"
      strokeWidth={1.5}
      stroke={color}
      className="pointer-events-none"
      style={{
        transform: `translate(${left - MM_RING}px, ${top - MM_RING}px)`,
        opacity: shown ? 1 : 0,
        transition: "transform 300ms ease-out, opacity 300ms",
      }}
    />
  )
  // a line from one cell to the next, lit while its step uses it, with an arrowhead where something arrives
  const link = (from: Spot, to: Spot, lit: boolean, arrow = false) => {
    const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
    return (
      <g>
        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeWidth={1.25} className={wire(lit)} />
        {arrow && (
          <path
            d={arrowhead(to.x, to.y)}
            transform={`rotate(${angle} ${to.x} ${to.y})`}
            fill="none"
            strokeWidth={1.25}
            className={wire(lit)}
          />
        )}
      </g>
    )
  }
  // where lines leave a cell and come into one
  const rightOf = (at: Spot): Spot => ({ x: at.x + MM_CELL_W / 2 + LC_LINE_GAP, y: at.y })
  const leftOf = (at: Spot): Spot => ({ x: at.x - MM_CELL_W / 2 - LC_LINE_GAP, y: at.y })
  const cellTop = (y: number) => y - MM_CELL_H / 2
  const column = (NEURONS.length - 1) * MM_ROW + MM_CELL_H // how tall a column of the neurons' cells is
  // a cell a step fills in: on that step, it fades in as what flies back to it lands
  const lands = (t: number, terms: number) => ({ landing: now(t), terms })

  return (
    <g>
      {/* over the parts, the layer each is in, and under that each part's name */}
      {EN_LAYERS.map(({ name, from, to, color }) => (
        <g key={name}>
          <path d={`M${from},${EN_BRACKET_Y + 5} v-5 H${to} v5`} fill="none" stroke={color} strokeOpacity={0.5} />
          <text x={(from + to) / 2} y={EN_LAYER_Y} dy="0.35em" textAnchor="middle" fill={color} className="font-mono text-[11px]">
            {name}
          </text>
        </g>
      ))}
      {EN_NAMES.map((name) => (
        <PartName key={name.letter} {...name} y={EN_NAME_Y} />
      ))}

      {/* the input into every neuron's weight, each row on to its weighted sum, ReLU to its activation, and every
          activation into layer 2's row of weights */}
      {NEURONS.map((_, j) => (
        <g key={j}>
          {link(rightOf(EN_INPUT), leftOf(enW1(j)), now(enSumStep(j)))}
          {link(rightOf(enW1(j)), leftOf(enZ(j)), now(enSumStep(j)), true)}
          <FlowLine flow={enReluFlow(j)} color={ACT} moving={now(EN_RELU)} />
          {link(rightOf(enA(j)), { x: EN_W2_X - LC_LINE_GAP, y: EN_MIDDLE }, now(EN_OUT))}
        </g>
      ))}
      {link({ x: EN_W2_RIGHT + LC_LINE_GAP, y: EN_MIDDLE }, leftOf(EN_OUTPUT), now(EN_OUT), true)}
      {/* ReLU's name between its lines; without ReLU, faded and struck out */}
      <g style={{ opacity: mode === 0 ? 1 : EN_RELU_OFF }} className="transition-opacity duration-300">
        <text x={EN_RELU_SPOT.x} y={EN_RELU_SPOT.y} dy="0.35em" textAnchor="middle" fill={ACT} className="font-mono text-[11px]">
          ReLU
        </text>
        {mode === 1 && (
          <line
            x1={EN_RELU_SPOT.x - EN_STRIKE}
            x2={EN_RELU_SPOT.x + EN_STRIKE}
            y1={EN_RELU_SPOT.y}
            y2={EN_RELU_SPOT.y}
            stroke={ACT}
            strokeWidth={1.5}
          />
        )}
      </g>

      {/* the input, each neuron's weight and bias, and layer 2's weights; the sums, activations and output fill in
          as they're worked out */}
      {cell(EN_INPUT, INPUT, "x", numbers?.x, EN_X_RANGE[1])}
      {NEURONS.map((_, j) => (
        <g key={j}>
          {cell(enW1(j), WEIGHT, EN_SYMBOL.w1(j), numbers?.w1[j], 1)}
          {cell(enB1(j), WEIGHT, EN_SYMBOL.b1(j), numbers?.b1[j], Math.max(...EN_PARAMS.b1.map(Math.abs)))}
          <EmptyCell at={enZ(j)} />
          {tick >= enSumStep(j) && (
            <Landing {...lands(enSumStep(j), termsOf(written(enSumStep(j))))}>
              {cell(enZ(j), SUM, EN_SYMBOL.z(j), numbers?.z[j], EN_SCALE)}
            </Landing>
          )}
          <EmptyCell at={enA(j)} />
          {tick >= EN_RELU && (
            <Landing {...lands(EN_RELU, 1)}>
              {cell(enA(j), ACT, EN_SYMBOL.a(j), numbers?.a[j], EN_SCALE)}
            </Landing>
          )}
          {cell(enW2(j), WEIGHT_2, EN_SYMBOL.w2(j), numbers?.w2[j], Math.max(...EN_PARAMS.w2.map(Math.abs)))}
        </g>
      ))}
      <text x={enB1(0).x} y={EN_PLUS_Y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
        +
      </text>
      <PartName x={enB1(0).x} y={EN_B_NAME_Y} name="biases" letter="b^{(1)}" color={WEIGHT} />
      {/* layer 2's one bias, under its weights as layer 1's are under theirs, shaded as the output it adds to */}
      <text x={EN_B2.x} y={EN_B2_PLUS_Y} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
        +
      </text>
      <PartName x={EN_B2.x} y={EN_B2_NAME_Y} name="bias" letter="b^{(2)}" color={WEIGHT_2} />
      {cell(EN_B2, WEIGHT_2, EN_SYMBOL.b2, numbers?.b2[0], EN_SCALE)}
      <EmptyCell at={EN_OUTPUT} />
      {tick >= EN_OUT && (
        <Landing {...lands(EN_OUT, termsOf(written(EN_OUT)))}>
          {cell(EN_OUTPUT, SUM, "y", numbers?.y, EN_SCALE)}
        </Landing>
      )}

      {/* what each step uses: a neuron's weight, the input, its bias and its sum; every sum and activation; or the
          activations, layer 2's weights and bias, and the output */}
      {ring(EN_W1_X, cellTop(enRow(row)), MM_CELL_W, MM_CELL_H, neuron >= 0, WEIGHT)}
      {ring(EN_X_X, cellTop(EN_MIDDLE), MM_CELL_W, MM_CELL_H, neuron >= 0, INPUT)}
      {ring(EN_W1_X, cellTop(enBiasRow(row)), MM_CELL_W, MM_CELL_H, neuron >= 0, WEIGHT)}
      {ring(EN_Z_X, cellTop(enRow(row)), MM_CELL_W, MM_CELL_H, neuron >= 0, SUM)}
      {ring(EN_Z_X, EN_TOP, MM_CELL_W, column, now(EN_RELU), SUM)}
      {ring(EN_A_X, EN_TOP, MM_CELL_W, column, now(EN_RELU) || now(EN_OUT), ACT)}
      {ring(EN_W2_X, cellTop(EN_MIDDLE), EN_W2_RIGHT - EN_W2_X, MM_CELL_H, now(EN_OUT), WEIGHT_2)}
      {ring(EN_B2.x - MM_CELL_W / 2, cellTop(EN_B2.y), MM_CELL_W, MM_CELL_H, now(EN_OUT), WEIGHT_2)}
      {ring(EN_Y_X, cellTop(EN_MIDDLE), MM_CELL_W, MM_CELL_H, now(EN_OUT), SUM)}

      {/* the equation, a step at a time: the line being written comes in as its pieces fly down, and the lines before
          it stay, faded while it's written */}
      {lines.map((pieces, k) => {
        const step = steps[k]
        if (tick < step) return null
        const writing = now(step)
        const line = { x: starts[k], y: enLineY(k), pieces, start: true }
        return (
          <g key={k} style={{ opacity: live && !writing ? LC_EQ_DIM : 1 }} className="transition-opacity duration-300">
            {writing ? (
              <Calc key={`calc-${cycle}`} {...line} turns={turnsOf(written(step))} />
            ) : (
              <CalcLine {...line} />
            )}
          </g>
        )
      })}
      {/* through ReLU, every sum flies to its activation at once; with numbers, a negative one lands as 0 */}
      {now(EN_RELU) &&
        NEURONS.map((_, j) => (
          <Flyer
            key={`${j}-${cycle}`}
            text={numbers ? fmt(numbers.z[j]) : EN_SYMBOL.z(j)}
            from={enZ(j)}
            to={enA(j)}
            at={downAt(1)}
            fades
          />
        ))}
    </g>
  )
}

// viewBox units: the comfort plot, as the curves above draw it, with each bend's temperature over it
const EP_BEND_GAP = 36 // a bend's temperature is left out if it would come closer than this to the up axis or the last

// what the network gives at every temperature, for these weights and biases: on the comfort plot, the output's curve
// with a dashed line at each bend, and the point at x, joined to the temperature axis by a dashed line. The curve only
// turns at its bends, so it's drawn straight from one to the next. Without ReLU it has none: it's one straight line,
// dotted where the curve is striped, as the curves above tell the two apart
function OutputPlot({ x, params, mode }: { x: number; params: Params; mode: Mode }) {
  const clip = useClipId()
  const output = (t: number) => enWork(t, params, mode).y
  const bends = mode === 0 ? enBends(params) : []
  const curve = [CF_T[0], ...bends, CF_T[1]].map((t) => ({ x: cfx(t), y: cfy(output(t)) }))
  // the bends' temperatures to show: left out where one would run into the up axis or the one before it
  const named = bends.reduce<number[]>((shown, t) => {
    const last = shown.length ? cfx(shown[shown.length - 1]) : CF_LEFT - EP_BEND_GAP / 2
    return cfx(t) - last < EP_BEND_GAP ? shown : [...shown, t]
  }, [])

  return (
    <div className="mt-4">
      <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
        <svg width={BC_SWATCH} height={BC_RIBBON_SMALL}>
          <Ribbon
            points={[0, BC_SWATCH].map((x) => ({ x, y: BC_RIBBON_SMALL / 2 }))}
            width={BC_RIBBON_SMALL}
            mode={mode}
          />
        </svg>
        output y, at every x
      </div>
      <svg viewBox={`0 0 ${CF_W} ${BL_H}`} className="mt-2 w-full select-none">
        <ComfortPlot clip={clip}>
          {bends.map((t, i) => (
            <line
              key={i}
              x1={cfx(t)}
              x2={cfx(t)}
              y1={CF_TOP}
              y2={CF_BOTTOM}
              strokeDasharray="3 4"
              className="stroke-foreground/20"
            />
          ))}
          <line
            x1={cfx(x)}
            x2={cfx(x)}
            y1={cfy(0)}
            y2={cfy(output(x))}
            stroke={INPUT}
            strokeOpacity={0.6}
            strokeDasharray="2 3"
          />
          <Ribbon points={curve} width={BC_RIBBON} mode={mode} still band={[CF_TOP, CF_BOTTOM]} />
        </ComfortPlot>
        {/* x's point goes over the data's points, which sit over the curve */}
        <g clipPath={`url(#${clip})`}>
          <circle cx={cfx(x)} cy={cfy(output(x))} r={4.5} fill={SUM} strokeWidth={2} className="stroke-card" />
        </g>
        {named.map((t, i) => (
          <text key={i} x={cfx(t)} y={BC_BEND_Y} dy="0.35em" textAnchor="middle" className={ink(false)}>
            {fmt(Math.round(t * 10) / 10)}°
          </text>
        ))}
      </svg>
    </div>
  )
}

// how each kind of slider runs, in its layer's colour: every weight from −3 to 3; layer 1's biases far enough either
// way to put a bend anywhere on the plot, whichever way its weight points; and layer 2's bias about the plot's height
// either way
const EN_RANGES = {
  w1: { color: WEIGHT, min: -3, max: 3, step: 0.1 },
  b1: { color: WEIGHT, min: -40, max: 40, step: 1 },
  w2: { color: WEIGHT_2, min: -3, max: 3, step: 0.1 },
  b2: { color: WEIGHT_2, min: -10, max: 10, step: 0.5 },
}
// the sliders, laid out as the equation is: each neuron's weight and bias in layer 1 side by side, as its line takes
// them, then layer 2's weights two to a row, as its rows add them up, and its bias. Each is named as the network names
// it, in its layer's colour; the names are made once here, so dragging doesn't set their maths again
const enSlider = (key: keyof Params, j: number, symbol: string) => ({
  key,
  j,
  name: <Tex>{texColor(EN_RANGES[key].color, symbol)}</Tex>,
})
const EN_SLIDERS = [
  ...NEURONS.flatMap((_, j) => [enSlider("w1", j, EN_SYMBOL.w1(j)), enSlider("b1", j, EN_SYMBOL.b1(j))]),
  ...NEURONS.map((_, j) => enSlider("w2", j, EN_SYMBOL.w2(j))),
  enSlider("b2", 0, EN_SYMBOL.b2),
]

// the big switch between the network with ReLU and without it. Each side has a sample of the line the plot draws for
// it, striped or dotted, at the plot's thickness; the thumb slides under the one picked
const EN_SWITCH_SWATCH = 28 // the sample's length
function ReluSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div
      role="group"
      aria-label="activation function"
      className="relative mt-5 grid grid-cols-2 rounded-full border bg-muted/40 p-1 font-mono text-sm sm:text-base"
    >
      <motion.span
        className="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-background shadow"
        initial={false}
        animate={{ x: mode === 0 ? "0%" : "100%" }}
        transition={FADE}
      />
      {([0, 1] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onChange(m)}
          className={cn(
            "relative flex items-center justify-center gap-3 rounded-full py-3 transition-colors",
            mode === m ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <svg width={EN_SWITCH_SWATCH} height={BC_RIBBON}>
            <Ribbon
              points={[0, EN_SWITCH_SWATCH].map((x) => ({ x, y: BC_RIBBON / 2 }))}
              width={BC_RIBBON}
              mode={m}
            />
          </svg>
          {m === 0 ? "with ReLU" : "without ReLU"}
        </button>
      ))}
    </div>
  )
}

function ExampleNetwork() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, tick, live, controls, finish } = useBeatSteps(ref, EN_CLOCK)
  // the temperature it works out, its weights and biases, and whether it has ReLU. Changing any of them shows the
  // finished figure for them, paused; play then walks through it from the start
  const [x, setX] = useState(EN_X)
  const [params, setParams] = useState(EN_PARAMS)
  const [mode, setMode] = useState<Mode>(0)
  const lines = enLines(x, params, mode)
  // neuron j's weight or bias, dragged to v
  const drag = (key: keyof Params, j: number) => (v: number) => {
    setParams((ps) => ({ ...ps, [key]: ps[key].map((p, i) => (i === j ? v : p)) }))
    finish()
  }
  const moved = EN_SLIDERS.some(({ key, j }) => params[key][j] !== EN_PARAMS[key][j])

  return (
    <Figure caption="Each neuron in layer 1 takes x on its own, side by side. Layer 2 multiplies each activation by its weight, then adds them up with its bias.">
      <svg ref={ref} viewBox={`0 0 ${EN_W} ${EN_H}`} className="w-full select-none">
        <NetworkDiagram
          x={x}
          params={params}
          mode={mode}
          lines={lines}
          starts={lines.map((pieces) => enStart(pieces, EN_EQ_COL))}
          steps={EN_STEPS}
          tick={tick}
          live={live}
          cycle={cycle}
        />
        <text x={EN_W / 2} y={EN_CAPTION} textAnchor="middle" className={CAPTION}>
          {enCaptions(x, params, mode)[tick]}
        </text>
      </svg>
      {controls}
      <ReluSwitch
        mode={mode}
        onChange={(m) => {
          setMode(m)
          finish()
        }}
      />
      <OutputPlot x={x} params={params} mode={mode} />
      <Slider
        value={x}
        onChange={(v) => {
          setX(v)
          finish()
        }}
        label="input x"
        min={EN_X_RANGE[0]}
        max={EN_X_RANGE[1]}
        step={1}
        format={(v) => `${v}°C`}
        color={INPUT}
      />
      <div className="grid gap-x-6 sm:grid-cols-2">
        {EN_SLIDERS.map(({ key, j, name }) => (
          <Slider
            key={`${key}-${j}`}
            value={params[key][j]}
            onChange={drag(key, j)}
            label={name}
            format={fmt}
            {...EN_RANGES[key]}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            setParams(EN_PARAMS)
            finish()
          }}
          disabled={!moved}
          className="flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
        >
          <RotateCcw className="size-3" />
          reset weights and biases
        </button>
        <p className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
          <Hand className="size-3.5" />
          drag x to move along the curve, or a weight or bias to reshape it
        </p>
      </div>
    </Figure>
  )
}

// ---- how: the same network without its numbers, worked through in symbols down to what its output is ----

// it walks through the network as the example does, then writes the output out in full, a step for each activation in
// the output's line, swapped for what it is
const SWAPPING = 4 // beats: a term's pieces fly down, with nothing to fly back
const OL_CLOCK = beatClock([...EN_BEATS, ...NEURONS.map(() => SWAPPING)])
const OL_CAPTIONS = [
  "one input, 4 neurons side by side, one output: every neuron takes the same x",
  "neuron 1: its weight times x, plus its bias",
  "neuron 2 takes the same x, not neuron 1's result",
  "neuron 3 the same, with its own bias",
  "neuron 4 the same: none of them feeds another",
  "ReLU on each sum: a₁ = ReLU(z₁), and the same for the rest",
  "layer 2: each activation times its weight, plus the bias",
  "swap in what a₁ is: ReLU of neuron 1's weighted sum",
  "then a₂: ReLU of neuron 2's weighted sum",
  "then a₃, the same way",
  "and a₄: so y adds up every neuron's ReLU, each times its weight, plus the bias",
]
// the outline's equation, each line starting where its = sits at `col`:
//   z₁ = W⁽¹⁾₁ × x + b⁽¹⁾₁, and z₂ to z₄ the same: the weight flies down first, then x, then the bias, and z₁ goes up
//     to its cell
//   y = W⁽²⁾₁ × a₁ + W⁽²⁾₂ × a₂ + W⁽²⁾₃ × a₃ + W⁽²⁾₄ × a₄ + b⁽²⁾: each of layer 2's weights flies down with its
//     activation, then its bias, and y goes up to the output
//     = W⁽²⁾₁ × ReLU(W⁽¹⁾₁ × x + b⁽¹⁾₁), then + W⁽²⁾₂ × ReLU(W⁽¹⁾₂ × x + b⁽¹⁾₂), a line for each neuron with its sign
//     where the = sits, or a + further in: each activation swapped for what it is, its weight flown down from the
//     output's line, ReLU from its name in the network, and the neuron's weighted sum from its line. The last brings
//     layer 2's bias down from the output's line with it
function olEquation(col: number) {
  const lines: Piece[][] = [
    ...NEURONS.map((_, j): Piece[] => [
      { text: EN_SYMBOL.z(j), to: enZ(j), color: SUM },
      " = ",
      { text: EN_SYMBOL.w1(j), from: enW1(j), color: WEIGHT },
      " × ",
      { text: "x", from: EN_INPUT, color: INPUT },
      " + ",
      { text: EN_SYMBOL.b1(j), from: enB1(j), color: WEIGHT },
    ]),
    [
      { text: "y", to: EN_OUTPUT, color: SUM },
      " = ",
      ...NEURONS.flatMap((_, j): Piece[] => [
        ...(j > 0 ? [" + "] : []),
        { text: EN_SYMBOL.w2(j), from: enW2(j), color: WEIGHT_2, rank: j },
        " × ",
        { text: EN_SYMBOL.a(j), from: enA(j), color: ACT, rank: j },
      ]),
      " + ",
      { text: EN_SYMBOL.b2, from: EN_B2, color: WEIGHT_2, rank: NEURONS.length },
    ],
  ]
  const starts = lines.map((pieces) => enStart(pieces, col))
  // where a piece already written sits: the one in line k with this text
  const at = (k: number, text: string): Spot => {
    const i = lines[k].findIndex((p) => typeof p !== "string" && p.text === text)
    const { widths, lefts } = lineLayout(lines[k], starts[k], true)
    return { x: lefts[i] + widths[i] / 2, y: enLineY(k) }
  }
  const output = NEURONS.length // the output's line
  // what neuron j's weighted sum is, each piece flown down again from its line, all at once
  const sum = (j: number) =>
    lines[j]
      .slice(lines[j].indexOf(" = ") + 1)
      .map((p): Piece => (flies(p) ? { ...p, from: at(j, p.text), rank: 2 } : p))
  const bias: Piece[] = [" + ", { text: EN_SYMBOL.b2, from: at(output, EN_SYMBOL.b2), color: WEIGHT_2, rank: 3 }]
  const terms = NEURONS.map((_, j): Piece[] => [
    j > 0 ? " + " : " = ",
    { text: EN_SYMBOL.w2(j), from: at(output, EN_SYMBOL.w2(j)), color: WEIGHT_2, rank: 0 },
    " × ",
    { text: "ReLU", from: EN_RELU_SPOT, color: ACT, rank: 1 },
    "(",
    ...sum(j),
    ")",
    ...(j === NEURONS.length - 1 ? bias : []),
  ])
  const all = [...lines, ...terms]
  // each line written on a step of its own: a neuron's on its step, then a line a step from the output's on
  return {
    lines: all,
    starts: all.map((pieces) => enStart(pieces, col)),
    steps: all.map((_, k) => (k < NEURONS.length ? enSumStep(k) : EN_OUT + k - NEURONS.length)),
  }
}
// the = column, so the whole equation sits in the middle of the room beside the biases
const OL_EQ_COL = enColumn(olEquation(0).lines)
const OL_EQUATION = olEquation(OL_EQ_COL)
// laid out as the example, but with the output's line on one row, and a row under it for each neuron's term of the
// output written out
const OL_CAPTION = enCaptionY(OL_EQUATION.lines.length)
const OL_H = OL_CAPTION + EN_FOOT

function NetworkOutline() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, tick, live, controls } = useBeatSteps(ref, OL_CLOCK)

  return (
    <Figure caption="Written out, y is a sum of bent lines: each neuron's ReLU, times its weight in layer 2, plus layer 2's bias.">
      <svg ref={ref} viewBox={`0 0 ${EN_W} ${OL_H}`} className="w-full select-none">
        <NetworkDiagram {...OL_EQUATION} tick={tick} live={live} cycle={cycle} />
        <text x={EN_W / 2} y={OL_CAPTION} textAnchor="middle" className={CAPTION}>
          {OL_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- the common ones, each on the same scale, against no activation function ----

const gelu = (z: number) => 0.5 * z * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (z + 0.044715 * z ** 3)))
const GALLERY = [
  { name: "ReLU", formula: "max(0, z)", f: relu },
  { name: "Leaky ReLU", formula: "max(0.1z, z)", f: (z: number) => Math.max(0.1 * z, z) },
  { name: "GELU", formula: "z · Φ(z)", f: gelu },
  { name: "SiLU", formula: "z · σ(z)", f: (z: number) => z * sigmoid(z) },
  { name: "sigmoid", formula: "1 / (1 + e⁻ᶻ)", f: sigmoid },
  { name: "tanh", formula: "tanh(z)", f: Math.tanh },
]

// viewBox units: a grid of small plots, z across from −GA_Z to GA_Z and a up from GA_A, each axis running a little
// past its plot to hold its name
const GA_W = 640
const GA_COLS = 3
const GA_CELL_W = 196
const GA_CELL_H = 178
const GA_GAP_X = 26 // between cells, across and down
const GA_GAP_Y = 18
const GA_TITLE = 12 // the middle of a cell's name and formula
const GA_PLOT_TOP = 36 // the plot's top, below the name and the up axis's extension
const GA_X_PAST = 12 // how far the z axis runs past each plot's right edge, to hold its name
const GA_Y_PAST = 12 // and the a axis past its top, to hold its name beside that end
const GA_NAME_GAP = 4 // between an axis and its name
const GA_PLOT_W = GA_CELL_W - GA_X_PAST
const GA_Z = 3
const GA_A: [number, number] = [-1.5, 3]
const GA_SAMPLES = 120
const GA_H = 2 * GA_CELL_H + GA_GAP_Y

function Gallery() {
  return (
    <Figure caption="Each plot is a against z, from −3 to 3 across, on the same scale. The dashed line is no activation function: a = z.">
      <svg viewBox={`0 0 ${GA_W} ${GA_H}`} className="w-full select-none">
        {GALLERY.map(({ name, formula, f }, i) => {
          const left = (i % GA_COLS) * (GA_CELL_W + GA_GAP_X) + (GA_W - GA_COLS * GA_CELL_W - (GA_COLS - 1) * GA_GAP_X) / 2
          const top = Math.floor(i / GA_COLS) * (GA_CELL_H + GA_GAP_Y)
          const [plotTop, plotBottom] = [top + GA_PLOT_TOP, top + GA_CELL_H]
          const plotRight = left + GA_PLOT_W
          const gx = (z: number) => left + ((z + GA_Z) / (2 * GA_Z)) * GA_PLOT_W
          const gy = (a: number) => plotBottom - ((a - GA_A[0]) / (GA_A[1] - GA_A[0])) * (plotBottom - plotTop)
          const curve = Array.from({ length: GA_SAMPLES + 1 }, (_, s) => {
            const z = -GA_Z + (2 * GA_Z * s) / GA_SAMPLES
            return `${s ? "L" : "M"}${gx(z).toFixed(1)},${gy(f(z)).toFixed(1)}`
          }).join("")
          return (
            <g key={name}>
              <text x={left} y={top + GA_TITLE} dy="0.35em" className="fill-foreground font-mono text-[12px]">
                {name}
              </text>
              <text
                x={left + GA_CELL_W}
                y={top + GA_TITLE}
                dy="0.35em"
                textAnchor="end"
                className="fill-muted-foreground font-mono text-[11px]"
              >
                {formula}
              </text>
              <rect x={left} y={plotTop} width={GA_PLOT_W} height={plotBottom - plotTop} rx={6} fill="none" className="stroke-foreground/10" />
              <line x1={left} x2={plotRight + GA_X_PAST} y1={gy(0)} y2={gy(0)} className="stroke-foreground/25" />
              <line x1={gx(0)} x2={gx(0)} y1={plotTop - GA_Y_PAST} y2={plotBottom} className="stroke-foreground/25" />
              <text x={plotRight + GA_X_PAST} y={gy(0) + GA_NAME_GAP} dy="0.8em" textAnchor="end" className={TICK}>
                z
              </text>
              <text x={gx(0) - GA_NAME_GAP} y={plotTop - GA_Y_PAST} dy="0.8em" textAnchor="end" className={TICK}>
                a
              </text>
              <line
                x1={gx(Math.max(-GA_Z, GA_A[0]))}
                x2={gx(Math.min(GA_Z, GA_A[1]))}
                y1={gy(Math.max(-GA_Z, GA_A[0]))}
                y2={gy(Math.min(GA_Z, GA_A[1]))}
                stroke={SUM}
                strokeOpacity={0.7}
                strokeDasharray="4 4"
              />
              <path d={curve} fill="none" stroke={ACT} strokeWidth={2.5} strokeLinejoin="round" />
            </g>
          )
        })}
      </svg>
    </Figure>
  )
}
