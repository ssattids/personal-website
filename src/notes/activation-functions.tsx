import { useId, useRef, useState, type ReactNode, type RefObject } from "react"
import { motion, useReducedMotion } from "motion/react"
import { Hand } from "lucide-react"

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
  Toggle,
} from "@/notes/parts"

// a weighted sum is pink, like sigmoid's input in its note, and so is anything that can only ever be a straight line;
// what an activation function gives back is warm, like sigmoid's output, and so is anything it has bent. Weights and
// biases are yellow, as in the attention and normalization notes
const SUM = "oklch(0.72 0.17 350)"
const ACT = "var(--signal-1)"
const WEIGHT = "oklch(0.85 0.16 95)"
// where two layers are worked through, the second layer's weights are teal and what it gives is blue, apart from the
// first's
const WEIGHT_2 = "oklch(0.8 0.12 185)"
const OUTPUT = "oklch(0.7 0.14 255)"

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
        <Bullets
          items={[
            "A neural network passes numbers through layers of neurons. Each neuron multiplies its inputs by weights, adds them up with a bias, and passes the total through an activation function.",
            "The activation function is a small, fixed function. The most common one, ReLU, keeps positive numbers and turns negative ones into 0.",
            <>
              Without it, a network can only learn straight lines, however many layers it has. The activation function
              adds the bends. That's all <strong className="text-foreground">non-linear</strong> means: not a straight
              line.
            </>,
          ]}
        />
      </Section>

      <Section>
        <H2>What an activation function is</H2>
        <Bullets
          items={[
            <>
              Every neuron works in two steps:
              <SubBullets
                items={[
                  "First, the weighted sum: multiply each input by its weight, add them up, and add the bias.",
                  "Then the activation function: it takes that one number and gives back one number, the neuron's activation. That's what the neuron hands on to the next layer.",
                ]}
              />
            </>,
          ]}
        />
        <Formula tex={FORMULA} animate />
        <Components
          items={[
            <>
              <M>{"x_1, x_2"}</M> = the inputs: numbers from the data, or from the layer before
            </>,
            <>
              <M>{"w_1, w_2"}</M> = the weights, one for each input, learned in training
            </>,
            <>
              <M>{"b"}</M> = the bias, learned too
            </>,
            <>
              <M>{"z"}</M> = the weighted sum: on its own, only ever a straight line
            </>,
            <>
              <M>{"f"}</M> = the activation function, the same fixed function for every neuron in a layer: ReLU,
              sigmoid, tanh and so on
            </>,
            <>
              <M>{"a"}</M> = the activation, the number the neuron hands on to the next layer
            </>,
          ]}
        />
        <NeuronSteps />
        <Bullets
          items={[
            "A layer does this for all its neurons at once: their weights stack into a matrix, one row per neuron. Here the biases are left out, to keep the focus on ReLU.",
          ]}
        />
        <LayerMatrix />
        <Bullets
          items={[
            <>
              A layer runs every neuron's weighted sum through the same activation function, each one on its own: one
              number in, one number out.
              <SubBullets items={["It never mixes neurons together. Only the weights do that."]} />
            </>,
          ]}
        />
        <LayerWiring />
      </Section>

      <Section>
        <H2>Why a network needs one</H2>
        <H3>Real data isn't a straight line</H3>
        <Bullets
          items={[
            'A straight line can only say "more is always better", or "more is always worse".',
            "Most things don't work like that. A room feels best at around 22°C, and worse when it's colder or hotter.",
          ]}
        />
        <BestLine />
        <H3>Without an activation, we can only learn linear decision boundaries</H3>
        <Bullets
          items={[
            "Without an activation function, a layer only multiplies and adds. Two layers in a row still only multiply and add, so they can be merged into one layer.",
            <>
              Stack 100 layers, and the network can still do no more than one layer: draw a straight line.
              <div className="mt-3">
                <Accordion title="Learn more">
                  <SubBullets
                    items={[
                      <>
                        With many neurons, a layer's weights are a matrix <M>{"W"}</M>, and its biases a vector{" "}
                        <M>{"b"}</M>.
                      </>,
                      <>
                        Two layers with no activation function between them give{" "}
                        <M>{"W^{(2)}(W^{(1)} x + b^{(1)}) + b^{(2)}"}</M>.
                        <SubBullets
                          items={[
                            <>
                              That's <M>{"(W^{(2)} W^{(1)})\\,x + (W^{(2)} b^{(1)} + b^{(2)})"}</M>: one matrix of
                              weights and one vector of biases, so one layer.
                            </>,
                            "The same goes for any number of layers: they all merge into one.",
                          ]}
                        />
                      </>,
                    ]}
                  />
                </Accordion>
              </div>
            </>,
          ]}
        />
        <LinearCollapse />
      </Section>

      <Section>
        <H2>How it adds non-linearity</H2>
        <H3>One neuron makes one bend</H3>
        <Bullets
          items={[
            "A neuron's weighted sum is a straight line. ReLU turns the part below 0 into 0, so the line bends where the weighted sum crosses 0.",
            "The weight sets how steep the line is, and which way it faces. The bias slides the bend left or right.",
          ]}
        />
        <OneBend />
        <Bullets
          items={[
            <>
              Put ReLU after a layer like <M>{"2x + 1"}</M>, and it bends at <M>{"x = -0.5"}</M>. The next layer can
              stretch and shift that bent line, but it can't straighten it, so the two layers no longer merge into
              one.
            </>,
          ]}
        />
        <H3>Many neurons add up to a curve</H3>
        <Bullets
          items={[
            "The next layer multiplies each neuron's bent line by a weight, and adds them up.",
            "Each neuron puts its bend where its bias says. With enough neurons, the bends can follow any curve.",
            <>
              Without the activation function, the same neurons are straight lines, and straight lines only ever add up
              to a straight line.
              <div className="mt-3">
                <Accordion title="Learn more">
                  <SubBullets
                    items={[
                      <>
                        With enough neurons, a single layer of them can get as close as you like to any smooth curve.
                        <SubBullets
                          items={[
                            "This is the universal approximation theorem.",
                            "It doesn't say how many neurons that takes. For a wiggly curve, it can be a lot.",
                          ]}
                        />
                      </>,
                      <>
                        Deep networks can need far fewer, because each layer bends the bends of the layer before.
                        <SubBullets
                          items={[
                            "A layer of ReLU neurons can fold its input over, so the next layer's bends repeat on every fold.",
                            "So the number of bends can multiply with every layer, while more neurons in one layer only add to it.",
                          ]}
                        />
                      </>,
                    ]}
                  />
                </Accordion>
              </div>
            </>,
          ]}
        />
        <BuildCurve />
        <H3>With two inputs, the bends wrap around the data</H3>
        <Bullets
          items={[
            "With two inputs, a neuron's weighted sum is 0 along a straight line across the plane. That's where ReLU bends it.",
            "The network's boundary, where it switches from inside to outside, is made of straight pieces that turn at those lines. The more neurons, the more turns, until the boundary is close to a circle.",
            "Without an activation function, the boundary is one straight line, and no straight line can wrap around the points in the middle.",
          ]}
        />
        <WrapAround />
        <H3>A layer bends the space the data lives in</H3>
        <Bullets
          items={[
            "Another way to see it: each layer moves every point of its input.",
            "The weights turn, stretch and shift the points, but every straight line stays straight. ReLU then sets every negative sum to 0, which folds the lines where they meet 0.",
          ]}
        />
        <FoldSpace />
      </Section>

      <Section>
        <H2>Common activation functions</H2>
        <Bullets
          items={[
            "They all bend the line. They differ in where they bend it, and how smoothly.",
            <>
              <strong className="text-foreground">ReLU</strong>, <M>{"\\max(0, z)"}</M>: flat below 0 and straight
              above. Simple, fast, and the default for most networks.
            </>,
            <>
              <strong className="text-foreground">Leaky ReLU</strong>: a small slope below 0 instead of flat, often
              0.01, so a neuron never goes completely flat. The figure uses 0.1, so the slope is easy to see.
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
        <Gallery />
      </Section>

      <Section>
        <H2>FAQ</H2>
        <div className="mt-4 space-y-3">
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
          <Accordion title="Is the activation function learned?">
            <SubBullets
              items={[
                "No, it's fixed, and usually the same for every neuron in a layer.",
                "The weights and biases are learned, and they decide where each neuron's bend goes and how steep it is.",
              ]}
            />
          </Accordion>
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
          <Accordion title="Why do the flat parts matter?">
            <SubBullets
              items={[
                "A network learns by following slopes. Where an activation function is flat, its slope is 0, and nothing gets through to learn from.",
                <>
                  Sigmoid and tanh go flat far from 0, and ReLU is flat below 0. That's one reason networks normalize the
                  numbers before them: see <NoteLink to="/notes/layer-norm">network normalization</NoteLink>.
                </>,
              ]}
            />
          </Accordion>
          <Accordion title="Which one should I use?">
            <SubBullets
              items={[
                "ReLU is a safe default for the layers inside a network.",
                "Transformers mostly use GELU or SiLU, which tend to train a little better there.",
              ]}
            />
          </Accordion>
        </div>
      </Section>
    </>
  )
}

