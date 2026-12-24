import { type ReactNode, type RefObject } from "react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"
import { useStepLoop } from "@/notes/attention"

const EASE = [0.16, 1, 0.3, 1] as const
const RISE = 8 // how far below its place a new value starts before it rises in
const FADE = { duration: 0.4, ease: EASE }

// ---- worked calculations: numbers fly out of a diagram into a line of sums, and the answer flies back ----

export type Spot = { x: number; y: number }
// a piece of a calculation's line: plain text, a number that flies into it from the diagram, or the answer, which flies
// back to its place. Its text can carry maths, set as `MathText` sets it
// `rank` is when a number sets off, if not in its place along the line; numbers of the same rank set off together.
// A number shown in more than one place in the diagram flies in from each of them at once: from `from`, and from `also`
type Flying = { text: string; from: Spot; also?: Spot[]; color?: string; rank?: number }
type Answer = { text: string; to: Spot; color?: string }
export type Piece = string | Flying | Answer
export const flies = (p: Piece): p is Flying => typeof p !== "string" && "from" in p
const answers = (p: Piece): p is Answer => typeof p !== "string" && "to" in p
// a negative number goes into a calculation in brackets: 3 × (−1)
export const bracketed = (v: number, piece: Piece): Piece[] => (v < 0 ? ["(", piece, ")"] : [piece])
// the turns the flying numbers set off in: their ranks, or else their places among the flying numbers, in order
const rankOf = (pieces: Piece[], i: number) => (pieces[i] as Flying).rank ?? pieces.slice(0, i).filter(flies).length
export const turnsOf = (pieces: Piece[]) =>
  [...new Set(pieces.flatMap((p, i) => (flies(p) ? [rankOf(pieces, i)] : [])))].sort((a, b) => a - b)
export const termsOf = (pieces: Piece[]) => turnsOf(pieces).length

// ---- maths in a figure's text: ^{…} puts a superscript on the letter before it and _{…} a subscript, both smaller and
// one over the other, as in W^{(1)}_{1,2} ----

export const CHAR_EM = 0.6 // a monospace character's width, against its font's size
const SCRIPT = 0.7 // a script's size, against the text it's on
const SUP_Y = -0.05 // a superscript's baseline, below the middle of the text, against the text's size
const SUB_Y = 0.63 // and a subscript's
type Run = { text: string; x: number; script?: "sup" | "sub" }

// text set in a font of `size`: the runs of characters to draw, each from its own x, and the width of the whole
export function setText(text: string, size: number) {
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
export function MathText({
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
export const TRAVEL = LIFT + FLY
export const TERM_GAP = 0.4 // between one number setting off and the next
const LIFT_SCALE = 1.3 // how much bigger a picked-up number grows
const answerAt = (terms: number) => (terms - 1) * TERM_GAP + TRAVEL + 0.1
export const downAt = (terms: number) => answerAt(terms) + 0.4
export const landAt = (terms: number) => downAt(terms) + TRAVEL
const CALC_SIZE = 12 // the calculation's font size
export const CALC_CHAR = CHAR_EM * CALC_SIZE // and the width of a character of it
const RING_PAD = 5 // a moving number's ring reaches this far past its ends
export const RING_H = 18

// a played figure's clock counts beats. The opening step is short; a calculating step lasts long enough for its
// numbers to fly up and its answer to land back down
const BEAT = 0.7 // seconds
export const OPENING = 4 // beats
export const CALCULATING = 6 // beats
// how many beats each step lasts, the beat each starts on, and the last before the finished figure holds
export function beatClock(lengths: number[]) {
  const stops = lengths.map((_, t) => lengths.slice(0, t).reduce((sum, beats) => sum + beats, 0))
  return { stops, beats: stops.at(-1)! + lengths.at(-1)! - 1 }
}
// the step on show, and whether it's playing; with reduced motion the finished figure, nothing lit
export function useBeatSteps(ref: RefObject<Element | null>, { stops, beats }: ReturnType<typeof beatClock>) {
  const { cycle, shown, reduce, controls, finish } = useStepLoop(ref, beats, BEAT, { stops })
  const tick = reduce ? stops.length - 1 : stops.findLastIndex((beat) => beat <= shown)
  return { cycle, tick, live: !reduce && shown <= beats, controls, finish }
}

// where a line's pieces go: the left edge of each, and its width, with the line centred on x or, with `start`, starting
// there
export function lineLayout(pieces: Piece[], x: number, start: boolean) {
  const texts = pieces.map((p) => (typeof p === "string" ? p : p.text))
  const widths = texts.map((text) => setText(text, CALC_SIZE).width)
  const length = widths.reduce((sum, w) => sum + w, 0)
  const lefts = widths.map((_, i) => (start ? x : x - length / 2) + widths.slice(0, i).reduce((sum, w) => sum + w, 0))
  return { texts, widths, lefts, length }
}

// a step's calculation: plain text shows with whichever number beside it sets off first, so the signs are already
// there for numbers that set off later to fly into; an = beside the answer shows with it. A calculation over two rows
// is a Calc a row, each given the `turns` of both, so the numbers set off in turn from one row on to the next
export function Calc({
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
        if (flies(p))
          return (
            <g key={i}>
              {[p.from, ...(p.also ?? [])].map((from, k) => (
                <Flyer key={k} text={p.text} color={p.color} from={from} to={middle(i)} at={setsOff(i)} />
              ))}
            </g>
          )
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
export function CalcLine({ x, y, pieces, start = false }: { x: number; y: number; pieces: Piece[]; start?: boolean }) {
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
export function Flyer({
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
export function Landing({ landing, terms, children }: { landing: boolean; terms: number; children: ReactNode }) {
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