// the activation function's note is wider than f, so it hangs out either side rather than pushing the bracket away
const FORMULA = [
  `\\underbrace{${texColor(ACT, "a")}}_{${texNote("activation")}} \\;=\\;`,
  `\\underbrace{${texColor(ACT, "f")}}_{\\mathclap{${texNote("activation\nfunction")}}}`,
  `\\big(\\underbrace{${texColor(WEIGHT, "w_1")} x_1 + ${texColor(WEIGHT, "w_2")} x_2 + ${texColor(WEIGHT, "b")}}_{${texNote("weighted sum, z")}}\\big)`,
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
  const { cycle, shown, reduce, controls } = useStepLoop(ref, beats, BEAT, { stops })
  const tick = reduce ? stops.length - 1 : stops.findLastIndex((beat) => beat <= shown)
  return { cycle, tick, live: !reduce && shown <= beats, controls }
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
// there for numbers that set off later to fly into; an = beside the answer shows with it
function Calc({ x, y, pieces, start = false }: { x: number; y: number; pieces: Piece[]; start?: boolean }) {
  const { texts, widths, lefts } = lineLayout(pieces, x, start)
  const middle = (i: number): Spot => ({ x: lefts[i] + widths[i] / 2, y })
  const flying = pieces.flatMap((p, i) => (flies(p) ? [i] : []))
  const turns = turnsOf(pieces)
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

// ---- what it is: one neuron's weighted sum, then ReLU, worked through step by step ----

const NEURON_INPUTS = [2, 3]
const NEURON_WEIGHTS = [0.5, -1]
const NEURON_BIAS = 0.5
const NEURON_PRODUCTS = NEURON_INPUTS.map((x, i) => x * NEURON_WEIGHTS[i]) // 1 and −3
const NEURON_SUM = NEURON_PRODUCTS.reduce((sum, p) => sum + p, NEURON_BIAS) // −1.5
const NEURON_ACT = relu(NEURON_SUM) // 0

// it opens on the inputs, weights and bias; then a step multiplies each input by its weight, one adds them up with the
// bias, and one runs the weighted sum through ReLU
const NE_CLOCK = beatClock([OPENING, CALCULATING, CALCULATING, CALCULATING, CALCULATING])
const NE_CAPTIONS = [
  "a neuron with two inputs: each input has a weight, and the neuron has a bias",
  "multiply the first input by its weight",
  "then the second input by its weight",
  "add them up with the bias: that's the weighted sum",
  "ReLU turns the negative weighted sum into 0: that's the activation",
]

// viewBox units: the calculation along the top; under it the inputs on the left, wired to the Σ that adds them up, then
// the activation function's box, and the activation heading off to the next layer
const NE_W = 640
const NE_H = 286
const NE_CALC_Y = 22 // the calculation's middle
const NE_IN_X = 84 // the inputs' middles
const NE_IN_Y = [88, 188]
const NE_NODE_R = 17
const NE_SYMBOL_GAP = 8 // between a symbol, x₁ or w₁, and the circle or number it names
const NE_SUM_X = 284 // the Σ, level between the inputs
const NE_SUM_Y = 138
const NE_SUM_R = 21
const NE_WEIGHT_AT = 0.4 // how far along its wire, from the input, a weight sits
const NE_PRODUCT_AT = 0.82 // and the product it gives
const NE_OFF_WIRE = 14 // how far over its wire, or under it, a weight or a product sits
const NE_BIAS_FROM = 214 // the bias's wire runs up from here into the Σ, with the bias under it
const NE_BIAS_Y = 228
const NE_BOX_X = 414 // the activation function's box: its left edge
const NE_BOX_W = 84
const NE_BOX_H = 58
const NE_BOX_PAD = 10 // between the box's edges and the small plot of ReLU inside it
const NE_PLOT_Z = 2 // the small plot runs from z = −NE_PLOT_Z to NE_PLOT_Z
const NE_PLOT_FLOOR = 0.4 // and from a = −NE_PLOT_FLOOR up to NE_PLOT_Z
const NE_FN_Y = NE_SUM_Y + NE_BOX_H / 2 + 16 // the function's name, under its box
const NE_END_X = 606 // the activation's wire ends here, heading to the next layer
const NE_VALUE_Y = NE_SUM_Y - 12 // the weighted sum's and the activation's numbers sit over their wires
const NE_NAME_Y = NE_SUM_Y + 19 // and their names under them
const NE_DOT = 3.5 // where the weighted sum lands on the small plot
const NE_CAPTION = 274

const neInput = (i: number): Spot => ({ x: NE_IN_X, y: NE_IN_Y[i] })
// a point `t` of the way along input i's wire, from its circle's edge to the Σ's, lifted `lift` over it
const neAlong = (i: number, t: number, lift = 0): Spot => {
  const [a, b] = [neInput(i), { x: NE_SUM_X, y: NE_SUM_Y }]
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  const s = NE_NODE_R / d + t * (1 - (NE_NODE_R + NE_SUM_R) / d)
  return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s - lift }
}
// the first input's weight and product sit over its wire, the second's under, away from each other
const neLift = (i: number) => (i === 0 ? NE_OFF_WIRE : -NE_OFF_WIRE)
const NE_WEIGHT_SPOTS = [0, 1].map((i) => neAlong(i, NE_WEIGHT_AT, neLift(i)))
const NE_PRODUCT_SPOTS = [0, 1].map((i) => neAlong(i, NE_PRODUCT_AT, neLift(i)))
const NE_BIAS_SPOT: Spot = { x: NE_SUM_X, y: NE_BIAS_Y }
const NE_Z_SPOT: Spot = { x: (NE_SUM_X + NE_SUM_R + NE_BOX_X) / 2, y: NE_VALUE_Y }
const NE_A_SPOT: Spot = { x: (NE_BOX_X + NE_BOX_W + NE_END_X) / 2, y: NE_VALUE_Y }
const NE_FN_SPOT: Spot = { x: NE_BOX_X + NE_BOX_W / 2, y: NE_FN_Y }
// the small plot inside the box: z across, a up
const nePlotX = (z: number) => NE_BOX_X + NE_BOX_PAD + ((z + NE_PLOT_Z) / (2 * NE_PLOT_Z)) * (NE_BOX_W - 2 * NE_BOX_PAD)
const nePlotY = (a: number) =>
  NE_SUM_Y + NE_BOX_H / 2 - NE_BOX_PAD - ((a + NE_PLOT_FLOOR) / (NE_PLOT_Z + NE_PLOT_FLOOR)) * (NE_BOX_H - 2 * NE_BOX_PAD)

// what each step calculates: the numbers it takes, where they come from, and where the answer goes
const NE_CALCS: Piece[][] = [
  [],
  ...[0, 1].map((i): Piece[] => [
    { text: fmt(NEURON_INPUTS[i]), from: neInput(i) },
    " × ",
    ...bracketed(NEURON_WEIGHTS[i], { text: fmt(NEURON_WEIGHTS[i]), from: NE_WEIGHT_SPOTS[i], color: WEIGHT }),
    " = ",
    { text: fmt(NEURON_PRODUCTS[i]), to: NE_PRODUCT_SPOTS[i] },
  ]),
  [
    { text: fmt(NEURON_PRODUCTS[0]), from: NE_PRODUCT_SPOTS[0] },
    " + ",
    ...bracketed(NEURON_PRODUCTS[1], { text: fmt(NEURON_PRODUCTS[1]), from: NE_PRODUCT_SPOTS[1] }),
    " + ",
    { text: fmt(NEURON_BIAS), from: NE_BIAS_SPOT, color: WEIGHT },
    " = ",
    { text: fmt(NEURON_SUM), to: NE_Z_SPOT, color: SUM },
  ],
  [
    { text: "ReLU", from: NE_FN_SPOT, color: ACT },
    "(",
    { text: fmt(NEURON_SUM), from: NE_Z_SPOT, color: SUM },
    ")",
    " = ",
    { text: fmt(NEURON_ACT), to: NE_A_SPOT, color: ACT },
  ],
]

function NeuronSteps() {
  const ref = useRef<SVGSVGElement>(null)
  const { tick, live, controls } = useBeatSteps(ref, NE_CLOCK)
  const now = (t: number) => live && tick === t
  // a number lands on the step that calculates it
  const lands = (t: number) => ({ landing: now(t), terms: termsOf(NE_CALCS[t]) })
  const symbol = (at: Spot, text: string, width: number, lit: boolean) => (
    <text x={at.x - width / 2 - NE_SYMBOL_GAP} y={at.y} dy="0.35em" textAnchor="end" className={ink(lit)}>
      {text}
    </text>
  )
  const sumLit = now(3) || now(4)

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${NE_W} ${NE_H}`} className="w-full select-none">
        {/* the inputs, each wired to the Σ, with its weight on the wire and, once worked out, the product */}
        {[0, 1].map((i) => {
          const used = now(1 + i)
          const [from, to] = [neAlong(i, 0), neAlong(i, 1)]
          const weight = fmt(NEURON_WEIGHTS[i])
          return (
            <g key={i}>
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeWidth={1.5} className={wire(used || now(3))} />
              <circle
                cx={NE_IN_X}
                cy={NE_IN_Y[i]}
                r={NE_NODE_R}
                strokeWidth={1.5}
                className={cn(wire(now(0) || used), "fill-card")}
              />
              <Value at={neInput(i)} text={fmt(NEURON_INPUTS[i])} />
              {symbol(neInput(i), `x${"₁₂"[i]}`, 2 * NE_NODE_R, now(0) || used)}
              <Value at={NE_WEIGHT_SPOTS[i]} text={weight} color={WEIGHT} />
              {symbol(NE_WEIGHT_SPOTS[i], `w${"₁₂"[i]}`, weight.length * CALC_CHAR, now(0) || used)}
              {tick >= 1 + i && (
                <Landing {...lands(1 + i)}>
                  <text
                    x={NE_PRODUCT_SPOTS[i].x}
                    y={NE_PRODUCT_SPOTS[i].y}
                    dy="0.35em"
                    textAnchor="middle"
                    className={cn(ink(used || now(3)), "text-[12px]")}
                  >
                    {fmt(NEURON_PRODUCTS[i])}
                  </text>
                </Landing>
              )}
            </g>
          )
        })}

        {/* the bias, wired up into the Σ */}
        <line
          x1={NE_SUM_X}
          x2={NE_SUM_X}
          y1={NE_BIAS_FROM}
          y2={NE_SUM_Y + NE_SUM_R}
          strokeWidth={1.5}
          className={wire(now(0) || now(3))}
        />
        <Value at={NE_BIAS_SPOT} text={fmt(NEURON_BIAS)} color={WEIGHT} />
        {symbol(NE_BIAS_SPOT, "b", fmt(NEURON_BIAS).length * CALC_CHAR, now(0) || now(3))}

        {/* the Σ, then the weighted sum's wire to the activation function, and the activation's on to the next layer */}
        <circle cx={NE_SUM_X} cy={NE_SUM_Y} r={NE_SUM_R} strokeWidth={1.5} className={cn(wire(now(3)), "fill-card")} />
        <text x={NE_SUM_X} y={NE_SUM_Y} dy="0.35em" textAnchor="middle" className="fill-foreground font-mono text-[15px]">
          Σ
        </text>
        <line x1={NE_SUM_X + NE_SUM_R} x2={NE_BOX_X} y1={NE_SUM_Y} y2={NE_SUM_Y} strokeWidth={1.5} className={wire(sumLit)} />
        <text x={NE_Z_SPOT.x} y={NE_NAME_Y} textAnchor="middle" fill={SUM} className="font-mono text-[10px]">
          weighted sum z
        </text>
        {tick >= 3 && (
          <Landing {...lands(3)}>
            <Value at={NE_Z_SPOT} text={fmt(NEURON_SUM)} color={SUM} />
          </Landing>
        )}
        <path
          d={`M${NE_BOX_X + NE_BOX_W},${NE_SUM_Y} H${NE_END_X} ${arrowhead(NE_END_X, NE_SUM_Y)}`}
          fill="none"
          strokeWidth={1.5}
          className={wire(now(4))}
        />
        <text x={NE_A_SPOT.x} y={NE_NAME_Y} textAnchor="middle" fill={ACT} className="font-mono text-[10px]">
          activation a
        </text>
        {tick >= 4 && (
          <Landing {...lands(4)}>
            <Value at={NE_A_SPOT} text={fmt(NEURON_ACT)} color={ACT} />
          </Landing>
        )}

        {/* the activation function: a small plot of ReLU, its name under it, and where the weighted sum lands on it */}
        <rect
          x={NE_BOX_X}
          y={NE_SUM_Y - NE_BOX_H / 2}
          width={NE_BOX_W}
          height={NE_BOX_H}
          rx={6}
          strokeWidth={1.5}
          className={cn(wire(now(4)), now(4) ? "fill-muted" : "fill-card")}
        />
        <line
          x1={nePlotX(-NE_PLOT_Z)}
          x2={nePlotX(NE_PLOT_Z)}
          y1={nePlotY(0)}
          y2={nePlotY(0)}
          className="stroke-foreground/20"
        />
        <line x1={nePlotX(0)} x2={nePlotX(0)} y1={nePlotY(-NE_PLOT_FLOOR)} y2={nePlotY(NE_PLOT_Z)} className="stroke-foreground/20" />
        <path
          d={`M${nePlotX(-NE_PLOT_Z)},${nePlotY(0)} L${nePlotX(0)},${nePlotY(0)} L${nePlotX(NE_PLOT_Z)},${nePlotY(NE_PLOT_Z)}`}
          fill="none"
          stroke={ACT}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {tick >= 4 && (
          <Landing {...lands(4)}>
            <circle cx={nePlotX(NEURON_SUM)} cy={nePlotY(NEURON_ACT)} r={NE_DOT} fill={ACT} className="stroke-card" strokeWidth={1.5} />
          </Landing>
        )}
        <text x={NE_FN_SPOT.x} y={NE_FN_SPOT.y} dy="0.35em" textAnchor="middle" fill={ACT} className="font-mono text-[11px]">
          ReLU
        </text>

        {/* over the diagram, so what's picked up out of it covers where it was */}
        {live && tick > 0 && <Calc key={tick} x={NE_W / 2} y={NE_CALC_Y} pieces={NE_CALCS[tick]} />}

        <text x={NE_W / 2} y={NE_CAPTION} textAnchor="middle" className={CAPTION}>
          {NE_CAPTIONS[tick]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- what it is: a layer of two neurons as one matrix multiplication, then ReLU on each weighted sum ----

// one row of weights per neuron, both given the neuron above's inputs, and no biases, to keep the focus on ReLU: one
// weighted sum comes out negative and one positive
const LAYER_WEIGHTS = [
  [1, -1],
  [0.5, 0.5],
]
const LAYER_Z = LAYER_WEIGHTS.map((ws) => ws.reduce((sum, w, i) => sum + w * NEURON_INPUTS[i], 0)) // −1, 2.5
const LAYER_A = LAYER_Z.map(relu) // 0, 2.5
const [MM_NEURONS, MM_INPUTS] = [LAYER_WEIGHTS.length, NEURON_INPUTS.length]

// it opens on the weights and inputs. Then a step works out each neuron's weighted sum, its row of weights times the
// inputs, and once both are out, a step runs each one through ReLU
const NEURON_WORKING = 7 // beats: a neuron's four numbers take longer to fly up than two
const MM_CLOCK = beatClock([OPENING, ...LAYER_Z.map(() => NEURON_WORKING), ...LAYER_Z.map(() => CALCULATING)])
const sumStep = (j: number) => 1 + j // the step working out neuron j's weighted sum
const reluStep = (j: number) => 1 + MM_NEURONS + j // and the step running it through ReLU
const MM_CAPTIONS = [
  "a layer of 2 neurons: each row of W holds one neuron's weights",
  "neuron 1: its weights times the inputs, added up",
  "neuron 2 the same: so far only multiplying and adding, still straight lines",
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
// inputs, its weighted sum, ReLU and its activation. Brackets under the rows mark the linear part and the non-linear part
const MM_W = 640
const MM_H = 220
const MM_CALC_Y = 24
const MM_CELL_W = 38 // narrow enough for the linear part to fit in half the width
const MM_CELL_H = 22
const MM_PITCH = 42 // from one column of cells to the next
const MM_ROW = 32 // from one neuron's row to the next
const MM_NAME_Y = 66 // the parts' names, over them
const MM_TOP = 80 // the first neuron's row
const MM_NEURON_X = 92 // the rows' names end here
const MM_W_X = 100 // the weights' first column
const MM_X_X = 198 // the inputs' first cell: room for the × before it, and their name clear of the weighted sums'
const MM_Z_X = 306 // the weighted sums, ending short of the middle
const MM_A_X = 574 // the activations
const MM_RING = 3 // how far the outline round what a step uses sits outside its cells
const MM_GROUP_Y = 152 // the brackets round the linear part and the non-linear part
const MM_GROUP_NAME = 22 // and their names, this far under them
const MM_CAPTION = 208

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
// the names over the parts, each with its letter in its colour
const MM_NAMES = [
  { x: (MM_W_X + MM_W_RIGHT) / 2, name: "weights", letter: "W", color: WEIGHT },
  { x: (MM_X_X + MM_X_RIGHT) / 2, name: "inputs", letter: "x", color: undefined },
  { x: mmSum(0).x, name: "weighted sums", letter: "z", color: SUM },
  { x: mmAct(0).x, name: "activations", letter: "a", color: ACT },
]
// the signs between the parts, each midway across the gap it sits in
const MM_SIGNS = [
  { sign: "×", x: (MM_W_RIGHT + MM_X_X) / 2 },
  { sign: "=", x: (MM_X_RIGHT + MM_Z_X) / 2 },
]
// the linear part and the non-linear part split the width evenly, their brackets meeting in the middle
const MM_SPLIT = (MM_W_X + MM_A_X + MM_CELL_W) / 2
const MM_GROUP_GAP = 12 // each part's bracket stops this far short of the middle, leaving room between them
const MM_GROUPS = [
  { name: "W × x: linear", from: MM_W_X, to: MM_SPLIT - MM_GROUP_GAP, color: SUM },
  { name: "ReLU: non-linear", from: MM_SPLIT + MM_GROUP_GAP, to: MM_A_X + MM_CELL_W, color: ACT },
]
// the weighted sums and the activations are shaded against the same number, so what ReLU changes shows
const MM_SUM_SCALE = Math.max(...LAYER_Z.map(Math.abs))

// what each step calculates: a neuron's weights times the inputs, 1 × 2 + (−1) × 3 = −1, or a weighted sum through
// ReLU, ReLU(−1) = 0. Both weights fly up first, then the inputs they multiply
const MM_CALCS: Piece[][] = [
  [],
  ...LAYER_WEIGHTS.map((weights, j): Piece[] => [
    ...weights.flatMap((w, i): Piece[] => [
      ...(i > 0 ? [" + "] : []),
      ...bracketed(w, { text: fmt(w), from: mmWeight(j, i), color: WEIGHT, rank: i }),
      " × ",
      { text: fmt(NEURON_INPUTS[i]), from: mmInput(i), rank: MM_INPUTS + i },
    ]),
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

// a cell, as the attention note draws them: shaded by the size of its number against `scale`, with the number on it.
// Under the shading it's solid, and a little bigger, so it covers the dashed outline of the cell it fills in
function MatrixCell({ at, value, color = "var(--foreground)", scale }: { at: Spot; value: number; color?: string; scale: number }) {
  const shade = Math.min(Math.abs(value) / scale, 1)
  const box = { x: at.x - MM_CELL_W / 2, y: at.y - MM_CELL_H / 2, width: MM_CELL_W, height: MM_CELL_H, rx: 4 }
  return (
    <g>
      <rect x={box.x - 1} y={box.y - 1} width={box.width + 2} height={box.height + 2} rx={box.rx + 1} className="fill-card" />
      <rect {...box} fill={color} fillOpacity={0.08 + shade * 0.7} />
      <text
        x={at.x}
        y={at.y}
        dy="0.35em"
        textAnchor="middle"
        className={cn("font-mono text-[11px]", shade > 0.6 ? "fill-background" : "fill-foreground")}
      >
        {fmt(value)}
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
  const ring = (x: number, top: number, width: number, shown: boolean, color?: string) => (
    <rect
      width={width + 2 * MM_RING}
      height={MM_CELL_H + 2 * MM_RING}
      rx={6}
      fill="none"
      strokeWidth={1.5}
      stroke={color}
      className={cn("pointer-events-none", !color && "stroke-foreground")}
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
        {MM_NAMES.map(({ x, name, letter, color }) => (
          <text key={letter} x={x} y={MM_NAME_Y} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
            {name}{" "}
            <tspan style={color ? { fill: color } : undefined} className={cn(!color && "fill-foreground")}>
              {letter}
            </tspan>
          </text>
        ))}
        {MM_SIGNS.map(({ sign, x }) => (
          <text key={sign} x={x} y={MM_MIDDLE} dy="0.35em" textAnchor="middle" className="fill-muted-foreground font-mono text-[16px]">
            {sign}
          </text>
        ))}

        {/* each neuron's row, flowing right: its weights, then its weighted sum, ReLU and its activation as they're
            worked out */}
        {LAYER_WEIGHTS.map((weights, j) => (
          <g key={j}>
            <text
              x={MM_NEURON_X}
              y={mmWeight(j, 0).y}
              dy="0.35em"
              textAnchor="end"
              className={cn(ink(working === j || relued === j), "text-[12px]")}
            >
              neuron {j + 1}
            </text>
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
        {NEURON_INPUTS.map((x, i) => (
          <MatrixCell key={i} at={mmInput(i)} value={x} scale={Math.max(...NEURON_INPUTS)} />
        ))}
        {/* ReLU's name, between its lines */}
        <text x={MM_RELU_SPOT.x} y={MM_RELU_SPOT.y} dy="0.35em" textAnchor="middle" fill={ACT} className="font-mono text-[11px]">
          ReLU
        </text>

        {/* under the rows, the linear part and the non-linear part */}
        {MM_GROUPS.map(({ name, from, to, color }) => (
          <g key={name}>
            <path d={`M${from},${MM_GROUP_Y} v5 H${to} v-5`} fill="none" stroke={color} strokeOpacity={0.5} />
            <text x={(from + to) / 2} y={MM_GROUP_Y + MM_GROUP_NAME} textAnchor="middle" fill={color} className="font-mono text-[11px]">
              {name}
            </text>
          </g>
        ))}

        {/* a neuron's weights, the inputs and the weighted sum they make; or a weighted sum and the activation ReLU makes
            of it */}
        {ring(MM_W_X, mmTop(weightsRow), MM_W_RIGHT - MM_W_X, working >= 0, WEIGHT)}
        {ring(MM_X_X, MM_X_TOP, MM_X_RIGHT - MM_X_X, working >= 0)}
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
const LW_NEURON_X = 92 // the rows' names end here
const LW_W_X = 100 // the weights' first column; the second follows MM_PITCH on
const LW_X_X = 236 // the inputs, far enough from the weights for their lines to cross, and from the outputs for their names
const LW_Z_X = 306 // the outputs, ending short of the middle
const LW_A_X = 574 // the activations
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
  { x: LW_X_X + MM_CELL_W / 2, name: "inputs", letter: "x", color: undefined },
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
function EmptyBox({ x, top, color = "var(--foreground)" }: { x: number; top: number; color?: string }) {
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
    <Figure caption="The weights cross every input into every neuron. ReLU sends each output straight to its own activation.">
      <svg viewBox={`0 0 ${LW_W} ${LW_H}`} className="w-full select-none">
        {/* each part's name over it, its letter in its colour */}
        {LW_NAMES.map(({ x, name, letter, color }) => (
          <text key={letter} x={x} y={LW_NAME_Y} textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">
            {name}{" "}
            <tspan style={color ? { fill: color } : undefined} className={cn(!color && "fill-foreground")}>
              {letter}
            </tspan>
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
            <text x={LW_NEURON_X} y={lwMiddle(r)} dy="0.35em" textAnchor="end" className={cn(ink(false), "text-[12px]")}>
              neuron {r + 1}
            </text>
            {Array.from({ length: MM_INPUTS }, (_, i) => (
              <EmptyBox key={i} x={lwCol(i)} top={lwTop(r)} color={WEIGHT} />
            ))}
            <EmptyBox x={LW_X_X} top={lwTop(r)} />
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

// ---- why: two inputs through two layers of weights, W⁽¹⁾ then W⁽²⁾, with no activation function between them, worked
// out a line at a time: it comes out as a weight times x₁ plus a weight times x₂, the same as one layer ----

// a layer's weights are a matrix, a row for each neuron and a column for each input: W^{(1)}_{j,i} is layer 1's weight
// from input i into neuron j. Everything is numbered from 1, as the inputs are
const lcWeight = (layer: number, j: number, i: number) => `W^{(${layer})}_{${j},${i}}`
const lcInput = (i: number) => `x_{${i}}`
const lcHidden = (j: number) => `h_{${j}}`
const LC_INPUTS = [1, 2]
const LC_NEURONS = [1, 2] // layer 1's; layer 2 has one, which gives y
// the one layer the two come to: a weight for each input, each made of both layers' weights, in their colours
type Part = [text: string, color?: string]
const LC_MERGED = LC_INPUTS.map((i) =>
  LC_NEURONS.flatMap((j): Part[] => [
    ...(j > 1 ? [[" + "] as Part] : []),
    [lcWeight(2, 1, j), WEIGHT_2],
    [lcWeight(1, j, i), WEIGHT],
  ]),
)

// it opens on the two layers. A step writes each line of the equation: each of layer 1's neurons, then layer 2, then
// each h swapped for what it is, then that multiplied out. Last the two layers merge into one
const SUBSTITUTING = 7 // beats
const EXPANDING = 8 // beats
const MERGING = 7 // beats
const LC_CLOCK = beatClock([
  OPENING,
  ...LC_NEURONS.map(() => NEURON_WORKING),
  NEURON_WORKING,
  SUBSTITUTING,
  EXPANDING,
  MERGING,
])
const LC_LAYER2 = LC_NEURONS.length + 1 // the step working out layer 2
const LC_MERGE = LC_LAYER2 + 3 // and merging the layers
const LC_CAPTIONS = [
  "two layers, with no activation function between them",
  "layer 1, neuron 1: its weights times the inputs, added up",
  "layer 1, neuron 2: the same, with its own weights",
  "layer 2: its weights times h₁ and h₂, added up",
  "swap in what h₁ and h₂ are",
  "multiply out the brackets, and gather the x₁ terms and the x₂ terms",
  "so the two layers are one layer: a weight times x₁ plus a weight times x₂",
]
// over the figure, what it comes to, written as the note's formula is. C's note is wider than C, so it hangs out either
// side rather than pushing x away
const LC_FORMULA = `\\text{2 layers without activation} \\;=\\; \\underbrace{C}_{\\mathclap{${texNote("a constant")}}} x`
const LC_SLIDE_AT = 0.5 // seconds into the merging step that the layers start to slide together and fade
const LC_MERGED_AT = 1.1 // and that the one layer they become shows
const LC_SLIDE = 24 // how far each layer slides in towards the middle as it goes

// viewBox units, with the layer figure's cells and text: each part named over it, left to right: the inputs x, layer 1's
// weights W⁽¹⁾, a row for each neuron, what they give h, layer 2's weights W⁽²⁾, one row, and the output y, each joined
// to the next by lines. Under them the equation, a line for each step, its = signs one under the other
const LC_W = 640
const LC_H = 252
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
const LC_MERGED_W = 112 // a weight of the one layer the two merge into, wide enough for its sum
const LC_MERGED_PITCH = LC_MERGED_W + MM_PITCH - MM_CELL_W
const LC_MERGED_ROW = LC_MERGED_PITCH + LC_MERGED_W
const LC_MERGED_X = (LC_W - LC_MERGED_ROW) / 2
const LC_LINE_GAP = 6 // between a line and the cells at its ends
const LC_EQ_TOP = 112 // the equation's first line; the rest follow LC_EQ_STEP under it
const LC_EQ_STEP = 24
const LC_EQ_DIM = 0.45 // the lines already written fade to this while the next is written
const LC_CAPTION = 240

const lcRow = (j: number) => LC_TOP + (j - 1) * MM_ROW + MM_CELL_H / 2 // the middle of row j
const LC_MIDDLE = (lcRow(1) + lcRow(LC_NEURONS.length)) / 2
const lcColumn = (left: number, i: number) => left + (i - 1) * MM_PITCH + MM_CELL_W / 2 // the middle of a row's cell i
const lcX = (i: number): Spot => ({ x: LC_X_X + MM_CELL_W / 2, y: lcRow(i) })
const lcW1 = (j: number, i: number): Spot => ({ x: lcColumn(LC_W1_X, i), y: lcRow(j) })
const lcH = (j: number): Spot => ({ x: LC_H_X + MM_CELL_W / 2, y: lcRow(j) })
const lcW2 = (j: number): Spot => ({ x: lcColumn(LC_W2_X, j), y: LC_MIDDLE })
const LC_Y: Spot = { x: LC_Y_X + MM_CELL_W / 2, y: LC_MIDDLE }
const lcMerged = (i: number): Spot => ({ x: LC_MERGED_X + (i - 1) * LC_MERGED_PITCH + LC_MERGED_W / 2, y: LC_MIDDLE })
// the names over the parts, each with its letter in its colour; the layers' names go as they merge, and the one layer
// they become gets its own
const LC_NAMES = [
  { x: lcX(1).x, name: "inputs", letter: "x", color: undefined, merges: false },
  { x: LC_W1_X + LC_ROW_W / 2, name: "weights", letter: "W^{(1)}", color: WEIGHT, merges: true },
  { x: lcH(1).x, name: "hidden", letter: "h", color: SUM, merges: true },
  { x: LC_W2_X + LC_ROW_W / 2, name: "weights", letter: "W^{(2)}", color: WEIGHT_2, merges: true },
  { x: LC_Y.x, name: "output", letter: "y", color: OUTPUT, merges: false },
]

const lcLineY = (k: number) => LC_EQ_TOP + k * LC_EQ_STEP
// the equation, a line a step, each starting where its = sits at `col`:
//   h₁ = W⁽¹⁾₁,₁x₁ + W⁽¹⁾₁,₂x₂, and h₂ the same: the weights fly down first, then the inputs, and h goes up to its cell
//   y = W⁽²⁾₁,₁h₁ + W⁽²⁾₁,₂h₂, the same way
//     = W⁽²⁾₁,₁(W⁽¹⁾₁,₁x₁ + W⁽¹⁾₁,₂x₂) + …: each h swapped for what it is, flown down from its own line all at once
//     = (W⁽²⁾₁,₁W⁽¹⁾₁,₁ + W⁽²⁾₁,₂W⁽¹⁾₂,₁) x₁ + …: multiplied out, each weight flown down from the line above, a
//       product at a time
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
      { text: lcHidden(j), to: lcH(j), color: SUM },
      " = ",
      ...LC_INPUTS.flatMap((i): Piece[] => [
        ...(i > 1 ? [" + "] : []),
        { text: lcWeight(1, j, i), from: lcW1(j, i), color: WEIGHT, rank: i },
        { text: lcInput(i), from: lcX(i), rank: LC_INPUTS.length + i },
      ]),
    ])
  add([
    { text: "y", to: LC_Y, color: OUTPUT },
    " = ",
    ...LC_NEURONS.flatMap((j): Piece[] => [
      ...(j > 1 ? [" + "] : []),
      { text: lcWeight(2, 1, j), from: lcW2(j), color: WEIGHT_2, rank: j },
      { text: lcHidden(j), from: lcH(j), color: SUM, rank: LC_NEURONS.length + j },
    ]),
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
  ])
  const swapped = lines.length - 1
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
      { text: lcInput(i), from: at(swapped, lcInput(i)), rank: 3 * i + 3 },
    ]),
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
// on the last line, each bracket of weights in front of an input: one of the weights of the one layer
const LC_FACTORS = (() => {
  const k = LC_EQUATION.lines.length - 1
  const pieces = LC_EQUATION.lines[k]
  const { lefts } = lineLayout(pieces, LC_EQUATION.starts[k], true)
  const closes = pieces.flatMap((p, i) => (p === ") " ? [i] : []))
  return pieces
    .flatMap((p, i) => (p === "(" ? [i] : []))
    .map((open, n) => ({ x: lefts[open], width: lefts[closes[n]] + CALC_CHAR - lefts[open], y: lcLineY(k) }))
})()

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
function Parts({ x, y, parts, size }: { x: number; y: number; parts: Part[]; size: number }) {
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
        />
      ))}
    </g>
  )
}

// a part's name, centred over it, with its letter in its colour
function PartName({ x, name, letter, color }: { x: number; name: string; letter: string; color?: string }) {
  const words = `${name} `
  const wordsWidth = setText(words, LC_TEXT).width
  const left = x - (wordsWidth + setText(letter, LC_TEXT).width) / 2
  return (
    <g>
      <MathText x={left} y={LC_NAME_Y} text={words} size={LC_TEXT} className="fill-muted-foreground" />
      <MathText x={left + wordsWidth} y={LC_NAME_Y} text={letter} size={LC_TEXT} color={color} />
    </g>
  )
}

function LinearCollapse() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, tick, live, controls } = useBeatSteps(ref, LC_CLOCK)
  const now = (t: number) => live && tick === t
  const merged = tick === LC_MERGE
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
          <SymbolCell key={i} at={lcX(i)} text={lcInput(i)} />
        ))}
        <EmptyCell at={LC_Y} />
        {tick >= LC_LAYER2 && (
          <Landing {...lands(LC_LAYER2)}>
            <SymbolCell at={LC_Y} text="y" color={OUTPUT} />
          </Landing>
        )}

        {/* layer 1: every input into each neuron's row of weights, and each row on to what it gives */}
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
            </g>
          ))}
        </motion.g>
        {/* what layer 1 gives, filled in as it's worked out */}
        <motion.g key={`h-${cycle}`} {...going(0)}>
          {LC_NEURONS.map((j) => (
            <g key={j}>
              <EmptyCell at={lcH(j)} />
              {tick >= j && (
                <Landing {...lands(j)}>
                  <SymbolCell at={lcH(j)} text={lcHidden(j)} color={SUM} />
                </Landing>
              )}
            </g>
          ))}
        </motion.g>
        {/* layer 2: everything layer 1 gives into its one row of weights, and that on to the output */}
        <motion.g key={`w2-${cycle}`} {...going(-LC_SLIDE)}>
          {LC_NEURONS.map((j) => (
            <g key={j}>{link(rightOf(lcH(j)), into(LC_W2_X, LC_MIDDLE), now(LC_LAYER2))}</g>
          ))}
          {link(outOf(LC_W2_X, LC_ROW_W, LC_MIDDLE), leftOf(LC_Y), now(LC_LAYER2), true)}
          {LC_NEURONS.map((j) => (
            <SymbolCell key={j} at={lcW2(j)} text={lcWeight(2, 1, j)} color={WEIGHT_2} />
          ))}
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
        </motion.g>

        {/* the equation, a line at a time: the line being written comes in as its numbers fly down; the lines before it
            stay, faded while it's written */}
        {LC_EQUATION.lines.map((pieces, k) => {
          if (tick < k + 1) return null
          const writing = now(k + 1)
          const line = { x: LC_EQUATION.starts[k], y: lcLineY(k), pieces, start: true }
          return (
            <g
              key={k}
              style={{ opacity: live && !writing && tick < LC_MERGE ? LC_EQ_DIM : 1 }}
              className="transition-opacity duration-300"
            >
              {writing ? <Calc key={`calc-${cycle}`} {...line} /> : <CalcLine {...line} />}
            </g>
          )
        })}

        {/* what each step uses: a row of layer 1's weights, the inputs and what they give; layer 2's weights, what they
            take and the output; or the one layer's weights, and what each is on the last line */}
        {ring(LC_W1_X, cellTop(lcRow(row)), LC_ROW_W, MM_CELL_H, neuron > 0, WEIGHT)}
        {ring(LC_X_X, LC_TOP, MM_CELL_W, column, neuron > 0)}
        {ring(LC_H_X, cellTop(lcRow(row)), MM_CELL_W, MM_CELL_H, neuron > 0, SUM)}
        {ring(LC_H_X, LC_TOP, MM_CELL_W, column, now(LC_LAYER2), SUM)}
        {ring(LC_W2_X, cellTop(LC_MIDDLE), LC_ROW_W, MM_CELL_H, now(LC_LAYER2), WEIGHT_2)}
        {ring(LC_Y_X, cellTop(LC_MIDDLE), MM_CELL_W, MM_CELL_H, now(LC_LAYER2), OUTPUT)}
        {ring(LC_MERGED_X, cellTop(LC_MIDDLE), LC_MERGED_ROW, MM_CELL_H, now(LC_MERGE), undefined, LC_MERGED_AT)}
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

// viewBox units: comfort up the side, temperature along the bottom; the plots that share them line up
const CF_W = 640
const CF_LEFT = 60
const CF_RIGHT = 600
const CF_TOP = 28
const CF_BOTTOM = 196
const CF_T: [number, number] = [9, 35] // the temperature axis, a degree past the data either side
const CF_C: [number, number] = [-1, 11] // and the comfort axis, a little past 0 to 10, so lines have room
const CF_T_TICKS = [10, 14, 18, 22, 26, 30, 34]
const CF_C_TICKS = [0, 5, 10]
const CF_TICK_GAP = 8 // between the plot's edge and its numbers
const CF_TITLE_Y = 232 // the temperature axis's name
const CF_DOT = 4
const CF_WORD_GAP = 14 // between a point and the word over it
const CF_SAMPLES = 96 // lines are drawn through this many steps

const cfx = (t: number) => CF_LEFT + ((t - CF_T[0]) / (CF_T[1] - CF_T[0])) * (CF_RIGHT - CF_LEFT)
const cfy = (c: number) => CF_BOTTOM - ((c - CF_C[0]) / (CF_C[1] - CF_C[0])) * (CF_BOTTOM - CF_TOP)
// a line through the plot, run past its edges for the clip path to trim; never cut short there, so a straight line
// stays straight all the way through a change from one to another
const cfPath = (f: (t: number) => number) =>
  Array.from({ length: CF_SAMPLES + 1 }, (_, i) => {
    const t = CF_T[0] + ((CF_T[1] - CF_T[0]) * i) / CF_SAMPLES
    return `${i ? "L" : "M"}${cfx(t).toFixed(1)},${cfy(f(t)).toFixed(1)}`
  }).join("")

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
            x2={CF_RIGHT}
            y1={cfy(c)}
            y2={cfy(c)}
            className={c === 0 ? "stroke-foreground/25" : "stroke-foreground/5"}
          />
          <text x={CF_LEFT - CF_TICK_GAP} y={cfy(c)} dy="0.35em" textAnchor="end" className={TICK}>
            {c}
          </text>
        </g>
      ))}
      <text x={CF_LEFT - CF_TICK_GAP} y={CF_TOP - 14} className={TICK}>
        comfort
      </text>
      {CF_T_TICKS.map((t) => (
        <text key={t} x={cfx(t)} y={CF_BOTTOM + CF_TICK_GAP} dy="0.8em" textAnchor="middle" className={TICK}>
          {t}
        </text>
      ))}
      <text x={(CF_LEFT + CF_RIGHT) / 2} y={CF_TITLE_Y} textAnchor="middle" className={TICK}>
        temperature x, °C
      </text>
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

const BL_H = 244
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

// ---- how: one neuron's weighted sum, bent by ReLU where it crosses 0 ----

// viewBox units: x across, the weighted sum and the activation up
const BD_START: Layer = { w: 2, b: 1 } // it opens on 2x + 1, which bends at x = −0.5
const BD_W = 640
const BD_H = 262
const BD_LEFT = 44
const BD_RIGHT = 604
const BD_TOP = 12
const BD_BOTTOM = 230
const BD_X: [number, number] = [-3, 3]
const BD_Y: [number, number] = [-3, 5]
const BD_X_TICKS = [-3, -2, -1, 0, 1, 2, 3]
const BD_Y_TICKS = [-2, 0, 2, 4]
const BD_TICK_GAP = 8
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
              x2={BD_RIGHT}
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
          <text key={x} x={bdx(x)} y={BD_BOTTOM + BD_TICK_GAP} dy="0.8em" textAnchor="middle" className={TICK}>
            {fmt(x)}
          </text>
        ))}
        <line x1={bdx(0)} x2={bdx(0)} y1={BD_TOP} y2={BD_BOTTOM} className="stroke-foreground/10" />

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
    "the network starts at 0, and adds one neuron at a time",
    "neuron 1 bends at 13°C: from there, 1.5 more for every degree",
    "neuron 2 bends at 19°C, 1.5 less a degree: the sum levels off at 9",
    "neuron 3 bends at 25°C, another 1.5 less: the sum starts to fall",
    "neuron 4 bends at 31°C, 1.5 back: the sum levels off at 0, like the data",
  ],
  none: [
    "the network starts at 0, and adds one neuron at a time",
    "with no activation function, neuron 1 is a straight line",
    "neuron 2 takes 1.5 a degree away everywhere: the sum is flat at 9",
    "neuron 3 takes another 1.5 away: still a straight line, now falling",
    "4 straight lines add up to a straight line: here, flat at 0",
  ],
}
type Mode = 0 | 1 // with ReLU, or with no activation function
const MODES = [
  { value: 0 as Mode, label: "ReLU", color: ACT },
  { value: 1 as Mode, label: "no activation function", color: SUM },
]
// neuron k's line, times its weight, bent by ReLU or not
const pieceOf = (k: number, mode: Mode) => (x: number) =>
  NEURONS[k].weight * (mode === 0 ? relu(x - NEURONS[k].bend) : x - NEURONS[k].bend)
const pieceName = (k: number, mode: Mode) =>
  `${fmt(NEURONS[k].weight)} × ${mode === 0 ? "ReLU" : ""}(x − ${NEURONS[k].bend})`

// viewBox units: the comfort plot, as in "Real data isn't a straight line", with each neuron's line in a small plot
// under it, the four joined by + signs
const BC_H = 388
const BC_HEAD_Y = 262 // the small plots' heading
const BC_PIECE_TOP = 274 // the small plots' top edge
const BC_PIECE_H = 54
const BC_PIECE_W = 112
const BC_PIECE_X = [60, 202, 344, 486] // each small plot's left edge; the + signs sit in the gaps between
const BC_PIECE_C: [number, number] = [-12, 12] // what the small plots show of each neuron's line
const BC_FORMULA_Y = BC_PIECE_TOP + BC_PIECE_H + 16
const BC_BEND_Y = CF_TOP - 8 // a bend's temperature, just over the comfort plot, clear of the words in it
const BC_DOT = 3
const BC_CAPTION = 376

function BuildCurve() {
  const ref = useRef<SVGSVGElement>(null)
  const clip = useClipId()
  const [mode, setMode] = useState<Mode>(0)
  const { shown, reduce, controls } = useStepLoop(ref, NEURONS.length, BC_STEP)
  // how many neurons are added so far; with reduced motion all of them, nothing lit
  const added = reduce ? NEURONS.length : Math.min(shown, NEURONS.length)
  const live = !reduce && shown <= NEURONS.length
  const color = mode === 0 ? ACT : SUM
  const total = (x: number) => NEURONS.slice(0, added).reduce((s, _, k) => s + pieceOf(k, mode)(x), 0)

  return (
    <Figure caption={<Hint>pick no activation function: the same four neurons only add up to straight lines</Hint>}>
      <Toggle className="self-start" value={mode} onChange={setMode} options={MODES} />
      <svg ref={ref} viewBox={`0 0 ${CF_W} ${BC_H}`} className="mt-3 w-full select-none">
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
          <motion.path
            initial={false}
            animate={{ d: cfPath(total) }}
            transition={MOVE}
            fill="none"
            strokeWidth={3}
            strokeLinejoin="round"
            style={{ stroke: color }}
            className="transition-[stroke] duration-300"
          />
        </ComfortPlot>
        {mode === 0 &&
          NEURONS.slice(0, added).map((n, k) => (
            <text key={k} x={cfx(n.bend)} y={BC_BEND_Y} dy="0.35em" textAnchor="middle" className={ink(live && k === added - 1)}>
              {n.bend}°
            </text>
          ))}

        <text x={BC_PIECE_X[0]} y={BC_HEAD_Y} className={TICK}>
          each neuron's line, times its weight; added up, they make the line above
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
              <line x1={left} x2={left + BC_PIECE_W} y1={py(0)} y2={py(0)} className="stroke-foreground/15" />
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
                  key={`${mode}`}
                  initial={live && k === added - 1 ? { opacity: 0, y: RISE } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={FADE}
                >
                  <path
                    d={xs.map((x, i) => `${i ? "L" : "M"}${px(x)},${py(f(x))}`).join("")}
                    clipPath={`url(#${clip}-${k})`}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                  {mode === 0 && <circle cx={px(n.bend)} cy={py(0)} r={BC_DOT} fill={color} />}
                  <text
                    x={left + BC_PIECE_W / 2}
                    y={BC_FORMULA_Y}
                    textAnchor="middle"
                    className={cn(ink(lit), "text-[10px]")}
                  >
                    {pieceName(k, mode)}
                  </text>
                </motion.g>
              )}
            </g>
          )
        })}

        <text x={CF_W / 2} y={BC_CAPTION} textAnchor="middle" className={CAPTION}>
          {BC_CAPTIONS[mode === 0 ? "relu" : "none"][added]}
        </text>
      </svg>
      {controls}
    </Figure>
  )
}

// ---- how, with two inputs: each neuron's bend is a line, and enough of them wrap a boundary round the data ----

type Point = [number, number]
const polar = (r: number, angle: number): Point => [r * Math.cos(angle), r * Math.sin(angle)]
const GOLDEN = Math.PI * (3 - Math.sqrt(5)) // turning by the golden angle spreads points evenly over a disc
const frac = (v: number) => v - Math.floor(v)
// 12 points inside a circle, and 20 in a ring around it: spread out, but not evenly, as real data would be
const INSIDE = Array.from({ length: 12 }, (_, k) => polar(0.95 * Math.sqrt((k + 0.5) / 12), k * GOLDEN))
const OUTSIDE = Array.from({ length: 20 }, (_, k) =>
  polar(1.8 + 0.55 * frac(k * 0.618 + 0.1), (2 * Math.PI * k) / 20 + 0.25 * Math.sin(k * 2.3)),
)
// each neuron faces out from the middle, one every 360° ÷ n, and its weighted sum is 0 on a line WA_REACH out, where
// ReLU bends it. The output adds up their activations, and the network says inside while they're under WA_LIMIT
const WA_REACH = 1.1
const WA_LIMIT = 0.45
const facing = (k: number, n: number) => Math.PI / 2 + (2 * Math.PI * k) / n
// with no activation function the neurons merge into one layer, so the boundary is a straight line: this one, found
// by trying every angle and offset, gets the fewest points wrong. It says inside on the side its angle faces
const WA_LINE = { angle: (23 * Math.PI) / 180, offset: -0.64 }
// above 0, the network says inside
const insideBy = (n: number | null, [x, y]: Point) => {
  if (n === null) return Math.cos(WA_LINE.angle) * x + Math.sin(WA_LINE.angle) * y - WA_LINE.offset
  let sum = 0
  for (let k = 0; k < n; k++) sum += relu(Math.cos(facing(k, n)) * x + Math.sin(facing(k, n)) * y - WA_REACH)
  return WA_LIMIT - sum
}
const WA_RAYS = 720 // the boundary is traced along this many rays out from the middle
const WA_FAR = 6 // further out than any ray needs to go
// along each ray, how far out the network still says inside: along a ray the sum only grows, so a halving search
// finds where it reaches WA_LIMIT
const boundary = (n: number) =>
  Array.from({ length: WA_RAYS }, (_, i) => {
    const angle = (2 * Math.PI * i) / WA_RAYS
    let [lo, hi] = [0, WA_FAR]
    for (let s = 0; s < 30; s++) {
      const r = (lo + hi) / 2
      if (insideBy(n, polar(r, angle)) > 0) lo = r
      else hi = r
    }
    return polar(lo, angle)
  })
const WA_NEURONS: [number, number] = [3, 8] // the slider's range
const WA_START = 4

// viewBox units: the plane, square, on the left; its key and how many points end up on the wrong side on the right
const WA_W = 640
const WA_H = 316
const WA_PLOT_X = 16 // the plane's left and top edges
const WA_PLOT_Y = 8
const WA_SIZE = 300
const WA_RANGE = 2.75 // it shows x₁ and x₂ from −WA_RANGE to WA_RANGE
const WA_DOT = 4
const WA_WRONG = 8.5 // the dashed ring round a point on the wrong side
const WA_KEY_X = 352 // the key's swatches; its words start WA_KEY_GAP past them
const WA_KEY_GAP = 26
const WA_KEY_Y = 44 // the key's first entry, then one every WA_KEY_STEP
const WA_KEY_STEP = 26
const WA_SWATCH = 16
const WA_SCORE_Y = 250 // how many points are on the wrong side
const WA_FAR_LINE = 10 // a straight line is drawn this far each way, and clipped

const wax = (v: number) => WA_PLOT_X + WA_SIZE / 2 + (v / WA_RANGE) * (WA_SIZE / 2)
const way = (v: number) => WA_PLOT_Y + WA_SIZE / 2 - (v / WA_RANGE) * (WA_SIZE / 2)
const waPath = (points: Point[]) => points.map(([x, y], i) => `${i ? "L" : "M"}${wax(x).toFixed(1)},${way(y).toFixed(1)}`).join("") + "Z"
// a line through the plane where `along` · p = offset, drawn as a long segment
const waLine = (angle: number, offset: number) => {
  const [nx, ny] = [Math.cos(angle), Math.sin(angle)]
  const [cx, cy] = [nx * offset, ny * offset]
  return `M${wax(cx - ny * WA_FAR_LINE)},${way(cy + nx * WA_FAR_LINE)} L${wax(cx + ny * WA_FAR_LINE)},${way(cy - nx * WA_FAR_LINE)}`
}
// the half of the plane on the side the line faces, as a big square clipped to the plot
const waHalf = (angle: number, offset: number) => {
  const [nx, ny] = [Math.cos(angle), Math.sin(angle)]
  const [cx, cy] = [nx * offset, ny * offset]
  const corners: Point[] = [
    [cx - ny * WA_FAR_LINE, cy + nx * WA_FAR_LINE],
    [cx - ny * WA_FAR_LINE + nx * WA_FAR_LINE, cy + nx * WA_FAR_LINE + ny * WA_FAR_LINE],
    [cx + ny * WA_FAR_LINE + nx * WA_FAR_LINE, cy - nx * WA_FAR_LINE + ny * WA_FAR_LINE],
    [cx + ny * WA_FAR_LINE, cy - nx * WA_FAR_LINE],
  ]
  return waPath(corners)
}

function WrapAround() {
  const clip = useClipId()
  const [mode, setMode] = useState<Mode>(0)
  const [neurons, setNeurons] = useState(WA_START)
  const n = mode === 0 ? neurons : null
  const color = mode === 0 ? ACT : SUM
  const region = n === null ? waHalf(WA_LINE.angle, WA_LINE.offset) : waPath(boundary(n))
  const wrong = [...INSIDE.filter((p) => insideBy(n, p) <= 0), ...OUTSIDE.filter((p) => insideBy(n, p) > 0)]
  const total = INSIDE.length + OUTSIDE.length
  // an entry in the key; the neurons' bends fade from it when there are none to show
  const key = (i: number, swatch: ReactNode, words: string, shown = true) => (
    <g key={i} opacity={shown ? 1 : 0.35} className="transition-opacity duration-300">
      <g transform={`translate(${WA_KEY_X}, ${WA_KEY_Y + i * WA_KEY_STEP})`}>{swatch}</g>
      <text x={WA_KEY_X + WA_KEY_GAP} y={WA_KEY_Y + i * WA_KEY_STEP} dy="0.35em" className="fill-muted-foreground font-mono text-[11px]">
        {words}
      </text>
    </g>
  )

  return (
    <Figure caption={<Hint>slide the neurons: each one adds a bend, until the boundary closes round the inside</Hint>}>
      <Toggle className="self-start" value={mode} onChange={setMode} options={MODES} />
      <svg viewBox={`0 0 ${WA_W} ${WA_H}`} className="mt-3 w-full select-none">
        <clipPath id={clip}>
          <rect x={WA_PLOT_X} y={WA_PLOT_Y} width={WA_SIZE} height={WA_SIZE} rx={8} />
        </clipPath>
        <rect x={WA_PLOT_X} y={WA_PLOT_Y} width={WA_SIZE} height={WA_SIZE} rx={8} fill="none" className="stroke-foreground/10" />
        <g clipPath={`url(#${clip})`}>
          <line x1={wax(-WA_RANGE)} x2={wax(WA_RANGE)} y1={way(0)} y2={way(0)} className="stroke-foreground/10" />
          <line x1={wax(0)} x2={wax(0)} y1={way(-WA_RANGE)} y2={way(WA_RANGE)} className="stroke-foreground/10" />
          {/* each neuron's bend, where its weighted sum is 0 */}
          {n !== null &&
            Array.from({ length: n }, (_, k) => (
              <path key={k} d={waLine(facing(k, n), WA_REACH)} strokeDasharray="3 4" className="stroke-foreground/35" />
            ))}
          {/* fading in when the activation function changes, and reshaping as the neurons do */}
          <motion.path
            key={n === null ? "line" : "bends"}
            initial={{ opacity: 0, d: region }}
            animate={{ opacity: 1, d: region }}
            transition={{ opacity: FADE, d: { duration: 0.5, ease: EASE } }}
            fillOpacity={0.14}
            strokeWidth={2.5}
            strokeLinejoin="round"
            style={{ fill: color, stroke: color }}
          />
        </g>
        {INSIDE.map(([x, y], i) => (
          <circle key={i} cx={wax(x)} cy={way(y)} r={WA_DOT} className="fill-foreground stroke-card" strokeWidth={1.5} />
        ))}
        {OUTSIDE.map(([x, y], i) => (
          <circle key={i} cx={wax(x)} cy={way(y)} r={WA_DOT} strokeWidth={1.5} className="fill-card stroke-foreground" />
        ))}
        {wrong.map(([x, y], i) => (
          <circle key={i} cx={wax(x)} cy={way(y)} r={WA_WRONG} fill="none" strokeDasharray="2 2" className="stroke-foreground" />
        ))}

        {key(0, <circle cx={WA_SWATCH / 2} r={WA_DOT} className="fill-foreground" />, "a point inside the circle")}
        {key(1, <circle cx={WA_SWATCH / 2} r={WA_DOT} strokeWidth={1.5} className="fill-card stroke-foreground" />, "a point outside it")}
        {key(
          2,
          <line x2={WA_SWATCH} strokeDasharray="3 4" className="stroke-foreground/60" />,
          "a neuron's bend: its weighted sum is 0",
          n !== null,
        )}
        {key(3, <line x2={WA_SWATCH} strokeWidth={2.5} style={{ stroke: color }} />, "the network's boundary")}
        {key(
          4,
          <circle cx={WA_SWATCH / 2} r={WA_WRONG} fill="none" strokeDasharray="2 2" className="stroke-foreground" />,
          "on the wrong side of it",
        )}
        <text x={WA_KEY_X} y={WA_SCORE_Y} className="fill-foreground font-mono text-[28px]">
          {wrong.length}
          <tspan className="fill-muted-foreground text-[12px]"> of {total} points on the wrong side</tspan>
        </text>
        <text x={WA_KEY_X} y={WA_SCORE_Y + 24} className="fill-muted-foreground font-mono text-[11px]">
          {n === null ? "one straight line, however many neurons" : `${n} neurons, ${n} bends`}
        </text>
      </svg>
      <Slider
        value={neurons}
        onChange={setNeurons}
        label="neurons"
        min={WA_NEURONS[0]}
        max={WA_NEURONS[1]}
        step={1}
        format={(v) => String(v)}
        color={ACT}
      />
    </Figure>
  )
}

// ---- how, as space: a grid of inputs, turned and stretched by the weights, then folded by ReLU ----

// the weights turn and stretch the plane, and the biases shift it
const FS_WEIGHTS = [
  [1, -0.5],
  [0.6, 0.9],
]
const FS_BIASES = [0.4, -0.3]
const FS_LINES = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2] // the grid's lines, along x₁ and along x₂
const FS_PICK = 1.5 // the line x₂ = 1.5 is picked out, to follow through
const FS_SAMPLES = 48 // points along each line
const weigh = ([x, y]: Point): Point => [
  FS_WEIGHTS[0][0] * x + FS_WEIGHTS[0][1] * y + FS_BIASES[0],
  FS_WEIGHTS[1][0] * x + FS_WEIGHTS[1][1] * y + FS_BIASES[1],
]
// where a point of the grid is at each step: as it is, after the weights, and after ReLU too
const FS_STEPS: ((p: Point) => Point)[] = [(p) => p, weigh, (p) => weigh(p).map(relu) as Point]
const FS_CAPTIONS = [
  "a grid of inputs: every point is two numbers, x₁ and x₂",
  "the weights turn, stretch and shift it: every line stays straight",
  "ReLU sets negative sums to 0: lines fold where they meet 0",
]
// each step's name, what's become of the picked line, and the axes' names: the inputs, two neurons' weighted sums and
// their activations, each in the colour of what it holds
const FS_STAGES = [
  { name: "inputs", note: "x₁ and x₂", axes: ["x₁", "x₂"], color: undefined },
  { name: "× weights + biases", note: "z₁ and z₂: still straight", axes: ["z₁", "z₂"], color: SUM },
  { name: "ReLU", note: "a₁ and a₂: folded at 0", axes: ["a₁", "a₂"], color: ACT },
]
const FS_STEP = 2.8 // seconds
const FS_MORPH = { duration: 1.2, ease: EASE }

// viewBox units: the steps down the left, each with a swatch of the picked line as it is then, and the plane, square,
// on the right
const FS_W = 640
const FS_H = 314
const FS_KEY_X = 73 // the steps' swatches; their names start FS_KEY_GAP past them
const FS_KEY_GAP = 24
const FS_KEY_Y = 92 // the first step's name, then one every FS_KEY_STEP
const FS_KEY_STEP = 52
const FS_NOTE_GAP = 15 // between a step's name and its note
const FS_SWATCH = 16
const FS_ARROW_GAP = 8 // between the arrow down from one step to the next and the words either end of it
const FS_X = 287 // the plane's left and top edges
const FS_Y = 8
const FS_SIZE = 280
const FS_RANGE = 3.6 // it shows each axis from −FS_RANGE to FS_RANGE
const FS_AXIS_GAP = 6 // between an axis's end and its name
const FS_RING = 5
const FS_CAPTION = 306

const fsx = (v: number) => FS_X + FS_SIZE / 2 + (v / FS_RANGE) * (FS_SIZE / 2)
const fsy = (v: number) => FS_Y + FS_SIZE / 2 - (v / FS_RANGE) * (FS_SIZE / 2)
// a grid line, across (x₂ fixed) or up (x₁ fixed), as it is at a step
const fsLine = (at: number, across: boolean, step: number) =>
  Array.from({ length: FS_SAMPLES + 1 }, (_, i) => {
    const t = FS_LINES[0] + ((FS_LINES.at(-1)! - FS_LINES[0]) * i) / FS_SAMPLES
    const [x, y] = FS_STEPS[step](across ? [t, at] : [at, t])
    return `${i ? "L" : "M"}${fsx(x).toFixed(1)},${fsy(y).toFixed(1)}`
  }).join("")
// where ReLU folds the picked line: where its first weighted sum, z₁ = 1 · x₁ − 0.5 · 1.5 + 0.4, is 0
const FS_FOLD = FS_STEPS[2]([-(FS_WEIGHTS[0][1] * FS_PICK + FS_BIASES[0]) / FS_WEIGHTS[0][0], FS_PICK])
// a stage's colour as a stroke: its own, or the foreground
const stroked = (color?: string) => ({
  style: color ? { stroke: color } : undefined,
  className: cn("transition-[stroke] duration-300", !color && "stroke-foreground"),
})

function FoldSpace() {
  const ref = useRef<SVGSVGElement>(null)
  const { cycle, shown, reduce, controls } = useStepLoop(ref, FS_STAGES.length - 1, FS_STEP)
  // the step on show; with reduced motion the finished figure, nothing lit
  const step = reduce ? FS_STAGES.length - 1 : Math.min(shown, FS_STAGES.length - 1)
  const live = !reduce && shown < FS_STAGES.length
  const stage = FS_STAGES[step]
  // what moved shows once it's there
  const settled = { ...FADE, delay: live ? FS_MORPH.duration : 0 }

  return (
    <Figure>
      <svg ref={ref} viewBox={`0 0 ${FS_W} ${FS_H}`} className="w-full select-none">
        {/* the steps, with the one on show lit, each with the picked line as it is then */}
        {FS_STAGES.map(({ name, note, color }, i) => {
          const y = FS_KEY_Y + i * FS_KEY_STEP
          return (
            <g key={name}>
              <line x1={FS_KEY_X} x2={FS_KEY_X + FS_SWATCH} y1={y} y2={y} strokeWidth={3} {...stroked(color)} />
              <text x={FS_KEY_X + FS_KEY_GAP} y={y} dy="0.35em" className={ink(live && i === step)}>
                {name}
              </text>
              <text
                x={FS_KEY_X + FS_KEY_GAP}
                y={y + FS_NOTE_GAP}
                dy="0.35em"
                className="fill-muted-foreground font-mono text-[10px]"
              >
                {note}
              </text>
              {i > 0 && (
                <path
                  d={`M${FS_KEY_X + FS_SWATCH / 2},${y - FS_KEY_STEP + FS_NOTE_GAP + FS_ARROW_GAP} V${y - FS_ARROW_GAP} m-3,-4 l3,4 l3,-4`}
                  fill="none"
                  className="stroke-muted-foreground/60"
                />
              )}
            </g>
          )
        })}

        <rect x={FS_X} y={FS_Y} width={FS_SIZE} height={FS_SIZE} rx={8} fill="none" className="stroke-foreground/10" />
        <line x1={fsx(-FS_RANGE)} x2={fsx(FS_RANGE)} y1={fsy(0)} y2={fsy(0)} className="stroke-foreground/30" />
        <line x1={fsx(0)} x2={fsx(0)} y1={fsy(-FS_RANGE)} y2={fsy(FS_RANGE)} className="stroke-foreground/30" />
        {/* the axes' names, coloured as what they hold */}
        <motion.g key={step} initial={live ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={FADE}>
          <text
            x={fsx(FS_RANGE) - FS_AXIS_GAP}
            y={fsy(0) - FS_AXIS_GAP}
            textAnchor="end"
            style={stage.color ? { fill: stage.color } : undefined}
            className={cn("font-mono text-[11px]", !stage.color && "fill-muted-foreground")}
          >
            {stage.axes[0]}
          </text>
          <text
            x={fsx(0) + FS_AXIS_GAP}
            y={fsy(FS_RANGE) + FS_AXIS_GAP}
            dy="0.8em"
            style={stage.color ? { fill: stage.color } : undefined}
            className={cn("font-mono text-[11px]", !stage.color && "fill-muted-foreground")}
          >
            {stage.axes[1]}
          </text>
        </motion.g>

        {/* the grid, then the picked line over it, and once it's moved, a faint copy of where it was */}
        {FS_LINES.flatMap((at) =>
          [true, false].map((across) => (
            <motion.path
              key={`${at}-${across}`}
              initial={false}
              animate={{ d: fsLine(at, across, step) }}
              transition={FS_MORPH}
              fill="none"
              strokeWidth={1}
              className="stroke-foreground/25"
            />
          )),
        )}
        {step > 0 && (
          <motion.path
            key={`was-${step}-${cycle}`}
            d={fsLine(FS_PICK, true, step - 1)}
            initial={live ? { opacity: 0 } : false}
            animate={{ opacity: 0.6 }}
            transition={settled}
            fill="none"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            {...stroked(FS_STAGES[step - 1].color)}
          />
        )}
        <motion.path
          initial={false}
          animate={{ d: fsLine(FS_PICK, true, step) }}
          transition={FS_MORPH}
          fill="none"
          strokeWidth={3}
          strokeLinejoin="round"
          {...stroked(stage.color)}
        />
        {step === FS_STAGES.length - 1 && (
          <motion.circle
            key={`fold-${cycle}`}
            cx={fsx(FS_FOLD[0])}
            cy={fsy(FS_FOLD[1])}
            r={FS_RING}
            strokeWidth={1.5}
            className="fill-card stroke-foreground"
            initial={live ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={settled}
          />
        )}

        <text x={FS_W / 2} y={FS_CAPTION} textAnchor="middle" className={CAPTION}>
          {FS_CAPTIONS[step]}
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

// viewBox units: a grid of small plots, z across from −GA_Z to GA_Z and a up from GA_A
const GA_W = 640
const GA_COLS = 3
const GA_CELL_W = 196
const GA_CELL_H = 168
const GA_GAP_X = 26 // between cells, across and down
const GA_GAP_Y = 18
const GA_TITLE = 12 // the middle of a cell's name and formula
const GA_PLOT_TOP = 26 // the plot's top, below the name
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
          const gx = (z: number) => left + ((z + GA_Z) / (2 * GA_Z)) * GA_CELL_W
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
              <rect x={left} y={plotTop} width={GA_CELL_W} height={plotBottom - plotTop} rx={6} fill="none" className="stroke-foreground/10" />
              <line x1={left} x2={left + GA_CELL_W} y1={gy(0)} y2={gy(0)} className="stroke-foreground/20" />
              <line x1={gx(0)} x2={gx(0)} y1={plotTop} y2={plotBottom} className="stroke-foreground/20" />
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
